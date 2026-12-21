import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { isInsideMagicGateRestrictedZone } from '../environment/MagicGateSecurity.js';
import { resolveAssetUrl } from '../assets/assetUrl.js';

const CROWD_BASE_PATH = resolveAssetUrl('/assets/characters/crowd/');

const CROWD_SHIRT_PALETTE = [0x334155, 0x475569, 0x1e3a5f, 0x5b21b6, 0x7c2d12, 0x0f766e, 0x3f3f46];
const CROWD_PANTS_PALETTE = [0x111827, 0x1e293b, 0x27272a, 0x2e1f18];
const CROWD_HAIR_PALETTE = [0x1c1917, 0x3b2314, 0x451a03, 0x57534e, 0x292524];

/**
 * Curated static spectators (Posed Background Characters by @Quaternius) placed on
 * urban sidewalks, building entrances, parks, and outside the Magic Gate police cordon.
 * None face uniformly the same direction and none spawn inside the Gate restricted area.
 */
const STATIC_CROWD_PLACEMENTS = Object.freeze([
  // Spectators watching from safely OUTSIDE the Gate lockdown cordon
  { pose: 'Male/Male_LookingUp', hair: 'Male/Male_Hairstyle_1', x: -13.2, z: -8.6, yaw: -1.1, isLookingUp: true, height: 1.78 },
  { pose: 'Female/Female_Standing_CoveringEyes', hair: 'Female/Female_Hairstyle_2', x: -12.8, z: -9.8, yaw: -1.25, height: 1.66 },
  { pose: 'Female/Female_LookingUp', hair: 'Female/Female_Hairstyle_1', x: -13.1, z: 8.6, yaw: -2.05, isLookingUp: true, height: 1.68 },
  { pose: 'Male/Male_Standing_Hips', hair: 'Male/Male_Hairstyle_3', x: -12.2, z: 9.7, yaw: -2.2, height: 1.76 },

  // Sidewalk pair near Building_Large_2 entrance looking down West Avenue
  { pose: 'Male/Male_Standing', hair: 'Male/Male_Hairstyle_2', x: -24.5, z: -9.2, yaw: 0.4, height: 1.77 },
  { pose: 'Female/Woman_Standing_Waving', hair: 'Female/Female_Hairstyle_4', x: -25.8, z: -9.8, yaw: -0.3, height: 1.67 },

  // NE Promenade Park & Commercial Plaza onlookers facing Crossroads
  { pose: 'Female/Female_Standing_Hips', hair: 'Female/Female_Hairstyle_3', x: 16.5, z: -10.0, yaw: -2.35, height: 1.69 },
  { pose: 'Male/Male_Standing_CoveringEyes', hair: 'Male/Male_Hairstyle_4', x: 17.8, z: -9.6, yaw: -2.6, height: 1.75 },
  { pose: 'Female/Female_Standing', hair: 'Female/Female_Hairstyle_1', x: 25.2, z: -26.5, yaw: 2.1, height: 1.66 },
  { pose: 'Male/Male_Standing', hair: 'Male/Male_Hairstyle_1', x: 26.3, z: -27.2, yaw: -1.1, height: 1.79 },

  // SW Corner & Sidewalk bystanders facing Crossroads / Park
  { pose: 'Male/Male_LookingUp', hair: 'Male/Male_Hairstyle_3', x: -15.5, z: 10.6, yaw: 1.9, isLookingUp: true, height: 1.76 },
  { pose: 'Female/Female_Standing', hair: 'Female/Female_Hairstyle_2', x: -26.5, z: 24.5, yaw: 0.5, height: 1.68 },
  { pose: 'Male/Male_Standing_Hips', hair: 'Male/Male_Hairstyle_2', x: -25.4, z: 25.2, yaw: -2.6, height: 1.8 },

  // East & South outer boulevard bystanders (demonstrating living city streets)
  { pose: 'Female/Female_LookingUp', hair: 'Female/Female_Hairstyle_4', x: 39.2, z: -11.5, yaw: -1.8, isLookingUp: true, height: 1.67 },
  { pose: 'Male/Male_Standing_Waving', hair: 'Male/Male_Hairstyle_4', x: 40.2, z: 12.0, yaw: -0.9, height: 1.78 },
  { pose: 'Female/Female_Standing_Hips', hair: 'Female/Female_Hairstyle_1', x: -11.2, z: -40.2, yaw: 0.35, height: 1.65 },
  { pose: 'Male/Male_Standing', hair: 'Male/Male_Hairstyle_1', x: 11.4, z: 40.4, yaw: 2.9, height: 1.77 },
  { pose: 'Female/Female_Standing_CoveringEyes', hair: 'Female/Female_Hairstyle_3', x: 56.5, z: 12.2, yaw: -1.45, height: 1.66 },
  { pose: 'Male/Male_LookingUp', hair: 'Male/Male_Hairstyle_2', x: 57.6, z: 13.0, yaw: -1.75, isLookingUp: true, height: 1.79 },
]);

