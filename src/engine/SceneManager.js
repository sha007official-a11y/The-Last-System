import * as THREE from 'three';

/**
 * Detects software WebGL rasterizers (e.g. SwiftShader in headless/VM browsers)
 * so the render loop can pace frames without starving browser input/UI threads.
 * @param {WebGLRenderingContext | WebGL2RenderingContext} gl
 * @returns {boolean}
 */
function isSoftwareRenderer(gl) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /swiftshader|llvmpipe|software|basic render/i.test(renderer);
  } catch {
    return false;
  }
}

/**
 * Manages the full-screen WebGLRenderer, PerspectiveCamera, and render loop.
 */
export class SceneManager {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      52,
      window.innerWidth / window.innerHeight,
      0.1,
      260
    );
    this.camera.position.set(22, 14, 34);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });

    this._isSoftware = isSoftwareRenderer(this.renderer.getContext());
    this._pixelRatioCap = this._isSoftware ? 0.65 : 1.5;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this._pixelRatioCap));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.shadowMap.enabled = !this._isSoftware;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    this._clock = new THREE.Clock();
    this._rafId = null;
    this._timeoutId = null;
    this._lastFrameEnd = 0;
    this._paused = false;
    this._updatables = [];
    this._onResize = this._handleResize.bind(this);
    this._onVisibilityChange = this._handleVisibilityChange.bind(this);
  }

  /**
   * Register an update callback invoked each frame with (delta, elapsed).
   * @param {(delta: number, elapsed: number) => void} callback
   */
  addUpdatable(callback) {
    this._updatables.push(callback);
  }

  /**
   * Trigger a one-shot static shadow map update (used after static level geometry loads).
   */
  requestShadowUpdate() {
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  /**
   * Pause/resume background 3D rendering when full-screen menus or modals cover the canvas.
   * @param {boolean} paused
   */
  setPaused(paused) {
    const next = Boolean(paused);
    if (this._paused === next) return;
    this._paused = next;
    if (next) {
      if (this._rafId !== null) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
      if (this._timeoutId !== null) {
        clearTimeout(this._timeoutId);
        this._timeoutId = null;
      }
    } else if (!document.hidden && this._rafId === null && this._timeoutId === null) {
      this._clock.getDelta();
      this._tick();
    }
  }

  /**
   * Start listening for viewport resizes and running the animation loop.
   */
  start() {
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', this._onVisibilityChange);
    if (!this._paused && this._rafId === null && this._timeoutId === null) {
      this._tick();
    }
  }

  /**
   * Clean up listeners, animation frame, and GPU resources.
   */
  dispose() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._timeoutId !== null) {
      clearTimeout(this._timeoutId);
      this._timeoutId = null;
    }
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    this.renderer.dispose();
  }

  _handleResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this._pixelRatioCap));
    this.renderer.setSize(width, height);
  }

  _handleVisibilityChange() {
    if (!document.hidden && !this._paused && this._rafId === null && this._timeoutId === null) {
      this._clock.getDelta();
      this._tick();
    }
  }

  _tick() {
    this._rafId = null;
    this._timeoutId = null;

    if (document.hidden || this._paused) return;

    const delta = Math.min(this._clock.getDelta(), 0.05);
    const elapsed = this._clock.elapsedTime;

    for (const update of this._updatables) {
      update(delta, elapsed);
    }

    this.renderer.render(this.scene, this.camera);
    this._lastFrameEnd = performance.now();

    if (this._isSoftware) {
      // Pace software WebGL frames conservatively so UI input and browser automation never starve
      this._timeoutId = setTimeout(() => {
        this._rafId = requestAnimationFrame(() => this._tick());
      }, 200);
    } else {
      this._rafId = requestAnimationFrame(() => this._tick());
    }
  }
}
