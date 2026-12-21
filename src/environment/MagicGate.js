import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { resolveAssetUrl } from '../assets/assetUrl.js';

const MAGIC_GATE_FBX_URL = encodeURI(resolveAssetUrl('/assets/environment/magic-gate/source/Day 05 - Magic Gate optim2.fbx'));
const MAGIC_GATE_TEX_URL = encodeURI(resolveAssetUrl('/assets/environment/magic-gate/textures/rock gate baked.png'));
const EMPTY_IMAGE_DATA_URL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

let _sharedGateAssetsPromise = null;
let _sharedMoteTexture = null;

function getSharedMoteTexture() {
  if (_sharedMoteTexture) return _sharedMoteTexture;
  const moteCanvas = document.createElement('canvas');
  moteCanvas.width = 32;
  moteCanvas.height = 32;
  const mctx = moteCanvas.getContext('2d');
  const grad = mctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(196,181,253,0.75)');
  grad.addColorStop(1, 'rgba(124,58,237,0)');
  mctx.fillStyle = grad;
  mctx.fillRect(0, 0, 32, 32);
  _sharedMoteTexture = new THREE.CanvasTexture(moteCanvas);
  return _sharedMoteTexture;
}

function loadSharedMagicGateAssets() {
  if (_sharedGateAssetsPromise) return _sharedGateAssetsPromise;

  const fbxManager = new THREE.LoadingManager();
  fbxManager.setURLModifier((url) =>
    url.toLowerCase().includes('.fbx') ? url : EMPTY_IMAGE_DATA_URL
  );
  const fbxLoader = new FBXLoader(fbxManager);
  const texLoader = new THREE.TextureLoader();

  _sharedGateAssetsPromise = Promise.all([
    fbxLoader.loadAsync(MAGIC_GATE_FBX_URL),
    texLoader.loadAsync(MAGIC_GATE_TEX_URL),
  ])
    .then(([fbxGroup, rawTex]) => {
      const bakedTex = downscaleTextureInMemory(rawTex, 1024);
      const disposedMats = new Set();
      fbxGroup.traverse((node) => {
        if (!node.isMesh) return;
        const oldMats = Array.isArray(node.material) ? node.material : [node.material];
        for (const m of oldMats) {
          if (m && !disposedMats.has(m)) {
            disposedMats.add(m);
            if (m.map) m.map.dispose();
            m.dispose();
          }
        }
        node.material = null;
      });
      return { template: fbxGroup, bakedTex };
    })
    .catch((err) => {
      _sharedGateAssetsPromise = null;
      throw err;
    });

  return _sharedGateAssetsPromise;
}

/**
 * Downscale oversized baked textures in memory to a GPU-friendly power-of-two size
 * (keeps the original source PNG untouched on disk while fitting Intel iGPU budgets).
 * @param {THREE.Texture} sourceTex
 * @param {number} [maxSize=1024]
 * @returns {THREE.Texture}
 */
function downscaleTextureInMemory(sourceTex, maxSize = 1024) {
  const img = sourceTex.image;
  if (!img || !img.width || !img.height) return sourceTex;
  if (img.width <= maxSize && img.height <= maxSize) {
    sourceTex.colorSpace = THREE.SRGBColorSpace;
    sourceTex.anisotropy = 2;
    sourceTex.needsUpdate = true;
    return sourceTex;
  }

  const canvas = document.createElement('canvas');
  canvas.width = maxSize;
  canvas.height = maxSize;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, maxSize, maxSize);
  sourceTex.dispose();

  const optimized = new THREE.CanvasTexture(canvas);
  optimized.colorSpace = THREE.SRGBColorSpace;
  optimized.anisotropy = 2;
  optimized.needsUpdate = true;
  return optimized;
}

/**
 * Reusable Magic Gate landmark loaded from Day 05 - Magic Gate optim2.fbx
 * with its baked stone texture, mystic purple rune glow, swirling aperture membrane,
 * animated floating rings/orbs, and arch pillar colliders.
 */
