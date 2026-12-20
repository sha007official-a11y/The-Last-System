import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import {
  DARK_FOREST_CITY_BASE_PATH,
  DARK_FOREST_NATURE_BASE_PATH,
  DARK_FOREST_NATURE_FILES,
  DARK_FOREST_ROCKS_BASE_PATH,
  DARK_FOREST_ROCK_FILES,
  DARK_FOREST_ROCK_TEXTURE_URL,
  DARK_FOREST_RUINS_GLTF_BASE_PATH,
  DARK_FOREST_RUINS_TEX_BASE_PATH,
  DARK_FOREST_RUIN_FILES,
  DARK_FOREST_VILLAGE_FILES,
} from '../assets/darkForestAssetCatalog.js';
import { AssetLoader } from '../engine/AssetLoader.js';
import { MagicGate } from './MagicGate.js';

const FOREST_LIMIT_X = 56;
const FOREST_LIMIT_Z = 62;
const EMPTY_IMAGE_DATA_URL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const DARK_FOREST_PALETTE = Object.freeze({
  fog: 0x4b3b42,
  skyTop: 0x26324d,
  skyMid: 0x5c475f,
  skyHorizon: 0xd46a36,
  birchBarkTint: 0xb0a392,
  earthBarkTint: 0x7d634c,
  birchLeafTint: 0x8fa154,
  mapleLeafTint: 0x6b8742,
  bushLeafTint: 0x647d3e,
  grassTint: 0x6f8742,
  flowerTint: 0x8fa15e,
  ruinStoneTint: 0x7a7d76,
  charredBrickTint: 0x82766a,
  roadSlateTint: 0x88847b,
  rockTint: 0x7e7e78,
});

function createForestGroundTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Smooth earthy moss-green and brown woodland ground (zero blocky grid dots)
  ctx.fillStyle = '#3b4524';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = seeded01(i * 3.1 + 1) * size;
    const y = seeded01(i * 7.3 + 2) * size;
    const rx = 10 + seeded01(i * 5.9 + 3) * 26;
    const ry = 8 + seeded01(i * 11.1 + 4) * 22;
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(82, 65, 42, 0.24)'
        : i % 3 === 0
          ? 'rgba(70, 92, 38, 0.26)'
          : i % 2 === 0
            ? 'rgba(42, 54, 24, 0.24)'
            : 'rgba(108, 92, 54, 0.16)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, seeded01(i * 2.3) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  return tex;
}

function createAfternoonPollenTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 250, 224, 0.95)');
  grad.addColorStop(0.45, 'rgba(236, 222, 174, 0.45)');
  grad.addColorStop(1, 'rgba(236, 222, 174, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Deterministic hash in [0, 1) for stable organic forest layout without runtime RNG drift.
 */
function seeded01(seed) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Checks whether (x, z) lies inside playable road corridors, entrance clearings,
 * village forecourts, or ancient ruin arenas so trees/rocks never obstruct paths.
 */
function isForestClearway(x, z) {
  // Central broken road corridor running North-South (z = -62..62)
  if (Math.abs(x) < 5.8 && z >= -62 && z <= 62) return true;
  // Entrance plaza around arrival MagicGate (z = 44..61)
  if (Math.abs(x) < 11.5 && z >= 43 && z <= 61) return true;
  // Ruined Stone Gate courtyard (z = 4..13)
  if (Math.abs(x) < 11.2 && z >= 3 && z <= 14) return true;
  // Destroyed Village side alleys & house pads (z = 12..39)
  if (Math.abs(x) < 30 && z >= 19 && z <= 27) return true;
  if (Math.abs(x) >= 9 && Math.abs(x) <= 27 && z >= 12 && z <= 39) return true;
  // Ancient Ruins central glade + West/East wings (z = -35..-13)
  if (Math.abs(x) < 28 && z >= -31 && z <= -17) return true;
  if (Math.abs(x) < 14.5 && z >= -36 && z <= -12) return true;
  // Mysterious Deeper Forest Gate clearing (z = -62..-48)
  if (Math.abs(x) < 11.5 && z >= -62 && z <= -48) return true;
  return false;
}

/**
 * Mission 03 Open-World Forest environment (Daytime Afternoon Dark-Fantasy Woodland):
 * - Warm afternoon sunlight filtering through dense varied Birch, Maple & twisted Dead tree canopies
 * - Natural green, olive, earthy brown, moss green, and stone grey color palette (no neon/night-time glow)
 * - Dense instanced vegetation: bushes, wildflowers, grass tufts, exposed roots, fallen branches & boulders
 * - Destroyed mossy village houses, broken stone road, shattered stone gate & weathered ancient ruins
 */
export class DarkForestScene {
  /**
   * @param {THREE.Scene} scene
   * @param {THREE.PerspectiveCamera} [camera]
   */
  constructor(scene, camera = null) {
    this.scene = scene;
    this.camera = camera;

    this._natureLoader = new AssetLoader(DARK_FOREST_NATURE_BASE_PATH);
    this._cityRuinsLoader = new AssetLoader(DARK_FOREST_CITY_BASE_PATH);
    this._scifiRuinsLoader = new AssetLoader(DARK_FOREST_RUINS_GLTF_BASE_PATH, {
      textureResourcePath: DARK_FOREST_RUINS_TEX_BASE_PATH,
    });

    this._root = null;
    this._instancedMeshes = [];
    this._extraDisposables = [];
    this._colliders = [];
    this._particles = null;
    this._particleSpeeds = null;

    this.magicGate = null; // Arrival gate (South entrance)
    this.deeperGate = null; // Deeper Forest Gateway (North horizon)
    this._rockTexture = null;
    this._isBuilt = false;

    this.spawnPosition = new THREE.Vector3(0, 0, 50.5);
    this.spawnYaw = Math.PI; // Facing North (-Z) along the broken forest road
  }

  /**
   * Load curated nature, rock FBX, village ruin, and ancient stone assets and build the afternoon forest.
   * @returns {Promise<void>}
   */
  async build() {
    if (this._isBuilt) return;
    this._isBuilt = true;

    this._instancedMeshes = [];
    this._extraDisposables = [];
    this._colliders = [];

    this._root = new THREE.Group();
    this._root.name = 'DarkForestRoot';
    this.scene.add(this._root);

    this.scene.background = new THREE.Color(DARK_FOREST_PALETTE.skyMid);
    this.scene.environment = null;
    this.scene.fog = new THREE.FogExp2(DARK_FOREST_PALETTE.fog, 0.0068);

    const [
      natureTemplates,
      villageTemplates,
      ruinTemplates,
      rockAssets,
      arrivalGate,
      deeperGate,
    ] = await Promise.all([
      this._natureLoader.loadCatalog(DARK_FOREST_NATURE_FILES, { isCityAsset: false }),
      this._cityRuinsLoader.loadCatalog(DARK_FOREST_VILLAGE_FILES, { isCityAsset: true }),
      this._scifiRuinsLoader.loadCatalog(DARK_FOREST_RUIN_FILES, { isCityAsset: false }),
      this._loadRockTemplates(),
      new MagicGate({
        scale: 0.0076,
        interactRadius: 4.5,
        runeColor: 0x7c3aed,
        lightColor: 0x818cf8,
        portalColorA: 0x3b82f6,
        portalColorB: 0x9333ea,
        rimColor: 0xddd6fe,
      }).load(),
      new MagicGate({
        scale: 0.0084,
        interactRadius: 5.0,
        runeColor: 0x7c3aed,
        lightColor: 0x7c3aed,
        portalColorA: 0x3b82f6,
        portalColorB: 0x9333ea,
        rimColor: 0xddd6fe,
      }).load(),
    ]);

    // Controlled violet/blue magical portal illumination around nearby ground, stone, and nearest trees
    for (const gate of [arrivalGate, deeperGate]) {
      gate._baseLightIntensity = 15;
      if (gate?._gateLight) {
        gate._gateLight.intensity = 15;
        gate._gateLight.distance = 17.5;
        gate._gateLight.decay = 1.45;
      }
      if (gate?._glowMat) {
        gate._glowMat.emissiveIntensity = 1.35;
      }
    }

    this._rethemeNatureTemplates(natureTemplates);
    this._rethemeVillageTemplates(villageTemplates);
    this._rethemeRuinTemplates(ruinTemplates);

    this._setupSkyAndLighting();
    this._buildTerrain();
    this._buildBrokenRoadAndPathways(villageTemplates);
    this._buildRuinedStoneGate(villageTemplates, ruinTemplates);
    this._buildDestroyedVillage(villageTemplates, rockAssets);
    // Replace sci-fi ruins call with natural mossy stone plinth + weathered brick pillars (zero neon/red trim)
    this._buildAncientRuins(villageTemplates, rockAssets);
    this._buildInstancedForestAndRocks(natureTemplates, rockAssets);
    this._buildWoodlandDetailsAndParticles();

    // 1. Arrival Stone Gate (South entrance z = 60.5 facing North, clear behind Hero camera)
    arrivalGate.setPlacement(0, 0, 60.5, -Math.PI / 2);
    this._root.add(arrivalGate.root);
    this._colliders.push(...arrivalGate.getColliders());
    this.magicGate = arrivalGate;

    // 2. Deeper Forest Gateway (North horizon z = -58 facing South)
    deeperGate.setPlacement(0, 0, -58.0, Math.PI / 2);
    this._root.add(deeperGate.root);
    this._colliders.push(...deeperGate.getColliders());
    this.deeperGate = deeperGate;
  }

  /**
   * Walkable terrain elevation (gently raised Ancient Ruins stone plinth at (0, -24)).
   */
  getGroundHeight(x, z) {
    const daisDist = Math.hypot(x, z + 24.0);
    if (daisDist <= 3.6) return 0.14;
    if (daisDist < 4.2) return ((4.2 - daisDist) / 0.6) * 0.14;
    return 0;
  }

  /**
   * Keep player, companions, and enemies inside playable forest terrain and outside solid ruins/trees/rocks.
   */
  resolveCollision(pos, radius) {
    pos.x = THREE.MathUtils.clamp(pos.x, -FOREST_LIMIT_X + radius, FOREST_LIMIT_X - radius);
    pos.z = THREE.MathUtils.clamp(pos.z, -FOREST_LIMIT_Z + radius, FOREST_LIMIT_Z - radius);

    for (const box of this._colliders) {
      if (pos.y >= box.max.y - 0.2) continue;
      this._pushOutOfBox(pos, radius, box);
    }
  }

  /**
   * Line-of-sight helper compatible with worldProxy & EnemyAI.
   */
  hasLineOfSight(fromPos, toPos) {
    const dx = toPos.x - fromPos.x;
    const dz = toPos.z - fromPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.8) return true;

    const steps = Math.min(20, Math.max(3, Math.ceil(dist / 1.2)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = fromPos.x + dx * t;
      const sz = fromPos.z + dz * t;
      for (const box of this._colliders) {
        if (box.max.y < 1.2) continue;
        if (sx >= box.min.x && sx <= box.max.x && sz >= box.min.z && sz <= box.max.z) {
          return false;
        }
      }
    }
    return true;
  }

  /**
   * Camera collision guard for ruined structures & dense boulder outcrops.
   */
  clampCameraPosition(lookAtPos, camPos) {
    if (camPos.y < 0.45) camPos.y = 0.45;
  }

  isNearMagicGate(position) {
    return Boolean(this.magicGate && this.magicGate.isPlayerNear(position));
  }

  isNearDeeperGate(position) {
    return Boolean(this.deeperGate && this.deeperGate.isPlayerNear(position));
  }

  update(delta, elapsed) {
    this.magicGate?.update(delta, elapsed);
    this.deeperGate?.update(delta, elapsed);

    if (this._particles && this._particleSpeeds) {
      const attr = this._particles.geometry.getAttribute('position');
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) + this._particleSpeeds[i] * delta;
        if (y > 9.0) y = 0.35;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
  }

  dispose() {
    if (!this._isBuilt) return;
    this._isBuilt = false;

    if (this.magicGate) {
      this.magicGate.dispose();
      this.magicGate = null;
    }
    if (this.deeperGate) {
      this.deeperGate.dispose();
      this.deeperGate = null;
    }

    for (const item of this._extraDisposables) {
      item.dispose?.();
    }
    this._extraDisposables = [];

    for (const inst of this._instancedMeshes) {
      inst.dispose();
    }
    this._instancedMeshes = [];

    if (this._rockTexture) {
      this._rockTexture.dispose();
      this._rockTexture = null;
    }

    if (this._root) {
      this._root.traverse((node) => {
        if (node.isMesh && !node.isInstancedMesh) {
          node.geometry?.dispose();
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          for (const m of mats) m?.dispose();
        }
      });
      this.scene.remove(this._root);
      this._root = null;
    }

    this._natureLoader.dispose();
    this._cityRuinsLoader.dispose();
    this._scifiRuinsLoader.dispose();

    this._colliders = [];
    this._particles = null;
    this.scene.fog = null;
    this.scene.background = null;
  }

  // ---------------------------------------------------------------------------
  // Private Loaders & Natural Daytime Woodland Re-theming
  // ---------------------------------------------------------------------------

  async _loadRockTemplates() {
    const texLoader = new THREE.TextureLoader();
    const rawRockTex = await texLoader.loadAsync(DARK_FOREST_ROCK_TEXTURE_URL);
    const rockTex = this._downscaleTexture(rawRockTex, 512);
    this._rockTexture = rockTex;

    const rockMat = new THREE.MeshStandardMaterial({
      map: rockTex,
      color: new THREE.Color(DARK_FOREST_PALETTE.rockTint),
      roughness: 0.92,
      metalness: 0.05,
    });
    this._extraDisposables.push(rockMat);

    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) =>
      /\.fbx($|\?)/i.test(url) ? url : EMPTY_IMAGE_DATA_URL
    );
    const fbxLoader = new FBXLoader(manager);
    fbxLoader.setPath(DARK_FOREST_ROCKS_BASE_PATH);

    const entries = await Promise.all(
      Object.entries(DARK_FOREST_ROCK_FILES).map(async ([key, filename]) => {
        const group = await fbxLoader.loadAsync(filename);
        group.traverse((n) => {
          if (!n.isMesh) return;
          const oldMats = Array.isArray(n.material) ? n.material : [n.material];
          for (const om of oldMats) om?.dispose?.();
          n.material = rockMat;
          n.castShadow = true;
          n.receiveShadow = true;
        });
        return [key, group];
      })
    );

    return Object.fromEntries(entries);
  }

  _downscaleTexture(tex, maxSize = 512) {
    const img = tex.image;
    if (!img || !img.width || !img.height || (img.width <= maxSize && img.height <= maxSize)) {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    }
    const canvas = document.createElement('canvas');
    canvas.width = maxSize;
    canvas.height = maxSize;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, maxSize, maxSize);
      const resized = new THREE.CanvasTexture(canvas);
      resized.colorSpace = THREE.SRGBColorSpace;
      resized.needsUpdate = true;
      tex.dispose();
      return resized;
    }
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _rethemeNatureTemplates(templates) {
    const visited = new Set();
    for (const [key, root] of Object.entries(templates)) {
      const isBirch = key.startsWith('birch');
      const isMaple = key.startsWith('maple');
      const isGrass = key.startsWith('grass');
      const isFlower = key.startsWith('flower') || key.includes('Flowers');

      root.traverse((node) => {
        if (!node.isMesh) return;
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of mats) {
          if (!mat || visited.has(mat)) continue;
          visited.add(mat);

          // Strip any unintended emissive glow from plants/trees
          if (mat.emissive) mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;

          const name = (mat.name || '').toLowerCase();
          if (name.includes('leaves') || name.includes('bush') || name.includes('grass') || isGrass) {
            const leafHex = isBirch
              ? DARK_FOREST_PALETTE.birchLeafTint
              : isMaple
                ? DARK_FOREST_PALETTE.mapleLeafTint
                : isGrass
                  ? DARK_FOREST_PALETTE.grassTint
                  : DARK_FOREST_PALETTE.bushLeafTint;
            mat.color.multiply(new THREE.Color(leafHex));
            mat.roughness = 0.86;
          } else if (name.includes('flower') || isFlower) {
            mat.color.multiply(new THREE.Color(DARK_FOREST_PALETTE.flowerTint));
            mat.roughness = 0.84;
          } else {
            const barkHex = isBirch
              ? DARK_FOREST_PALETTE.birchBarkTint
              : DARK_FOREST_PALETTE.earthBarkTint;
            mat.color.multiply(new THREE.Color(barkHex));
            mat.roughness = 0.92;
          }
          mat.needsUpdate = true;
        }
      });
    }
  }

  _rethemeVillageTemplates(templates) {
    const visited = new Set();
    for (const [key, root] of Object.entries(templates)) {
      const isRoad = key === 'brokenRoadSlab' || key === 'brokenCurb';
      const tint = isRoad
        ? DARK_FOREST_PALETTE.roadSlateTint
        : DARK_FOREST_PALETTE.charredBrickTint;

      root.traverse((node) => {
        if (!node.isMesh) return;
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of mats) {
          if (!mat || visited.has(mat)) continue;
          visited.add(mat);
          // Natural shadowed interiors (no purple or lit-building glow)
          if (mat.name && mat.name.startsWith('MI_FakeInterior_')) {
            mat.color.setHex(0x1b1e19);
            mat.emissive?.setHex(0x000000);
            mat.emissiveIntensity = 0;
          } else {
            mat.color.multiply(new THREE.Color(tint));
            mat.roughness = Math.max(0.78, mat.roughness ?? 0.88);
            mat.metalness = 0.05;
          }
          mat.needsUpdate = true;
        }
      });
    }
  }

  _rethemeRuinTemplates(templates) {
    const visited = new Set();
    for (const root of Object.values(templates)) {
      root.traverse((node) => {
        if (!node.isMesh) return;
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of mats) {
          if (!mat || visited.has(mat)) continue;
          visited.add(mat);
          // Remove all sci-fi / neon purple strips so ancient ruins read as weathered moss-grey stone
          if (mat.name === 'M_Light' || mat.name === 'M_LightFade_Red') {
            mat.color.setHex(0x555c54);
            mat.emissive?.setHex(0x000000);
            mat.emissiveIntensity = 0;
            mat.roughness = 0.92;
          } else {
            mat.color.multiply(new THREE.Color(DARK_FOREST_PALETTE.ruinStoneTint));
            mat.roughness = 0.9;
            mat.metalness = 0.08;
          }
          mat.needsUpdate = true;
        }
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Afternoon Sky, Sunbeams & Natural Daylight Lighting
  // ---------------------------------------------------------------------------

  _setupSkyAndLighting() {
    // Clear afternoon sky dome transitioning from warm golden horizon to cool slate-blue zenith
    const skyGeo = new THREE.SphereGeometry(195, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(DARK_FOREST_PALETTE.skyTop) },
        uMid: { value: new THREE.Color(DARK_FOREST_PALETTE.skyMid) },
        uBot: { value: new THREE.Color(DARK_FOREST_PALETTE.skyHorizon) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uBot;
        varying vec3 vPos;
        void main() {
          float h = normalize(vPos).y;
          vec3 col = mix(uBot, uMid, smoothstep(-0.04, 0.24, h));
          col = mix(col, uTop, smoothstep(0.20, 0.72, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this._root.add(skyDome);
    this._extraDisposables.push(skyGeo, skyMat);

    // Low golden-orange Sunset Sun disc + soft amber halo creating longer canopy shadows
    const sunGeo = new THREE.CircleGeometry(9.0, 28);
    const sunMat = new THREE.MeshBasicMaterial({
      color: 0xffb36b,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const sunDisc = new THREE.Mesh(sunGeo, sunMat);
    sunDisc.position.set(-64, 24, -48);
    sunDisc.lookAt(0, 0, 0);

    const haloGeo = new THREE.RingGeometry(9.0, 25.0, 32);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sunHalo = new THREE.Mesh(haloGeo, haloMat);
    sunHalo.position.copy(sunDisc.position);
    sunHalo.lookAt(0, 0, 0);
    this._root.add(sunDisc, sunHalo);
    this._extraDisposables.push(sunGeo, sunMat, haloGeo, haloMat);

    // Slightly darker twilight-woodland hemisphere fill keeping paths, Hero & enemies clearly readable
    const hemi = new THREE.HemisphereLight(0x9fb0cc, 0x2e281f, 1.12);
    this._root.add(hemi);

    // Primary Late-Afternoon Sunset Sunlight casting longer dramatic shadows through dense canopies
    const sunsetLight = new THREE.DirectionalLight(0xff9c54, 2.35);
    sunsetLight.position.set(-56, 22, -40);
    sunsetLight.castShadow = true;
    sunsetLight.shadow.mapSize.set(1024, 1024);
    sunsetLight.shadow.camera.near = 6;
    sunsetLight.shadow.camera.far = 205;
    const sd = 74;
    sunsetLight.shadow.camera.left = -sd;
    sunsetLight.shadow.camera.right = sd;
    sunsetLight.shadow.camera.top = sd;
    sunsetLight.shadow.camera.bottom = -sd;
    sunsetLight.shadow.bias = -0.0007;
    sunsetLight.shadow.normalBias = 0.03;
    this._root.add(sunsetLight);

    // Soft opposite dusk sky fill so shaded ruins, trunks, and monsters remain legible
    const duskFill = new THREE.DirectionalLight(0x7c8aa6, 0.56);
    duskFill.position.set(32, 18, 36);
    this._root.add(duskFill);
  }

  _buildTerrain() {
    const tex = createForestGroundTexture();
    const groundGeo = new THREE.PlaneGeometry(240, 240);
    const groundMat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    this._root.add(ground);
    this._extraDisposables.push(tex, groundGeo, groundMat);
  }

  _buildBrokenRoadAndPathways(t) {
    // Broken stone road slabs & weathered curbs running North-South (z = 54 .. -54)
    const roadZs = [54, 48, 42, 36, 30, 24, 18, 12, 6, 0, -6, -12, -18, -30, -36, -42, -48, -54];
    for (let i = 0; i < roadZs.length; i++) {
      const z = roadZs[i];
      const slab = this._cityRuinsLoader.instantiate(t.brokenRoadSlab, {
        castShadow: false,
        receiveShadow: true,
      });
      slab.scale.set(1.22, 0.25, 0.92);
      slab.position.set(((i % 3) - 1) * 0.22, -0.005, z);
      slab.rotation.y = ((i % 5) - 2) * 0.045;
      this._root.add(slab);

      if (i % 2 === 0) {
        for (const side of [-1, 1]) {
          const curb = this._cityRuinsLoader.instantiate(t.brokenCurb, {
            castShadow: false,
            receiveShadow: true,
          });
          curb.scale.set(1.0, 0.65, 1.35);
          curb.position.set(side * 4.35, -0.02, z + side * 0.4);
          curb.rotation.set(0, side * 0.14 + (i % 3) * 0.06, side * 0.05);
          this._root.add(curb);
        }
      }
    }

    // Side trails branching East & West into the Destroyed Village (z = 23)
    for (const side of [-1, 1]) {
      for (const offset of [9.0, 15.0, 21.0]) {
        const trail = this._cityRuinsLoader.instantiate(t.brokenCurb, {
          castShadow: false,
          receiveShadow: true,
        });
        trail.scale.set(1.4, 0.45, 1.4);
        trail.position.set(side * offset, -0.015, 23.0 + (side * (offset % 4)) * 0.2);
        trail.rotation.y = Math.PI / 2 + (offset % 3) * 0.08;
        this._root.add(trail);
      }
    }
  }

  _buildRuinedStoneGate(vt, rt) {
    // Weathered ancient stone gate at z = 8 framing entry into the deep forest glade
    const gateZ = 8.0;
    for (const side of [-1, 1]) {
      const px = side * 4.8;
      const base = this._cityRuinsLoader.instantiate(vt.brickPillarBottom);
      base.position.set(px, 0, gateZ);
      base.scale.set(1.8, 1.6, 1.8);
      this._root.add(base);

      const mid = this._cityRuinsLoader.instantiate(vt.brickPillarCenter);
      mid.position.set(px, 3.8, gateZ);
      mid.scale.set(1.8, 1.4, 1.8);
      mid.rotation.z = side * -0.05;
      this._root.add(mid);

      const cap = this._cityRuinsLoader.instantiate(vt.brickPillarTop);
      cap.position.set(px, 6.9, gateZ);
      cap.scale.set(1.8, 1.4, 1.8);
      cap.rotation.z = side * -0.07;
      this._root.add(cap);

      const flankCol = this._scifiRuinsLoader.instantiate(rt.columnHollow);
      flankCol.position.set(side * 7.2, 0, gateZ);
      flankCol.scale.set(1.1, 1.05, 1.1);
      this._root.add(flankCol);

      this._colliders.push(
        new THREE.Box3(
          new THREE.Vector3(px - 1.5, 0, gateZ - 1.5),
          new THREE.Vector3(px + 1.5, 8.0, gateZ + 1.5)
        ),
        new THREE.Box3(
          new THREE.Vector3(side * 7.2 - 1.0, 0, gateZ - 1.0),
          new THREE.Vector3(side * 7.2 + 1.0, 5.2, gateZ + 1.0)
        )
      );
    }

    const brokenLintel = this._cityRuinsLoader.instantiate(vt.brickTopTrim);
    brokenLintel.position.set(-2.9, 6.8, gateZ);
    brokenLintel.scale.set(2.8, 1.4, 1.7);
    brokenLintel.rotation.z = -0.22;
    this._root.add(brokenLintel);
  }

  _buildDestroyedVillage(vt, rockAssets) {
    // 1. Abandoned weathered stone/timber village houses blending into woodland
    const houses = [
      { x: -16.5, z: 32.5, rotY: Math.PI / 2, tiltZ: -0.05 },
      { x: 17.0, z: 31.5, rotY: -Math.PI / 2, tiltZ: 0.04 },
      { x: -17.5, z: 16.0, rotY: Math.PI / 2 + 0.12, tiltZ: -0.06 },
    ];
    for (const h of houses) {
      const m = this._cityRuinsLoader.instantiate(vt.abandonedCottage);
      m.position.set(h.x, -0.35, h.z);
      m.rotation.set(0, h.rotY, h.tiltZ);
      m.scale.setScalar(0.92);
      this._root.add(m);
      this._colliders.push(
        new THREE.Box3(
          new THREE.Vector3(h.x - 5.4, 0, h.z - 5.2),
          new THREE.Vector3(h.x + 5.4, 9.0, h.z + 5.2)
        )
      );
    }

    // 2. Ruined brick walls, open wooden doorways, and collapsed slate roofs (East Village shell at (16.5, 15.5))
    const shellOrigin = { x: 16.5, z: 15.5 };
    const shellWalls = [
      { key: 'brickWallTall', dx: -3.2, dz: 0, rotY: Math.PI / 2, sx: 2.2, sy: 1.4, tilt: 0.08 },
      { key: 'brickWallShort', dx: 0, dz: -3.2, rotY: 0, sx: 2.4, sy: 1.3, tilt: -0.14 },
      { key: 'woodDoorFrame', dx: -2.0, dz: 3.1, rotY: 0, sx: 1.4, sy: 1.25, tilt: 0.06 },
      { key: 'slateRoofCorner', dx: 1.4, dz: 0.4, rotY: 0.4, sx: 2.2, sy: 1.1, tilt: 0.42 },
    ];
    for (const sw of shellWalls) {
      const mesh = this._cityRuinsLoader.instantiate(vt[sw.key]);
      mesh.position.set(
        shellOrigin.x + sw.dx,
        sw.key === 'slateRoofCorner' ? 0.55 : 0,
        shellOrigin.z + sw.dz
      );
      mesh.rotation.set(sw.tilt * 0.5, sw.rotY, sw.tilt);
      mesh.scale.set(sw.sx, sw.sy, 1.4);
      this._root.add(mesh);
    }
    this._colliders.push(
      new THREE.Box3(
        new THREE.Vector3(shellOrigin.x - 4.5, 0, shellOrigin.z - 4.2),
        new THREE.Vector3(shellOrigin.x + 4.2, 4.5, shellOrigin.z + 4.2)
      )
    );

    // 3. Fallen masonry rubble boulders around the destroyed village edges
    const rubble = [
      { key: 'rock2', x: -10.5, z: 28.0, s: 1.05 },
      { key: 'rock3', x: 10.2, z: 27.5, s: 1.1 },
      { key: 'rock4', x: -10.8, z: 18.0, s: 0.95 },
      { key: 'rock1', x: 11.2, z: 19.0, s: 1.0 },
    ];
    for (const rb of rubble) {
      if (!rockAssets[rb.key]) continue;
      const m = rockAssets[rb.key].clone(true);
      m.position.set(rb.x, -0.08, rb.z);
      m.rotation.y = rb.x * 0.7;
      m.scale.setScalar(0.011 * rb.s);
      this._root.add(m);
    }
  }

  _buildAncientRuins(vt, rockAssets) {
    // Central weathered stone dais at (0, 0, -24) built from natural mossy stone (no sci-fi red trim)
    const daisGeo = new THREE.CylinderGeometry(3.9, 4.35, 0.28, 24);
    const daisMat = new THREE.MeshStandardMaterial({
      color: 0x6b6f66,
      roughness: 0.94,
      metalness: 0.04,
    });
    const dais = new THREE.Mesh(daisGeo, daisMat);
    dais.position.set(0, 0.02, -24.0);
    dais.receiveShadow = true;
    dais.castShadow = false;
    this._root.add(dais);
    this._extraDisposables.push(daisGeo, daisMat);

    // West & East weathered stone pillars & ruined brick arch fragments framing the shaded glade
    const pillars = [
      { key: 'brickPillarBottom', x: -11.5, z: -29.0, rotY: 0.2, tilt: 0.08, sx: 1.5, sy: 1.4 },
      { key: 'brickPillarCenter', x: -11.5, z: -29.0, rotY: 0.2, tilt: 0.08, sx: 1.5, sy: 1.3, y: 3.1, noCol: true },
      { key: 'brickPillarBottom', x: -12.5, z: -19.0, rotY: 0.6, tilt: -0.06, sx: 1.45, sy: 1.2 },
      { key: 'brickPillarBottom', x: 11.5, z: -29.0, rotY: -0.3, tilt: -0.08, sx: 1.5, sy: 1.4 },
      { key: 'brickPillarCenter', x: 11.5, z: -29.0, rotY: -0.3, tilt: -0.08, sx: 1.5, sy: 1.2, y: 3.1, noCol: true },
      { key: 'brickPillarBottom', x: 12.5, z: -19.0, rotY: -0.5, tilt: 0.07, sx: 1.45, sy: 1.25 },
      { key: 'brickWallTall', x: -20.5, z: -24.0, rotY: 0.25, tilt: 0.04, sx: 2.2, sy: 1.3 },
      { key: 'brickWallShort', x: 20.5, z: -24.0, rotY: Math.PI - 0.25, tilt: -0.04, sx: 2.2, sy: 1.25 },
    ];
    for (const p of pillars) {
      const m = this._cityRuinsLoader.instantiate(vt[p.key]);
      m.position.set(p.x, p.y || 0, p.z);
      m.rotation.set(0, p.rotY, p.tilt);
      m.scale.set(p.sx, p.sy, 1.5);
      this._root.add(m);
      if (!p.noCol) {
        this._colliders.push(
          new THREE.Box3(
            new THREE.Vector3(p.x - 1.35, 0, p.z - 1.35),
            new THREE.Vector3(p.x + 1.35, 5.2, p.z + 1.35)
          )
        );
      }
    }

    // Ring of ancient mossy boulders circling the ruined stone sanctuary
    const circleRocks = [
      { key: 'rock3', x: -6.4, z: -27.8, s: 1.05 },
      { key: 'rock4', x: 6.5, z: -27.6, s: 1.0 },
      { key: 'rock2', x: -6.8, z: -20.2, s: 0.95 },
      { key: 'rock5', x: 6.6, z: -20.4, s: 1.1 },
    ];
    for (const rc of circleRocks) {
      if (!rockAssets[rc.key]) continue;
      const m = rockAssets[rc.key].clone(true);
      m.position.set(rc.x, -0.08, rc.z);
      m.rotation.y = rc.x * 0.6;
      m.scale.setScalar(0.011 * rc.s);
      this._root.add(m);
      this._colliders.push(
        new THREE.Box3(
          new THREE.Vector3(rc.x - 0.9, 0, rc.z - 0.9),
          new THREE.Vector3(rc.x + 0.9, 2.0, rc.z + 0.9)
        )
      );
    }
  }

  _buildInstancedForestAndRocks(natureTemplates, rockAssets) {
    const batches = new Map();
    const pushBatch = (key, tmpl, x, y, z, scale, rotY, castShadow, tiltX = 0, tiltZ = 0) => {
      if (!tmpl) return;
      if (!batches.has(key)) batches.set(key, { tmpl, list: [] });
      batches.get(key).list.push({ x, y, z, scale, rotY, castShadow, tiltX, tiltZ });
    };

    const birchKeys = ['birchTree1', 'birchTree2', 'birchTree3', 'birchTree4', 'birchTree5'];
    const mapleKeys = ['mapleTree1', 'mapleTree2', 'mapleTree3', 'mapleTree4', 'mapleTree5'];
    const deadKeys = ['deadTree1', 'deadTree2', 'deadTree3', 'deadTree4', 'deadTree5', 'deadTree6'];
    const bushKeys = ['bush', 'bushLarge', 'bushSmall', 'bushFlowers', 'bushSmallFlowers'];
    const grassKeys = ['grassLarge', 'grassLargeExtruded', 'grassSmall'];
    const flowerKeys = ['flowerClump3', 'flowerClump4'];

    const placedTrees = [];
    const pickTreeKey = (idx, isDeepZone = false) => {
      const r = seeded01(idx * 3.17 + 1.3);
      if (r < (isDeepZone ? 0.18 : 0.11)) {
        return deadKeys[idx % deadKeys.length];
      }
      if (r < 0.56) {
        return mapleKeys[idx % mapleKeys.length];
      }
      return birchKeys[idx % birchKeys.length];
    };

    const tryAddTree = (tx, tz, idx, scaleMin = 0.85, scaleRange = 0.62, isDeepZone = false) => {
      if (tx < -55 || tx > 55 || tz < -60 || tz > 60) return;
      if (isForestClearway(tx, tz)) return;

      // Keep tree trunks spaced enough that players never clip awkwardly
      for (const prev of placedTrees) {
        const dx = tx - prev.x;
        const dz = tz - prev.z;
        if (dx * dx + dz * dz < 6.4) return;
      }

      const key = pickTreeKey(idx, isDeepZone);
      const scale = scaleMin + seeded01(idx * 7.9 + 2.1) * scaleRange;
      const rotY = seeded01(idx * 11.3) * Math.PI * 2;
      const tiltX = (seeded01(idx * 5.1) - 0.5) * 0.06;
      const tiltZ = (seeded01(idx * 9.7) - 0.5) * 0.06;
      const castShadow = Math.abs(tx) <= 44 && Math.abs(tz) <= 54;

      pushBatch(key, natureTemplates[key], tx, -0.06, tz, scale, rotY, castShadow, tiltX, tiltZ);
      placedTrees.push({ x: tx, z: tz, scale, key });

      this._colliders.push(
        new THREE.Box3(
          new THREE.Vector3(tx - 0.55, 0, tz - 0.55),
          new THREE.Vector3(tx + 0.55, 4.8, tz + 0.55)
        )
      );

      // Undergrowth bush & grass cluster around tree roots
      const bKey = bushKeys[idx % bushKeys.length];
      const bAngle = rotY + 0.9;
      pushBatch(
        bKey,
        natureTemplates[bKey],
        tx + Math.cos(bAngle) * 1.18,
        0,
        tz + Math.sin(bAngle) * 1.18,
        0.76 * scale,
        bAngle,
        false
      );
      if (idx % 2 === 0) {
        const gKey = grassKeys[idx % grassKeys.length];
        pushBatch(
          gKey,
          natureTemplates[gKey],
          tx - Math.cos(bAngle) * 1.05,
          0,
          tz - Math.sin(bAngle) * 1.05,
          0.95 + seeded01(idx * 4.3) * 0.4,
          rotY * 1.5,
          false
        );
      }
    };

    // 1. Dense multi-tree woodland groves creating shaded canopy pockets + sunlit clearings
    const groveCenters = [
      { cx: -22, cz: 46, count: 16, spread: 14, deep: false },
      { cx: 22, cz: 46, count: 16, spread: 14, deep: false },
      { cx: -40, cz: 30, count: 20, spread: 15, deep: false },
      { cx: 40, cz: 30, count: 20, spread: 15, deep: false },
      { cx: -39, cz: 6, count: 20, spread: 15, deep: false },
      { cx: 39, cz: 6, count: 20, spread: 15, deep: false },
      { cx: -14, cz: -4, count: 15, spread: 10, deep: false },
      { cx: 14, cz: -4, count: 15, spread: 10, deep: false },
      { cx: -38, cz: -24, count: 22, spread: 16, deep: true },
      { cx: 38, cz: -24, count: 22, spread: 16, deep: true },
      { cx: -28, cz: -44, count: 22, spread: 15, deep: true },
      { cx: 28, cz: -44, count: 22, spread: 15, deep: true },
      { cx: -15, cz: -44, count: 14, spread: 10, deep: true },
      { cx: 15, cz: -44, count: 14, spread: 10, deep: true },
      { cx: -36, cz: -55, count: 14, spread: 12, deep: true },
      { cx: 36, cz: -55, count: 14, spread: 12, deep: true },
    ];

    let treeSeq = 1;
    for (const grove of groveCenters) {
      for (let j = 0; j < grove.count; j++) {
        const ang = seeded01(treeSeq * 2.13) * Math.PI * 2;
        const dist = 2.0 + Math.sqrt(seeded01(treeSeq * 5.71)) * grove.spread;
        const tx = grove.cx + Math.cos(ang) * dist;
        const tz = grove.cz + Math.sin(ang) * dist;
        tryAddTree(tx, tz, treeSeq, 0.9, 0.62, grove.deep);
        treeSeq += 1;
      }
    }

    // 2. General scattered woodland canopy filling gaps between groves (keeping paths clear)
    for (let i = 0; i < 160; i++) {
      const tx = (seeded01(i * 13.7 + 19.1) - 0.5) * 108;
      const tz = (seeded01(i * 17.3 + 41.9) - 0.5) * 116;
      tryAddTree(tx, tz, treeSeq + i, 0.84, 0.58, tz < -18);
    }

    // 3. Dense Outer Forest Horizon Curtain (r = 60..102m) + deep northern backdrop trees behind the gate
    for (let i = 0; i < 190; i++) {
      const angle = (i / 190) * Math.PI * 2 + (seeded01(i * 3.1) - 0.5) * 0.04;
      const r = 61 + seeded01(i * 8.9) * 38;
      const tx = Math.cos(angle) * r;
      const tz = Math.sin(angle) * r;
      const key =
        i % 7 === 0
          ? deadKeys[i % deadKeys.length]
          : i % 2 === 0
            ? mapleKeys[i % mapleKeys.length]
            : birchKeys[i % birchKeys.length];
      const s = 1.22 + seeded01(i * 4.7) * 0.58;
      pushBatch(key, natureTemplates[key], tx, -0.06, tz, s, angle, false);
    }

    // Close-range northern & southern horizon woods beyond playable boundaries (fills road sightline naturally)
    for (let i = 0; i < 48; i++) {
      const bx = (seeded01(i * 6.7 + 3) - 0.5) * 68;
      const bz = i % 2 === 0 ? -65 - seeded01(i * 4.1) * 36 : 64 + seeded01(i * 4.1) * 34;
      const key = i % 3 === 0 ? birchKeys[i % birchKeys.length] : mapleKeys[i % mapleKeys.length];
      const s = 1.15 + seeded01(i * 9.3) * 0.52;
      pushBatch(key, natureTemplates[key], bx, -0.06, bz, s, i * 1.1, false);
    }

    // Roadside grove clusters right outside the clearway (x = ±6.5..±13.5) for rich canopy framing along the path
    for (let z = -48; z <= 48; z += 7.5) {
      for (const side of [-1, 1]) {
        const idx = Math.round(z + 60) + (side > 0 ? 500 : 800);
        const rx = side * (6.8 + seeded01(idx * 3.3) * 5.2);
        const rz = z + (seeded01(idx * 5.7) - 0.5) * 3.5;
        tryAddTree(rx, rz, idx, 0.92, 0.56, z < -18);
      }
    }

    // 4. Roadside & Village Edge Grass Clumps, Ferns, Bushes & Subtle Meadow Flowers
    for (let z = -54; z <= 54; z += 2.5) {
      for (const side of [-1, 1]) {
        const idx = Math.round((z + 60) * 2) + (side > 0 ? 100 : 0);
        const gx = side * (4.7 + seeded01(idx * 2.7) * 1.1);
        const gKey = grassKeys[idx % grassKeys.length];
        pushBatch(gKey, natureTemplates[gKey], gx, 0, z + side * 0.4, 0.9 + seeded01(idx) * 0.35, z * 0.7, false);

        if (idx % 3 === 0) {
          const bKey = bushKeys[idx % bushKeys.length];
          pushBatch(bKey, natureTemplates[bKey], side * (5.8 + seeded01(idx * 4.1) * 1.0), 0, z, 0.78, idx * 0.9, false);
        }
        if (idx % 5 === 0) {
          const fKey = flowerKeys[idx % flowerKeys.length];
          pushBatch(fKey, natureTemplates[fKey], gx - side * 0.4, 0, z + 0.5, 0.88, idx * 1.3, false);
        }
      }
    }

    // Scatter natural forest-floor grass tufts & flowers in sunlit clearings & ruined edges
    for (let i = 0; i < 140; i++) {
      const fx = (seeded01(i * 21.1 + 3.3) - 0.5) * 96;
      const fz = (seeded01(i * 29.7 + 7.7) - 0.5) * 108;
      // Keep direct asphalt road center clean, populate edges, village grass & glades
      if (Math.abs(fx) < 4.2) continue;
      const isGrass = i % 4 !== 0;
      const k = isGrass ? grassKeys[i % grassKeys.length] : flowerKeys[i % flowerKeys.length];
      pushBatch(k, natureTemplates[k], fx, 0, fz, 0.85 + seeded01(i * 6.1) * 0.45, seeded01(i * 9.1) * Math.PI * 2, false);
    }

    // 5. Natural Granite Rock_1..5 Boulders flanking pathways, ruins & groves
    const rockKeys = Object.keys(DARK_FOREST_ROCK_FILES);
    const fixedCliffs = [
      { key: 'rock5', x: -8.8, z: 54.5, s: 1.5 },
      { key: 'rock4', x: 8.8, z: 54.5, s: 1.45 },
      { key: 'rock4', x: -9.5, z: -55.0, s: 1.65 },
      { key: 'rock5', x: 9.5, z: -55.0, s: 1.6 },
      { key: 'rock3', x: -24.5, z: -12.5, s: 1.35 },
      { key: 'rock2', x: 24.5, z: -12.5, s: 1.3 },
    ];
    for (const rc of fixedCliffs) {
      pushBatch(rc.key, rockAssets[rc.key], rc.x, -0.1, rc.z, 0.014 * rc.s, rc.x * 0.3, true);
      this._colliders.push(
        new THREE.Box3(
          new THREE.Vector3(rc.x - 1.4, 0, rc.z - 1.4),
          new THREE.Vector3(rc.x + 1.4, 3.0, rc.z + 1.4)
        )
      );
    }

    for (let i = 0; i < 48; i++) {
      const rx = (seeded01(i * 31.3 + 5.5) - 0.5) * 102;
      const rz = (seeded01(i * 37.9 + 11.1) - 0.5) * 114;
      if (isForestClearway(rx, rz)) continue;
      const rKey = rockKeys[i % rockKeys.length];
      pushBatch(rKey, rockAssets[rKey], rx, -0.06, rz, 0.011 + (i % 4) * 0.0022, i * 1.1, false);
      this._colliders.push(
        new THREE.Box3(
          new THREE.Vector3(rx - 0.9, 0, rz - 0.9),
          new THREE.Vector3(rx + 0.9, 2.0, rz + 0.9)
        )
      );
    }

    this._flushInstancedBatches(batches, placedTrees);
  }

  _flushInstancedBatches(batches, placedTrees = []) {
    const worldMat = new THREE.Matrix4();
    const childMat = new THREE.Matrix4();
    const finalMat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const euler = new THREE.Euler();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();

    for (const { tmpl, list } of batches.values()) {
      if (!tmpl || list.length === 0) continue;
      tmpl.updateMatrixWorld(true);

      tmpl.traverse((node) => {
        if (!node.isMesh) return;
        childMat.copy(node.matrixWorld);
        const inst = new THREE.InstancedMesh(node.geometry, node.material, list.length);
        inst.castShadow = list.some((p) => p.castShadow);
        inst.receiveShadow = true;
        inst.frustumCulled = true;

        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          pos.set(item.x, item.y, item.z);
          euler.set(item.tiltX || 0, item.rotY, item.tiltZ || 0);
          quat.setFromEuler(euler);
          scl.setScalar(item.scale);
          worldMat.compose(pos, quat, scl);
          finalMat.multiplyMatrices(worldMat, childMat);
          inst.setMatrixAt(i, finalMat);
        }

        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        this._root.add(inst);
        this._instancedMeshes.push(inst);
      });
    }

    // Batched earthy wood fallen branches & exposed tree roots (2 lightweight draw calls total)
    this._buildInstancedRootsAndBranches(placedTrees);
  }

  _buildInstancedRootsAndBranches(placedTrees) {
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x5c4a38,
      roughness: 0.94,
      metalness: 0.02,
    });
    const branchGeo = new THREE.CylinderGeometry(0.09, 0.17, 2.35, 6);
    const rootGeo = new THREE.CylinderGeometry(0.05, 0.22, 1.35, 5);
    this._extraDisposables.push(woodMat, branchGeo, rootGeo);

    // 1. Fallen branches scattered along groves, village margins, and ruin clearings
    const branchTransforms = [];
    for (let i = 0; i < Math.min(84, placedTrees.length); i++) {
      const t = placedTrees[i * 2] || placedTrees[i];
      if (!t) continue;
      const ang = seeded01(i * 4.9) * Math.PI * 2;
      const dist = 1.15 + seeded01(i * 7.3) * 1.65;
      const bx = t.x + Math.cos(ang) * dist;
      const bz = t.z + Math.sin(ang) * dist;
      if (Math.abs(bx) < 3.9) continue;
      branchTransforms.push({ bx, bz, rotY: ang + 0.6, s: 0.72 + seeded01(i * 2.1) * 0.55 });
    }

    if (branchTransforms.length > 0) {
      const bInst = new THREE.InstancedMesh(branchGeo, woodMat, branchTransforms.length);
      bInst.receiveShadow = true;
      bInst.frustumCulled = true;
      const dummy = new THREE.Object3D();
      for (let i = 0; i < branchTransforms.length; i++) {
        const b = branchTransforms[i];
        dummy.position.set(b.bx, 0.08, b.bz);
        dummy.rotation.set(Math.PI / 2 - 0.04, b.rotY, 0.05);
        dummy.scale.set(b.s, b.s, b.s);
        dummy.updateMatrix();
        bInst.setMatrixAt(i, dummy.matrix);
      }
      bInst.instanceMatrix.needsUpdate = true;
      bInst.computeBoundingSphere();
      this._root.add(bInst);
      this._instancedMeshes.push(bInst);
    }

    // 2. Exposed flared roots gripping the earth around larger canopy trees
    const rootCount = Math.min(180, placedTrees.length * 2);
    if (rootCount > 0) {
      const rInst = new THREE.InstancedMesh(rootGeo, woodMat, rootCount);
      rInst.receiveShadow = true;
      rInst.frustumCulled = true;
      const dummy = new THREE.Object3D();
      for (let i = 0; i < rootCount; i++) {
        const t = placedTrees[Math.floor(i / 2)];
        const sideAng = (i % 2 === 0 ? 0.6 : 2.9) + seeded01(i * 3.7) * 1.4;
        const rx = t.x + Math.cos(sideAng) * 0.42;
        const rz = t.z + Math.sin(sideAng) * 0.42;
        dummy.position.set(rx, 0.12, rz);
        dummy.rotation.set(0, -sideAng + Math.PI / 2, 1.15);
        dummy.scale.setScalar(0.85 * t.scale);
        dummy.updateMatrix();
        rInst.setMatrixAt(i, dummy.matrix);
      }
      rInst.instanceMatrix.needsUpdate = true;
      rInst.computeBoundingSphere();
      this._root.add(rInst);
      this._instancedMeshes.push(rInst);
    }
  }

  _buildWoodlandDetailsAndParticles() {
    // Weathered mossy stone waymarkers along the broken forest road (no neon flames or purple orbs!)
    const postGeo = new THREE.BoxGeometry(0.32, 1.15, 0.32);
    const capGeo = new THREE.BoxGeometry(0.42, 0.16, 0.42);
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x6f756b,
      roughness: 0.94,
      metalness: 0.04,
    });
    const markerPositions = [
      [-4.6, 46.0], [4.6, 46.0],
      [-4.6, 24.0], [4.6, 24.0],
      [-4.6, 10.5], [4.6, 10.5],
      [-4.6, -16.0], [4.6, -16.0],
      [-4.6, -34.0], [4.6, -34.0],
      [-4.6, -50.0], [4.6, -50.0],
    ];
    for (let i = 0; i < markerPositions.length; i++) {
      const [bx, bz] = markerPositions[i];
      const g = new THREE.Group();
      g.position.set(bx, 0, bz);
      g.rotation.set((i % 2 === 0 ? 1 : -1) * 0.04, i * 0.3, (i % 3 === 0 ? 1 : -1) * 0.05);
      const post = new THREE.Mesh(postGeo, stoneMat);
      post.position.y = 0.56;
      post.castShadow = true;
      post.receiveShadow = true;
      const cap = new THREE.Mesh(capGeo, stoneMat);
      cap.position.y = 1.16;
      g.add(post, cap);
      this._root.add(g);
    }
    this._extraDisposables.push(postGeo, capGeo, stoneMat);

    // Subtle sunlit golden afternoon forest pollen/dust motes
    const count = 150;
    const positions = new Float32Array(count * 3);
    this._particleSpeeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 96;
      positions[i * 3 + 1] = Math.random() * 8.0 + 0.35;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 116;
      this._particleSpeeds[i] = 0.12 + Math.random() * 0.22;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const tex = createAfternoonPollenTexture();
    const mat = new THREE.PointsMaterial({
      size: 0.16,
      map: tex,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    this._particles = new THREE.Points(geo, mat);
    this._root.add(this._particles);
    this._extraDisposables.push(geo, mat, tex);
  }

  _pushOutOfBox(pos, radius, box) {
    const minX = box.min.x - radius;
    const maxX = box.max.x + radius;
    const minZ = box.min.z - radius;
    const maxZ = box.max.z + radius;
    if (pos.x <= minX || pos.x >= maxX || pos.z <= minZ || pos.z >= maxZ) return;

    const penLeft = pos.x - minX;
    const penRight = maxX - pos.x;
    const penTop = pos.z - minZ;
    const penBottom = maxZ - pos.z;
    const minPen = Math.min(penLeft, penRight, penTop, penBottom);

    if (minPen === penLeft) pos.x = minX;
    else if (minPen === penRight) pos.x = maxX;
    else if (minPen === penTop) pos.z = minZ;
    else pos.z = maxZ;
  }
}