/**
 * Loads static Quaternius Posed Background Characters (.obj + .mtl + hairstyles)
 * and arranges them along city sidewalks and parks without animation overhead.
 */
const _sharedCrowdTemplatePromiseCache = new Map();

export class StaticCrowdManager {
  /**
   * @param {object} options
   * @param {THREE.Scene} options.scene
   * @param {(box: THREE.Box3) => void} options.registerCollider
   */
  constructor({ scene, registerCollider }) {
    this.scene = scene;
    this.registerCollider = registerCollider;

    this.root = new THREE.Group();
    this.root.name = 'StaticCrowdGroup';
    this.scene.add(this.root);

    this._poseTemplates = new Map();
    this._hairTemplates = new Map();
    this._disposables = [];
  }

  async loadAndPlace() {
    const uniquePoses = [...new Set(STATIC_CROWD_PLACEMENTS.map((s) => s.pose))];
    const uniqueHairs = [...new Set(STATIC_CROWD_PLACEMENTS.map((s) => s.hair))];

    await Promise.all([
      ...uniquePoses.map((p) => this._loadObjTemplate(p, this._poseTemplates, true)),
      ...uniqueHairs.map((h) => this._loadObjTemplate(h, this._hairTemplates, false)),
    ]);

    STATIC_CROWD_PLACEMENTS.forEach((spec, idx) => {
      if (isInsideMagicGateRestrictedZone(spec.x, spec.z)) {
        return;
      }

      const poseData = this._poseTemplates.get(spec.pose);
      if (!poseData) return;

      const figure = new THREE.Group();
      figure.name = `StaticCrowd_${idx}`;

      const bodyClone = poseData.object.clone(true);
      this._applyColorVariety(bodyClone, idx);
      figure.add(bodyClone);

      const hairData = this._hairTemplates.get(spec.hair);
      if (hairData) {
        const hairClone = hairData.object.clone(true);
        this._applyHairColor(hairClone, idx);
        hairClone.position.copy(poseData.headAnchor);
        if (spec.isLookingUp) {
          hairClone.rotation.x = -0.36;
        }
        figure.add(hairClone);
      }

      const scale = spec.height / Math.max(0.5, poseData.rawHeight);
      figure.scale.setScalar(scale);
      figure.position.set(spec.x, 0.0, spec.z);
      figure.rotation.y = spec.yaw;

      this.root.add(figure);

      const box = new THREE.Box3(
        new THREE.Vector3(spec.x - 0.34, 0, spec.z - 0.34),
        new THREE.Vector3(spec.x + 0.34, 1.9, spec.z + 0.34)
      );
      this.registerCollider?.(box);
    });
  }