export class MagicGate {
  /**
   * @param {object} [options]
   * @param {number} [options.scale=0.0078]
   * @param {number} [options.interactRadius=4.6]
   * @param {number} [options.runeColor=0x9333ea]
   * @param {number} [options.lightColor=0x9333ea]
   * @param {number} [options.portalColorA=0x3d73fa]
   * @param {number} [options.portalColorB=0xbf59ff]
   * @param {number} [options.rimColor=0xe0d1ff]
   */
  constructor({
    scale = 0.0078,
    interactRadius = 4.6,
    runeColor = 0x9333ea,
    lightColor = 0x9333ea,
    portalColorA = 0x3d73fa,
    portalColorB = 0xbf59ff,
    rimColor = 0xe0d1ff,
  } = {}) {
    this.root = new THREE.Group();
    this.root.name = 'DungeonMagicGate';
    this.scale = scale;
    this.interactRadius = interactRadius;
    this._runeColor = runeColor;
    this._lightColor = lightColor;
    this._portalColorA = new THREE.Color(portalColorA);
    this._portalColorB = new THREE.Color(portalColorB);
    this._rimColor = new THREE.Color(rimColor);

    this._fbxRoot = null;
    this._mixer = null;
    this._rockMat = null;
    this._glowMat = null;
    this._portalMat = null;
    this._portalMesh = null;
    this._gateLight = null;
    this._portalMotes = null;
    this._portalMoteSpeeds = null;
    this._portalMoteBasePos = null;
    this._moteTexture = null;
    this._bakedTexture = null;
    this._colliders = [];
    this._shuttingDown = false;
    this._shutdownComplete = false;
    this._shutdownRemoved = false;
    this._shutdownProgress = 0;
    this._shutdownDuration = 4.2;
    this._baseLightIntensity = 24;
    this._baseGlowIntensity = 1.55;
    this._basePortalScale = 1.0;
    this._onShutdownComplete = null;
  }

  get isShuttingDown() {
    return this._shuttingDown;
  }

  get isShutdownComplete() {
    return this._shutdownComplete;
  }

  get isRemovedFromScene() {
    return this._shutdownRemoved || !this.root.parent;
  }

  /**
   * Begin gradual cinematic collapse of the ENTIRE 3D portal (stone arch, rings, orbs,
   * swirling shader membrane, motes, and light). Removes and cleans up the gate at completion.
   * @param {number} [durationSec=4.2]
   * @param {() => void} [onComplete]
   */
  startShutdown(durationSec = 4.2, onComplete = null) {
    if (this._shutdownComplete) return;
    this._shuttingDown = true;
    this._shutdownProgress = 0;
    this._shutdownDuration = Math.max(0.5, durationSec);
    this._onShutdownComplete = onComplete;

    // Switch per-instance materials to transparent so the actual 3D stone arch & rings dissolve smoothly.
    // (rockMat and glowMat are created fresh per MagicGate instance, never shared across scenes.)
    if (this._rockMat) {
      this._rockMat.transparent = true;
      this._rockMat.depthWrite = true;
      this._rockMat.needsUpdate = true;
    }
    if (this._glowMat) {
      this._glowMat.transparent = true;
      this._glowMat.needsUpdate = true;
    }
    // Snapshot initial mote coordinates so particles pull inward smoothly during collapse
    if (this._portalMotes?.geometry && !this._portalMoteBasePos) {
      const attr = this._portalMotes.geometry.getAttribute('position');
      if (attr) {
        this._portalMoteBasePos = new Float32Array(attr.array);
      }
    }
  }

