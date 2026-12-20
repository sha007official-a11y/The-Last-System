import * as THREE from 'three';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDir;

  void main() {
    vDir = normalize(position);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform float uTime;

  varying vec3 vDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      value += amp * noise2D(p);
      p = rot * p * 2.04 + vec2(13.7, 7.3);
      amp *= 0.5;
    }
    return value;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float y = dir.y;
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);

    // Core dark-fantasy anime sunset palette
    vec3 zenithCol   = vec3(0.028, 0.045, 0.140); // Deep obsidian blue
    vec3 upperSkyCol = vec3(0.115, 0.110, 0.340); // Dark twilight indigo
    vec3 purpleBand  = vec3(0.365, 0.145, 0.490); // Rich mystic purple
    vec3 orangeBand  = vec3(0.920, 0.360, 0.150); // Warm sunset amber-orange
    vec3 fogHorizon  = vec3(0.115, 0.075, 0.185); // Atmospheric horizon fog match

    // Smooth vertical sky gradient
    float h01 = clamp(y, 0.0, 1.0);
    vec3 sky = mix(purpleBand, upperSkyCol, smoothstep(0.08, 0.42, h01));
    sky = mix(sky, zenithCol, smoothstep(0.32, 0.88, h01));

    // Warm orange/magenta sunset glow concentrated near the horizon & sun azimuth
    float horizonMask = exp(-abs(y) * 9.5);
    float sunAzimuth = pow(max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0), 1.8);
    float warmFactor = horizonMask * (0.35 + 0.65 * sunAzimuth);
    sky = mix(sky, orangeBand, clamp(warmFactor * 0.92, 0.0, 1.0));

    // Distant glowing sun disc & multi-stage atmospheric corona
    float sunCore = smoothstep(0.9986, 0.99945, sunDot);
    float sunInnerGlow = pow(sunDot, 72.0) * 0.95;
    float sunOuterGlow = pow(sunDot, 10.0) * 0.42;
    vec3 sunCol = vec3(1.0, 0.92, 0.78);
    vec3 coronaCol = vec3(1.0, 0.52, 0.24);
    sky += coronaCol * sunOuterGlow + mix(coronaCol, sunCol, 0.55) * sunInnerGlow;
    sky = mix(sky, sunCol * 1.35, sunCore);

    // Subtle twinkling stars in upper dark-blue zenith
    if (y > 0.22) {
      vec2 starGrid = floor(dir.xz / max(y + 0.15, 0.25) * 95.0);
      float starRand = hash21(starGrid);
      if (starRand > 0.992) {
        float twinkle = 0.55 + 0.45 * sin(uTime * 2.1 + starRand * 60.0);
        float starMask = smoothstep(0.22, 0.62, y) * (1.0 - sunOuterGlow);
        sky += vec3(0.75, 0.85, 1.0) * twinkle * starMask * 0.55;
      }
    }

    // Slowly drifting procedural twilight clouds on upper hemisphere
    if (y > 0.015) {
      vec2 cloudUv = dir.xz / (y + 0.24);
      vec2 drift = vec2(uTime * 0.014, uTime * 0.007);
      float n1 = fbm(cloudUv * 1.15 + drift);
      float n2 = fbm(cloudUv * 2.35 - drift * 0.65 + vec2(4.2, 1.9));
      float cloudDensity = smoothstep(0.49, 0.78, n1 * 0.72 + n2 * 0.28);
      float cloudFade = smoothstep(0.015, 0.14, y) * smoothstep(0.96, 0.45, y);
      cloudDensity *= cloudFade * 0.78;

      // Sunlit amber-orange rims with deep purple-indigo cloud bodies
      float rimLight = smoothstep(0.35, 0.82, n2) * (0.35 + 0.65 * pow(sunDot, 3.0));
      vec3 cloudShadowCol = vec3(0.105, 0.078, 0.225);
      vec3 cloudLitCol = mix(vec3(0.72, 0.30, 0.54), vec3(1.0, 0.56, 0.26), pow(sunDot, 2.2));
      vec3 cloudCol = mix(cloudShadowCol, cloudLitCol, rimLight);

      sky = mix(sky, cloudCol, cloudDensity);
    }

    // Blend below-horizon hemisphere seamlessly into atmospheric fog color (no seams)
    float belowMask = smoothstep(0.02, -0.14, y);
    sky = mix(sky, fogHorizon, belowMask);

    gl_FragColor = vec4(sky, 1.0);
  }
