import * as THREE from 'three';
import { AssetLoader } from '../engine/AssetLoader.js';
import { isExpandedRoadSurface } from './CityExpansion.js';
import { resolveAssetUrl } from '../assets/assetUrl.js';

const NATURE_BASE_PATH = resolveAssetUrl('/assets/nature/');

const NATURE_MODELS = Object.freeze({
  birchA: 'BirchTree_1.gltf',
  birchB: 'BirchTree_3.gltf',
  mapleA: 'MapleTree_1.gltf',
  mapleB: 'MapleTree_3.gltf',
  deadTree: 'DeadTree_2.gltf',
  bush: 'Bush.gltf',
  bushLarge: 'Bush_Large.gltf',
  bushFlowers: 'Bush_Flowers.gltf',
  grassLarge: 'Grass_Large.gltf',
  grassSmall: 'Grass_Small.gltf',
  flowerClump: 'Flower_1_Clump.gltf',
});

/**
 * Curated city-district nature placements (boulevard verges, pocket parks, courtyards)
 * cleanly outside roadways, Hero spawn, Conduit, Wave spawns, and Magic Gate perimeter.
 */
const CITY_TREE_PLACEMENTS = [
  // NW Pocket Park (-30.5, -30.5)
  { type: 'mapleA', x: -35.2, z: -34.8, scale: 1.05, rotY: 0.4 },
  { type: 'birchA', x: -26.2, z: -35.5, scale: 0.96, rotY: 1.9 },
  { type: 'birchB', x: -35.8, z: -26.0, scale: 1.1, rotY: 2.7 },
  { type: 'deadTree', x: -24.5, z: -25.2, scale: 0.85, rotY: 0.9 },

  // NE Promenade Park (31.5, -29.5)
  { type: 'mapleB', x: 35.8, z: -34.5, scale: 1.08, rotY: 1.2 },
  { type: 'birchA', x: 27.2, z: -35.2, scale: 0.98, rotY: 3.1 },
  { type: 'mapleA', x: 36.2, z: -24.5, scale: 1.02, rotY: 2.2 },

  // SW Memorial Park (-30.0, 30.0)
  { type: 'birchB', x: -35.4, z: 34.8, scale: 1.12, rotY: 0.8 },
  { type: 'mapleA', x: -25.2, z: 35.2, scale: 1.0, rotY: 2.4 },
  { type: 'birchA', x: -35.0, z: 25.0, scale: 0.95, rotY: 1.5 },
  { type: 'deadTree', x: -24.0, z: 24.8, scale: 0.88, rotY: 3.6 },

  // SE Downtown Corner Garden edges (far behind Conduit (20,20), never blocking Hero)
  { type: 'mapleB', x: 35.5, z: 35.5, scale: 1.06, rotY: 0.5 },
  { type: 'birchA', x: 28.5, z: 36.2, scale: 0.94, rotY: 2.1 },
  { type: 'birchB', x: 36.4, z: 26.5, scale: 0.98, rotY: 1.1 },

  // Boulevard street-edge shade trees (positioned along +/-39.5m and +/-56.5m verges)
  { type: 'mapleA', x: 11.2, z: -39.5, scale: 0.92, rotY: 0.7 },
  { type: 'birchA', x: -11.2, z: -39.5, scale: 0.9, rotY: 2.5 },
  { type: 'birchB', x: 11.2, z: 39.5, scale: 0.92, rotY: 1.8 },
  { type: 'mapleB', x: -39.5, z: 12.2, scale: 0.9, rotY: 0.3 },
  { type: 'birchA', x: 39.5, z: -12.2, scale: 0.92, rotY: 2.9 },
  { type: 'mapleA', x: 56.5, z: -14.0, scale: 1.02, rotY: 1.4 },
  { type: 'birchB', x: 56.5, z: 14.5, scale: 1.04, rotY: 0.2 },
  { type: 'mapleB', x: -56.5, z: 14.0, scale: 1.0, rotY: 2.8 },
  { type: 'birchA', x: -56.5, z: -14.0, scale: 0.98, rotY: 1.9 },

  // Outer East & Outer South Pocket Parks
  { type: 'mapleA', x: 61.5, z: 17.5, scale: 1.12, rotY: 0.6 },
  { type: 'birchB', x: 70.5, z: 20.5, scale: 1.05, rotY: 2.3 },
  { type: 'mapleB', x: 62.5, z: 31.5, scale: 1.08, rotY: 1.7 },
  { type: 'birchA', x: 71.0, z: 32.0, scale: 0.96, rotY: 3.4 },
  { type: 'mapleA', x: -16.5, z: 61.5, scale: 1.1, rotY: 1.1 },
  { type: 'birchB', x: -31.5, z: 61.8, scale: 1.04, rotY: 2.6 },
  { type: 'mapleB', x: -24.5, z: 70.5, scale: 1.08, rotY: 0.4 },
  { type: 'deadTree', x: -31.8, z: 70.2, scale: 0.9, rotY: 1.9 },
];