  async _loadObjTemplate(relPath, targetMap, computeHeadAnchor) {
    if (targetMap.has(relPath)) return targetMap.get(relPath);

    if (!_sharedCrowdTemplatePromiseCache.has(relPath)) {
      const promise = (async () => {
        const lastSlash = relPath.lastIndexOf('/');
        const subDir = lastSlash >= 0 ? relPath.slice(0, lastSlash + 1) : '';
        const fileName = lastSlash >= 0 ? relPath.slice(lastSlash + 1) : relPath;

        const mtlLoader = new MTLLoader();
        mtlLoader.setPath(`${CROWD_BASE_PATH}${subDir}`);
        const materials = await mtlLoader.loadAsync(`${fileName}.mtl`);
        materials.preload();

        const objLoader = new OBJLoader();
        objLoader.setMaterials(materials);
        objLoader.setPath(`${CROWD_BASE_PATH}${subDir}`);
        const obj = await objLoader.loadAsync(`${fileName}.obj`);

        obj.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(obj);
        const rawHeight = box.max.y - box.min.y;
        const groundShiftY = -box.min.y;

        const headAnchor = new THREE.Vector3(0, 3.45, 0);
        if (computeHeadAnchor) {
          let sumX = 0;
      let sumZ = 0;
      let maxCrownY = 3.2;
      let count = 0;
      const v = new THREE.Vector3();

      obj.traverse((node) => {
        if (!node.isMesh || !node.geometry?.attributes?.position) return;
        const posAttr = node.geometry.attributes.position;
        for (let i = 0; i < posAttr.count; i++) {
          v.fromBufferAttribute(posAttr, i);
          // Exclude outstretched waving arms horizontally so head center stays accurate
          if (v.y > 2.95 && v.y < 3.85 && Math.hypot(v.x, v.z) < 0.56) {
            sumX += v.x;
            sumZ += v.z;
            if (v.y > maxCrownY) maxCrownY = v.y;
            count += 1;
          }
        }
      });

      if (count > 0) {
        headAnchor.set(sumX / count, maxCrownY - 0.25 + groundShiftY, sumZ / count);
      }
      obj.position.y = groundShiftY;
    }

    obj.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (!m) continue;
        m.roughness = 0.82;
        m.metalness = 0.04;
      }
    });

        return { object: obj, rawHeight, headAnchor };
      })().catch((err) => {
        _sharedCrowdTemplatePromiseCache.delete(relPath);
        throw err;
      });
      _sharedCrowdTemplatePromiseCache.set(relPath, promise);
    }

    const entry = await _sharedCrowdTemplatePromiseCache.get(relPath);
    targetMap.set(relPath, entry);
    return entry;
  }

  _applyColorVariety(root, idx) {
    root.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      const next = mats.map((m) => {
        const cloned = m.clone();
        if (cloned.name === 'Shirt') {
          cloned.color.setHex(CROWD_SHIRT_PALETTE[idx % CROWD_SHIRT_PALETTE.length]);
        } else if (cloned.name === 'Pants') {
          cloned.color.setHex(CROWD_PANTS_PALETTE[idx % CROWD_PANTS_PALETTE.length]);
        }
        this._disposables.push(cloned);
        return cloned;
      });
      node.material = Array.isArray(node.material) ? next : next[0];
    });
  }

  _applyHairColor(root, idx) {
    root.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      const next = mats.map((m) => {
        const cloned = m.clone();
        cloned.color.setHex(CROWD_HAIR_PALETTE[idx % CROWD_HAIR_PALETTE.length]);
        this._disposables.push(cloned);
        return cloned;
      });
      node.material = Array.isArray(node.material) ? next : next[0];
    });
  }

  dispose() {
    // Shared parsed OBJ/MTL crowd templates remain cached for fast City returns & M1 replay
    for (const d of this._disposables) {
      d?.dispose?.();
    }
    this._disposables = [];
    this._poseTemplates.clear();
    this._hairTemplates.clear();
    this.scene.remove(this.root);
  }
}