  /**
   * Restore portal to full active state (e.g. when entering or replaying Mission 1 normally).
   */
  resetShutdown() {
    this._shuttingDown = false;
    this._shutdownComplete = false;
    this._shutdownProgress = 0;
    this._onShutdownComplete = null;
    this.root.visible = true;
    if (this._fbxRoot) {
      this._fbxRoot.visible = true;
      this._fbxRoot.scale.setScalar(this.scale);
      this._fbxRoot.position.set(0, 0.015, 0);
    }
    if (this._rockMat) {
      this._rockMat.opacity = 1.0;
      this._rockMat.transparent = false;
      this._rockMat.depthWrite = true;
      this._rockMat.needsUpdate = true;
    }
    if (this._glowMat) {
      this._glowMat.opacity = 1.0;
      this._glowMat.transparent = false;
      this._glowMat.emissiveIntensity = this._baseGlowIntensity;
      this._glowMat.needsUpdate = true;
    }
    if (this._portalMesh) {
      this._portalMesh.visible = true;
      this._portalMesh.scale.set(1.0, 1.18, 1.0);
    }
    if (this._portalMat?.uniforms?.uOpacity) {
      this._portalMat.uniforms.uOpacity.value = 1.0;
    }
    if (this._portalMotes) {
      this._portalMotes.visible = true;
      if (this._portalMotes.material) this._portalMotes.material.opacity = 0.85;
      if (this._portalMoteBasePos) {
        const attr = this._portalMotes.geometry.getAttribute('position');
        if (attr) {
          attr.array.set(this._portalMoteBasePos);
          attr.needsUpdate = true;
        }
      }
    }
    if (this._gateLight) {
      this._gateLight.visible = true;
      this._gateLight.intensity = this._baseLightIntensity;
    }
    if (this._mixer) {
      this._mixer.timeScale = 1.0;
    }
    this._rebuildWorldColliders();
  }