/**
 * Instanced glTF nature integration (trees, bushes, grass clumps, flowers, and outskirts treeline).
 * Uses Three.js InstancedMesh to keep GPU draw calls minimal on Intel integrated graphics.
 */
export class CityNatureManager {
  /**
   * @param {object} options
   * @param {THREE.Scene} options.scene
   * @param {(box: THREE.Box3) => void} options.registerCollider
   */
  constructor({ scene, registerCollider }) {
    this.scene = scene;
    this.registerCollider = registerCollider;

    this._loader = new AssetLoader(NATURE_BASE_PATH);
    this.root = new THREE.Group();
    this.root.name = 'CityNatureGroup';
    this.scene.add(this.root);

    this._partsCache = new Map();
    this._instancedMeshes = [];
  }

  async loadAndPopulate() {
    const templates = await this._loader.loadCatalog(NATURE_MODELS, { isCityAsset: false });
    for (const [key, tmpl] of Object.entries(templates)) {
      this._partsCache.set(key, this._extractGroundedParts(tmpl));
    }

    const batches = new Map();
    const pushInstance = (key, x, y, z, scale, rotY, castShadow) => {
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push({ x, y, z, scale, rotY, castShadow });
    };

    // 1. Playable district & park trees (with compact trunk colliders)
    for (const t of CITY_TREE_PLACEMENTS) {
      pushInstance(t.type, t.x, -0.04, t.z, t.scale, t.rotY, true);
      const box = new THREE.Box3(
        new THREE.Vector3(t.x - 0.46, 0, t.z - 0.46),
        new THREE.Vector3(t.x + 0.46, 4.2, t.z + 0.46)
      );
      this.registerCollider?.(box);

      // Cluster organic undergrowth & grass around each city tree base
      pushInstance('bush', t.x + Math.cos(t.rotY) * 1.1, 0.0, t.z + Math.sin(t.rotY) * 1.1, 0.85, t.rotY + 1.1, false);
      pushInstance('grassLarge', t.x - Math.sin(t.rotY) * 0.9, 0.0, t.z + Math.cos(t.rotY) * 0.9, 1.0, t.rotY, false);
    }

    // 2. Decorative pocket park bushes, flower clumps & grass patches
    const parkHubs = [
      { cx: -30.5, cz: -30.5, count: 14 },
      { cx: 31.5, cz: -29.5, count: 14 },
      { cx: -30.0, cz: 30.0, count: 14 },
      { cx: 66.0, cz: 25.0, count: 18 },
      { cx: -25.0, cz: 66.0, count: 18 },
    ];
    for (const hub of parkHubs) {
      for (let i = 0; i < hub.count; i++) {
        const a = (i / hub.count) * Math.PI * 2 + (hub.cx * 0.13);
        const dist = 1.6 + ((i * 19) % 42) / 10;
        const px = hub.cx + Math.cos(a) * dist;
        const pz = hub.cz + Math.sin(a) * dist;
        if (isExpandedRoadSurface(px, pz)) continue;

        const mod = i % 4;
        const key =
          mod === 0
            ? 'bushFlowers'
            : mod === 1
              ? 'bushLarge'
              : mod === 2
                ? 'flowerClump'
                : 'grassSmall';
        const s = 0.78 + ((i * 23) % 35) / 100;
        pushInstance(key, px, 0.01, pz, s, a * 1.7, false);
      }
    }

    // 3. Dense surrounding outskirts treeline (r = 84m..126m) hiding all map boundaries
    const horizonTreeTypes = ['mapleA', 'mapleB', 'birchA', 'birchB', 'deadTree'];
    for (let i = 0; i < 140; i++) {
      const angle = (i / 140) * Math.PI * 2 + (i % 3) * 0.018;
      const radius = 84 + ((i * 29) % 40);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      // Leave road corridor channels cleanly open up to r = 90m so roads flow between trees
      if (
        radius < 94 &&
        (Math.abs(x) < 7.5 || Math.abs(z) < 7.5 || Math.abs(Math.abs(x) - 48) < 7.5 || Math.abs(Math.abs(z) - 48) < 7.5)
      ) {
        continue;
      }

      const type = horizonTreeTypes[i % horizonTreeTypes.length];
      const scale = 1.15 + ((i * 13) % 55) / 100;
      pushInstance(type, x, -0.18, z, scale, (i * 1.37) % (Math.PI * 2), false);
    }

    // Create actual InstancedMeshes
    const mat4 = new THREE.Matrix4();
    const rotMat = new THREE.Matrix4();
    const posVec = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scaleVec = new THREE.Vector3();
    const combinedMat = new THREE.Matrix4();

    for (const [key, list] of batches.entries()) {
      const parts = this._partsCache.get(key);
      if (!parts || list.length === 0) continue;

      for (const part of parts) {
        const inst = new THREE.InstancedMesh(part.geometry, part.material, list.length);
        // Disable shadow casting on foliage grass/outskirts to keep Intel iGPU frame rate fast
        inst.castShadow = list[0].castShadow && part.isTrunkOrCanopy;
        inst.receiveShadow = true;

        for (let idx = 0; idx < list.length; idx++) {
          const item = list[idx];
          posVec.set(item.x, item.y, item.z);
          quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, item.rotY);
          scaleVec.setScalar(item.scale);
          mat4.compose(posVec, quat, scaleVec);

          combinedMat.multiplyMatrices(mat4, part.localMatrix);
          inst.setMatrixAt(idx, combinedMat);
        }
        inst.instanceMatrix.needsUpdate = true;
        this.root.add(inst);
        this._instancedMeshes.push(inst);
      }
    }
  }

  _extractGroundedParts(template) {
    template.updateMatrixWorld(true);
    const rootBox = new THREE.Box3().setFromObject(template);
    const groundShiftY = -rootBox.min.y;

    const parts = [];
    const shiftMat = new THREE.Matrix4().makeTranslation(0, groundShiftY, 0);

    template.traverse((node) => {
      if (!node.isMesh || !node.geometry) return;

      const mat = node.material;
      if (mat) {
        if (mat.map && mat.transparent) {
          // Cutout alpha avoids transparent sorting artifacts on dense instanced leaves
          mat.alphaTest = 0.42;
          mat.transparent = false;
          mat.side = THREE.DoubleSide;
          mat.needsUpdate = true;
        }
      }

      const localMatrix = new THREE.Matrix4().multiplyMatrices(shiftMat, node.matrixWorld);
      parts.push({
        geometry: node.geometry,
        material: mat,
        localMatrix,
        isTrunkOrCanopy: (rootBox.max.y - rootBox.min.y) > 2.0,
      });
    });

    return parts;
  }

  dispose() {
    for (const inst of this._instancedMeshes) {
      inst.dispose();
    }
    this._instancedMeshes = [];
    this._partsCache.clear();
    this._loader.dispose();
    this.scene.remove(this.root);
  }
}