`;

const RAY_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RAY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uPhase;

  varying vec2 vUv;

  void main() {
    // Soft bell-shaped horizontal & vertical attenuation so shaft edges are invisible
    float edgeX = sin(vUv.x * 3.14159265);
    edgeX = pow(max(edgeX, 0.0), 2.2);
    float edgeY = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
    float shimmer = 0.82 + 0.18 * sin(uTime * 0.45 + uPhase);

    float alpha = edgeX * edgeY * uOpacity * shimmer;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

/**
 * Manages the procedural dark-fantasy sunset sky dome, drifting clouds, distant glowing sun,
 * lightweight additive crepuscular light rays, and PMREM environment lighting.
 */
export class SkyAtmosphere {
  /**
   * @param {THREE.Scene} scene
   * @param {THREE.PerspectiveCamera} camera
   */
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;

    // Low NW sunset sun direction visible cleanly down the avenue corridor
    this.sunDirection = new THREE.Vector3(-0.36, 0.19, -0.91).normalize();
    this.fogColor = new THREE.Color(0x1d132f);

    this._skyUniforms = {
      uSunDir: { value: this.sunDirection.clone() },
      uTime: { value: 0 },
    };

    this._rayMaterials = [];
    this._envTarget = null;

    this._skyDome = this._createSkyDome();
    this.scene.add(this._skyDome);

    this._rayGroup = this._createLightRays();
    this.scene.add(this._rayGroup);
  }

  /**
   * Bake a lightweight environment map from the procedural sunset sky dome
   * for subtle metallic/glass reflections across buildings and armor.
   * @param {THREE.WebGLRenderer} renderer
   */
  applyEnvironmentMap(renderer) {
    if (!renderer) return;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(20, 24, 16);
    const envMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      uniforms: {
        uSunDir: { value: this.sunDirection.clone() },
        uTime: { value: 0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
    });
    envScene.add(new THREE.Mesh(envGeo, envMat));

    if (this._envTarget) {
      this._envTarget.dispose();
    }
    this._envTarget = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this._envTarget.texture;
    this.scene.environmentIntensity = 0.45;

    envGeo.dispose();
    envMat.dispose();
    pmrem.dispose();
  }

  /**
   * Advance cloud drift and keep the sky dome centered horizontally on the camera
   * while remaining completely independent of camera vertical movement.
   * @param {number} elapsed
   */
  update(elapsed) {
    this._skyUniforms.uTime.value = elapsed;

    // Track camera X/Z only so jumping or vertical camera motion never shifts the horizon
    this._skyDome.position.set(this.camera.position.x, 0, this.camera.position.z);

    for (const mat of this._rayMaterials) {
      mat.uniforms.uTime.value = elapsed;
    }
  }

  _createSkyDome() {
    const geometry = new THREE.SphereGeometry(210, 48, 32);
    const material = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      uniforms: this._skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'ProceduralSunsetSky';
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;
    return mesh;
  }

  _createLightRays() {
    const group = new THREE.Group();
    group.name = 'SunsetLightRays';

    const rayConfigs = [
      { pos: [-12, 19, -24], width: 14, height: 42, color: 0xfb923c, opacity: 0.075, rotY: 0.35, phase: 0.0 },
      { pos: [2, 20, -28], width: 18, height: 46, color: 0xfdba74, opacity: 0.065, rotY: 0.15, phase: 1.7 },
      { pos: [14, 18, -14], width: 13, height: 38, color: 0xc084fc, opacity: 0.055, rotY: -0.25, phase: 3.1 },
      { pos: [-6, 17, -6], width: 15, height: 38, color: 0xf97316, opacity: 0.05, rotY: 0.45, phase: 4.5 },
    ];

    for (const cfg of rayConfigs) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: RAY_VERTEX_SHADER,
        fragmentShader: RAY_FRAGMENT_SHADER,
        uniforms: {
          uColor: { value: new THREE.Color(cfg.color) },
          uOpacity: { value: cfg.opacity },
          uTime: { value: 0 },
          uPhase: { value: cfg.phase },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this._rayMaterials.push(mat);

      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cfg.width, cfg.height), mat);
      mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      // Tilt light rays downward along the sun's incoming angle
      mesh.rotation.set(0.42, cfg.rotY, -0.28);
      group.add(mesh);
    }

    return group;
  }

  /**
   * Toggle visibility of the dusk sky dome and sunset light rays (used for nighttime post-credit teaser).
   * @param {boolean} visible
   */
  setVisible(visible) {
    if (this._skyDome) this._skyDome.visible = visible;
    if (this._rayGroup) this._rayGroup.visible = visible;
    if (this.scene && this._envTarget) {
      this.scene.environmentIntensity = visible ? 0.45 : 0.04;
    }
  }

  /**
   * Dispose sky dome, light rays, and PMREM environment resources cleanly.
   */
  dispose() {
    if (this._skyDome) {
      this.scene.remove(this._skyDome);
      this._skyDome.geometry?.dispose();
      this._skyDome.material?.dispose();
      this._skyDome = null;
    }
    if (this._rayGroup) {
      this.scene.remove(this._rayGroup);
      this._rayGroup.traverse((n) => {
        if (n.isMesh) {
          n.geometry?.dispose();
          n.material?.dispose();
        }
      });
      this._rayGroup = null;
    }
    this._rayMaterials = [];
    if (this._envTarget) {
      this._envTarget.dispose();
      this._envTarget = null;
    }
    this.scene.environment = null;
  }
}