  /**
   * Load the FBX model and baked rock texture, configure materials, and build the portal membrane.
   * @returns {Promise<MagicGate>}
   */
  async load() {
    const { template, bakedTex } = await loadSharedMagicGateAssets();
    const fbxGroup = cloneSkinned(template);
    if (template.animations && template.animations.length > 0) {
      fbxGroup.animations = template.animations;
    }

    this._bakedTexture = bakedTex;

    const rockMat = new THREE.MeshStandardMaterial({
      map: bakedTex,
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.08,
    });
    this._rockMat = rockMat;

    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xd8b4fe,
      emissive: new THREE.Color(this._runeColor),
      emissiveIntensity: 1.55,
      roughness: 0.25,
      metalness: 0.2,
    });
    this._glowMat = glowMat;

    fbxGroup.traverse((node) => {
      if (!node.isMesh) return;
      // Avoid double-rendering the 101k-tri sculpt into shadow maps on integrated GPUs
      node.castShadow = false;
      node.receiveShadow = true;

      if (node.name === 'gate') {
        node.material = rockMat;
      } else {
        node.material = glowMat;
      }
    });

    fbxGroup.scale.setScalar(this.scale);
    // Lift min.y (~-1.8 cm scaled) flush onto ground surface
    fbxGroup.position.set(0, 0.015, 0);
    this._fbxRoot = fbxGroup;
    this.root.add(fbxGroup);

    // Play the artist's ring & orb animation loop if present
    if (fbxGroup.animations && fbxGroup.animations.length > 0) {
      this._mixer = new THREE.AnimationMixer(fbxGroup);
      const action = this._mixer.clipAction(fbxGroup.animations[0]);
      action.play();
    }

    // Add swirling translucent dimensional portal surface inside the arch aperture
    this._portalMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1.0 },
        uColorA: { value: this._portalColorA },
        uColorB: { value: this._portalColorB },
        uRimColor: { value: this._rimColor },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uRimColor;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float a = atan(p.y, p.x);
          float swirl = sin(r * 14.0 - uTime * 3.2 + a * 3.0) * 0.5 + 0.5;
          float core = smoothstep(0.96, 0.12, r);
          float rim = smoothstep(0.98, 0.72, r) * smoothstep(0.45, 0.85, r);
          vec3 col = mix(uColorA, uColorB, swirl);
          col += uRimColor * rim * 0.58;
          float alpha = core * (0.36 + 0.30 * swirl + 0.26 * rim) * uOpacity;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    // Align membrane inside arch (arch spans Z in FBX local space, Y up)
    const archScale = this.scale / 0.0078;
    this._portalMesh = new THREE.Mesh(
      new THREE.CircleGeometry(2.75 * archScale, 36),
      this._portalMat
    );
    this._portalMesh.rotation.y = Math.PI / 2;
    this._portalMesh.position.set(-0.08 * archScale, 3.25 * archScale, 0);
    this._portalMesh.scale.set(1.0, 1.18, 1.0);
    this.root.add(this._portalMesh);

    this._gateLight = new THREE.PointLight(this._lightColor, 26, 22, 1.45);
    this._gateLight.position.set(1.2 * archScale, 3.2 * archScale, 0);
    this.root.add(this._gateLight);

    // Lightweight orbiting magical particles rising around the gate arch
    const moteCount = 34;
    const motePos = new Float32Array(moteCount * 3);
    this._portalMoteSpeeds = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i++) {
      const ang = (i / moteCount) * Math.PI * 2;
      const r = (1.6 + (i % 5) * 0.34) * archScale;
      motePos[i * 3] = (Math.cos(ang) * 0.55) * archScale;
      motePos[i * 3 + 1] = (0.4 + (i % 11) * 0.48) * archScale;
      motePos[i * 3 + 2] = Math.sin(ang) * r;
      this._portalMoteSpeeds[i] = 0.45 + (i % 4) * 0.16;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    this._moteTexture = getSharedMoteTexture();
    const moteMat = new THREE.PointsMaterial({
      size: 0.24 * archScale,
      map: this._moteTexture,
      color: this._portalColorB,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._portalMotes = new THREE.Points(moteGeo, moteMat);
    this.root.add(this._portalMotes);

    this._rebuildWorldColliders();
    return this;
  }

  /**
   * Place the Gate at a world position and Y-rotation, then update pillar colliders.
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {number} [rotY=0]
   */
  setPlacement(x, y, z, rotY = 0) {
    this.root.position.set(x, y, z);
    this.root.rotation.y = rotY;
    this.root.updateMatrixWorld(true);
    this._rebuildWorldColliders();
  }

  /**
   * Return world-space AABB colliders for the left and right stone arch pillars
   * (leaving the central portal walkway open).
   * @returns {THREE.Box3[]}
   */
  getColliders() {
    return this._colliders;
  }

  /**
   * Check whether a world position is within interaction distance of the Gate.
   * @param {THREE.Vector3} position
   * @returns {boolean}
   */
  isPlayerNear(position) {
    if (this._shuttingDown || this._shutdownComplete) return false;
    const dx = position.x - this.root.position.x;
    const dz = position.z - this.root.position.z;
    return dx * dx + dz * dz <= this.interactRadius * this.interactRadius;
  }

  /**
   * Advance built-in FBX ring animation, portal vortex shimmer, and optional shutdown dissolve.
   * @param {number} delta
   * @param {number} elapsed
   */
  update(delta, elapsed) {
    if (this._shutdownComplete) return;
    let fade = 1.0;
    if (this._shuttingDown) {
      this._shutdownProgress = Math.min(1, this._shutdownProgress + delta / this._shutdownDuration);
      const t = this._shutdownProgress;
      const ease = t * t * (3 - 2 * t);
      fade = Math.max(0, 1 - ease);

      // Slow down rotating rings & orbs as energy fades
      if (this._mixer) {
        this._mixer.timeScale = Math.max(0.05, fade);
      }
      // Dissolve & shrink the inner vortex membrane
      if (this._portalMat?.uniforms?.uOpacity) {
        this._portalMat.uniforms.uOpacity.value = fade;
      }
      if (this._portalMesh) {
        const ms = 0.03 + 0.97 * fade;
        this._portalMesh.scale.set(ms, 1.18 * ms, ms);
      }
      // Fade & collapse the ACTUAL 3D stone arch & floating rings/orbs
      const modelFade = t < 0.15 ? 1.0 : Math.max(0, 1 - (t - 0.15) / 0.85);
      const modelScale = 0.04 + 0.96 * Math.pow(modelFade, 0.85);
      if (this._rockMat) {
        this._rockMat.opacity = modelFade;
        if (modelFade < 0.4) this._rockMat.depthWrite = false;
      }
      if (this._glowMat) {
        this._glowMat.opacity = fade;
        this._glowMat.emissiveIntensity = this._baseGlowIntensity * fade * fade;
      }
      if (this._fbxRoot) {
        const archScale = this.scale / 0.0078;
        this._fbxRoot.scale.setScalar(this.scale * modelScale);
        // Collapse gently inward toward the portal center as it shrinks
        this._fbxRoot.position.y = 0.015 + (1 - modelScale) * 2.8 * archScale;
      }
      // Pull energy motes inward toward the collapsing core while fading out
      if (this._portalMotes && this._portalMoteBasePos) {
        const archScale = this.scale / 0.0078;
        const centerY = 3.25 * archScale;
        const attr = this._portalMotes.geometry.getAttribute('position');
        const pull = Math.pow(t, 1.25);
        for (let i = 0; i < attr.count; i++) {
          const bx = this._portalMoteBasePos[i * 3];
          const by = this._portalMoteBasePos[i * 3 + 1];
          const bz = this._portalMoteBasePos[i * 3 + 2];
          attr.setXYZ(
            i,
            bx * (1 - pull * 0.95),
            by + (centerY - by) * pull * 0.92,
            bz * (1 - pull * 0.95)
          );
        }
        attr.needsUpdate = true;
        if (this._portalMotes.material) {
          this._portalMotes.material.opacity = 0.85 * fade;
        }
      }

      if (this._shutdownProgress >= 1) {
        this._shutdownComplete = true;
        this._shuttingDown = false;
        this._colliders = [];
        this.root.visible = false;
        if (this.root.parent) {
          this.root.parent.remove(this.root);
        }
        this._shutdownRemoved = true;
        const doneCb = this._onShutdownComplete;
        this._onShutdownComplete = null;
        this.dispose();
        doneCb?.();
        return;
      }
    }

    if (this._mixer) {
      this._mixer.update(delta);
    }
    if (this._portalMat) {
      this._portalMat.uniforms.uTime.value = elapsed;
    }
    if (this._gateLight) {
      this._gateLight.intensity =
        ((this._baseLightIntensity ?? 24) + Math.sin(elapsed * 2.6) * 3.5) * fade;
    }
    if (this._portalMotes && this._portalMoteSpeeds && !this._shuttingDown) {
      const archScale = this.scale / 0.0078;
      const maxH = 5.8 * archScale;
      const attr = this._portalMotes.geometry.getAttribute('position');
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) + this._portalMoteSpeeds[i] * delta;
        if (y > maxH) y = 0.35 * archScale;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
  }

  /**
   * Safely release GPU geometries, materials, and baked texture.
   */
  dispose() {
    if (this._mixer) {
      this._mixer.stopAllAction();
      this._mixer = null;
    }

    const disposedMats = new Set();
    this.root.traverse((node) => {
      if (node.isMesh || node.isPoints) {
        // Dispose per-instance geometries only; shared FBX geometries live in _sharedGateAssetsPromise
        if (node === this._portalMesh || node === this._portalMotes) {
          node.geometry?.dispose();
        }
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of mats) {
          if (mat && !disposedMats.has(mat)) {
            disposedMats.add(mat);
            mat.dispose();
          }
        }
      }
    });

    // Remove from scene & clear colliders cleanly; shared cached textures/FBX geometries remain intact
    if (this.root.parent) {
      this.root.parent.remove(this.root);
    }
    this._colliders = [];
    this._portalMesh = null;
    this._portalMotes = null;
    this._portalMoteBasePos = null;
    this._gateLight = null;
    this._rockMat = null;
    this._glowMat = null;
    this._portalMat = null;
    this._fbxRoot = null;
    this._moteTexture = null;
    this._bakedTexture = null;
  }

  _rebuildWorldColliders() {
    this._colliders = [];
    const s = this.scale / 0.0078;
    // Two solid side pillars in Gate-local space (walkway z in [-2.0..2.0] remains open)
    const localPillars = [
      new THREE.Box3(
        new THREE.Vector3(-1.35 * s, 0, -4.85 * s),
        new THREE.Vector3(1.35 * s, 6.5 * s, -2.05 * s)
      ),
      new THREE.Box3(
        new THREE.Vector3(-1.35 * s, 0, 2.05 * s),
        new THREE.Vector3(1.35 * s, 6.5 * s, 4.85 * s)
      ),
    ];

    for (const localBox of localPillars) {
      const worldBox = localBox.clone().applyMatrix4(this.root.matrixWorld);
      this._colliders.push(worldBox);
    }
  }
}
