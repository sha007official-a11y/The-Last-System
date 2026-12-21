import * as THREE from 'three';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { resolveAssetUrl } from '../assets/assetUrl.js';

// Shared parsed OBJ/MTL template cache keyed by `${normalizedBase}::${baseName}`.
// Raw template geometries live in cache so mission switches (e.g. M4 <-> M5 or replays)
// reuse parsed geometry buffers instead of re-fetching/re-parsing `.obj` + `.mtl` files.
const _rawObjPromiseCache = new Map();

function loadRawObjGroupCached(normalizedBase, baseName) {
  const cacheKey = `${normalizedBase}::${baseName}`;
  if (!_rawObjPromiseCache.has(cacheKey)) {
    const p = (async () => {
      const mtlLoader = new MTLLoader();
      mtlLoader.setPath(encodeURI(normalizedBase));
      const materials = await mtlLoader.loadAsync(`${encodeURI(baseName)}.mtl`);
      materials.preload();

      const objLoader = new OBJLoader();
      objLoader.setMaterials(materials);
      objLoader.setPath(encodeURI(normalizedBase));
      const rawGroup = await objLoader.loadAsync(`${encodeURI(baseName)}.obj`);
      rawGroup.traverse((node) => {
        if (node.isMesh && node.geometry && !node.geometry.attributes.normal) {
          node.geometry.computeVertexNormals();
        }
      });
      return rawGroup;
    })().catch((err) => {
      _rawObjPromiseCache.delete(cacheKey);
      throw err;
    });
    _rawObjPromiseCache.set(cacheKey, p);
  }
  return _rawObjPromiseCache.get(cacheKey);
}

/**
 * Load a dictionary of `.obj` + `.mtl` models from Ultimate Modular Sci-Fi and convert
 * their MTL materials into cohesive PBR `MeshStandardMaterial` instances.
 * Reuses cached raw parsed OBJ geometries across scenes without risking premature disposal.
 *
 * @param {string} basePath
 * @param {Record<string, string>} catalog
 * @param {(mat: THREE.Material, matName: string, key: string) => THREE.Material} [tuneMaterial]
 * @returns {Promise<{ templates: Record<string, THREE.Group>, disposables: Array<{ dispose?: () => void }> }>}
 */
export async function loadUltimateObjCatalog(basePath, catalog, tuneMaterial = null) {
  const resolvedBase = resolveAssetUrl(basePath);
  const normalizedBase = resolvedBase.endsWith('/') ? resolvedBase : `${resolvedBase}/`;
  const disposables = [];
  const sharedPbrBySignature = new Map();

  const convertMaterial = (srcMat, key) => {
    const matName = srcMat?.name || 'Main';
    const r = srcMat?.color ? Math.round(srcMat.color.r * 255) : 128;
    const g = srcMat?.color ? Math.round(srcMat.color.g * 255) : 128;
    const b = srcMat?.color ? Math.round(srcMat.color.b * 255) : 128;
    const sig = `${key}::${matName}::${r},${g},${b}`;
    if (sharedPbrBySignature.has(sig)) {
      return sharedPbrBySignature.get(sig);
    }

    let stdMat = new THREE.MeshStandardMaterial({
      name: matName,
      color: srcMat?.color ? srcMat.color.clone() : new THREE.Color(0x6e7688),
      roughness: 0.62,
      metalness: 0.42,
    });

    if (typeof tuneMaterial === 'function') {
      stdMat = tuneMaterial(stdMat, matName, key) || stdMat;
    }

    sharedPbrBySignature.set(sig, stdMat);
    disposables.push(stdMat);
    return stdMat;
  };

  const entries = await Promise.all(
    Object.entries(catalog).map(async ([key, baseName]) => {
      const rawGroup = await loadRawObjGroupCached(normalizedBase, baseName);
      // Clone mesh hierarchy and BufferGeometries so each caller owns its own disposable GPU buffers
      // while still reusing the single cached HTTP fetch + OBJ/MTL parse across scenes (e.g. M4 <-> M5).
      // Because rawGroup is never added to a scene, it never uploads duplicate GPU buffers.
      const group = rawGroup.clone(true);

      group.traverse((node) => {
        if (!node.isMesh) return;
        if (node.geometry) {
          node.geometry = node.geometry.clone();
          disposables.push(node.geometry);
        }
        if (Array.isArray(node.material)) {
          node.material = node.material.map((m) => convertMaterial(m, key));
        } else {
          node.material = convertMaterial(node.material, key);
        }
        node.castShadow = true;
        node.receiveShadow = true;
      });

      return [key, group];
    })
  );

  return {
    templates: Object.fromEntries(entries),
    disposables,
  };
}

/**
 * Tune materials across loaded glTF templates cleanly in-place without recreating textures.
 * Preserves UV textures while aligning albedo tint, roughness, metalness, and subtle emissive glow.
 *
 * @param {Record<string, THREE.Object3D>} templates
 * @param {{
 *   getTintHex?: (key: string, matName: string) => number | null,
 *   minRoughness?: number,
 *   maxMetalness?: number,
 *   minMetalness?: number,
 *   emissiveScale?: number,
 *   emissiveOverrideHex?: number | null,
 *   hideDoorDecals?: boolean,
 * }} [options]
 */
export function tuneSciFiTemplateMaterials(
  templates,
  {
    getTintHex = null,
    minRoughness = 0.48,
    maxMetalness = 0.72,
    minMetalness = 0.12,
    emissiveScale = 0.65,
    emissiveOverrideHex = null,
    hideDoorDecals = true,
  } = {}
) {
  const seenMats = new Set();

  for (const [key, root] of Object.entries(templates)) {
    if (!root) continue;
    root.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      if (hideDoorDecals && key.startsWith('door')) {
        const hasDecalMat = mats.some((m) => m && /decal|glass/i.test(m.name || ''));
        if (hasDecalMat) node.visible = false;
      }

      for (const mat of mats) {
        if (!mat || seenMats.has(mat)) continue;
        seenMats.add(mat);

        const matName = mat.name || '';
        const tintHex = typeof getTintHex === 'function' ? getTintHex(key, matName) : null;
        if (tintHex !== null && mat.color) {
          mat.color.setHex(tintHex);
        }

        mat.roughness = Math.max(minRoughness, mat.roughness ?? 0.6);
        mat.metalness = THREE.MathUtils.clamp(mat.metalness ?? 0.35, minMetalness, maxMetalness);

        if (mat.emissiveMap || (mat.emissive && mat.emissive.getHex() > 0)) {
          if (emissiveOverrideHex !== null && mat.emissive) {
            mat.emissive.setHex(emissiveOverrideHex);
          }
          mat.emissiveIntensity = Math.min(1.6, (mat.emissiveIntensity ?? 1.0) * emissiveScale);
        }
        mat.needsUpdate = true;
      }
    });
  }
}

/**
 * Instantiate an animated mechanical glTF asset (e.g. EyeDrone, QuadShell, Trilobite, Prop_Fan_Small, Prop_Chest)
 * safely using SkeletonUtils.clone + THREE.AnimationMixer so multiple mechanical units animate smoothly.
 *
 * @param {THREE.Object3D} template
 * @param {string[]} preferredClipNames
 * @param {{
 *   parent: THREE.Object3D,
 *   position: [number, number, number],
 *   rotationY?: number,
 *   scale?: number,
 *   speed?: number,
 *   phase?: number,
 *   castShadow?: boolean,
 * }} config
 * @returns {{ root: THREE.Object3D, mixer: THREE.AnimationMixer | null }}
 */
export function spawnAnimatedMechanicalUnit(
  template,
  preferredClipNames,
  {
    parent,
    position,
    rotationY = 0,
    scale = 1,
    speed = 1,
    phase = 0,
    castShadow = true,
  }
) {
  const instance = cloneSkinned(template);
  instance.position.set(position[0], position[1], position[2]);
  instance.rotation.y = rotationY;
  instance.scale.setScalar(scale);

  instance.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = castShadow;
    node.receiveShadow = true;
    node.frustumCulled = !node.isSkinnedMesh;
  });

  parent.add(instance);

  const clips = template.userData?.animations || [];
  let mixer = null;
  if (clips.length > 0) {
    mixer = new THREE.AnimationMixer(instance);
    let chosen = null;
    for (const want of preferredClipNames) {
      chosen = clips.find((c) => c.name.toLowerCase() === want.toLowerCase());
      if (chosen) break;
    }
    if (!chosen) chosen = clips[0];

    const action = mixer.clipAction(chosen);
    action.setEffectiveTimeScale(speed);
    action.play();
    if (phase > 0 && chosen.duration > 0) {
      mixer.update((phase % 1) * chosen.duration);
    }
  }

  return { root: instance, mixer };
}

/**
 * Lightweight instancing batcher + static Box3 collider generator for modular sci-fi geometry.
 * Keeps draw calls minimal on integrated graphics while preserving multi-material glTF/OBJ templates.
 */
export class InstancedPlacementBatcher {
  constructor(namePrefix = 'Inst') {
    this._namePrefix = namePrefix;
    this._placements = new Map();
    this._instancedMeshes = [];
  }

  queue(
    templates,
    key,
    x,
    y,
    z,
    rotY = 0,
    scale = 1,
    {
      castShadow = true,
      receiveShadow = true,
      withCollider = false,
      colliderPad = 0,
      rotX = 0,
      rotZ = 0,
    } = {}
  ) {
    if (!templates[key]) return;
    if (!this._placements.has(key)) {
      this._placements.set(key, []);
    }
    this._placements.get(key).push({
      x,
      y,
      z,
      rotX,
      rotY,
      rotZ,
      scale,
      castShadow,
      receiveShadow,
      withCollider,
      colliderPad,
    });
  }

  flush(templates, root, colliders) {
    const worldMat = new THREE.Matrix4();
    const childMat = new THREE.Matrix4();
    const combinedMat = new THREE.Matrix4();
    const euler = new THREE.Euler();
    const quat = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();

    for (const [key, list] of this._placements.entries()) {
      const template = templates[key];
      if (!template || list.length === 0) continue;

      template.updateMatrixWorld(true);
      const localBounds = new THREE.Box3().setFromObject(template);
      const invRoot = template.matrixWorld.clone().invert();

      const meshParts = [];
      template.traverse((child) => {
        if (!child.visible || !child.isMesh || !child.geometry) return;
        const localMat = invRoot.clone().multiply(child.matrixWorld);
        meshParts.push({
          geometry: child.geometry.clone(),
          material: child.material,
          localMat,
        });
      });

      const count = list.length;
      for (const part of meshParts) {
        const inst = new THREE.InstancedMesh(part.geometry, part.material, count);
        inst.name = `${this._namePrefix}_${key}`;
        inst.castShadow = list.some((i) => i.castShadow);
        inst.receiveShadow = list.some((i) => i.receiveShadow);

        for (let i = 0; i < count; i++) {
          const item = list[i];
          pos.set(item.x, item.y, item.z);
          euler.set(item.rotX, item.rotY, item.rotZ);
          quat.setFromEuler(euler);
          scl.setScalar(item.scale);
          worldMat.compose(pos, quat, scl);
          childMat.copy(part.localMat);
          combinedMat.multiplyMatrices(worldMat, childMat);
          inst.setMatrixAt(i, combinedMat);
        }

        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        root.add(inst);
        this._instancedMeshes.push(inst);
      }

      if (Array.isArray(colliders)) {
        for (const item of list) {
          if (!item.withCollider) continue;
          pos.set(item.x, item.y, item.z);
          euler.set(item.rotX, item.rotY, item.rotZ);
          quat.setFromEuler(euler);
          scl.setScalar(item.scale);
          worldMat.compose(pos, quat, scl);
          const box = localBounds.clone().applyMatrix4(worldMat);
          if (item.colliderPad !== 0) {
            box.expandByScalar(item.colliderPad);
          }
          if (!box.isEmpty() && box.max.y - box.min.y > 0.32) {
            colliders.push(box);
          }
        }
      }
    }
    this._placements.clear();
  }

  dispose() {
    for (const inst of this._instancedMeshes) {
      inst.geometry?.dispose?.();
      const mats = Array.isArray(inst.material) ? inst.material : [inst.material];
      for (const m of mats) m?.dispose?.();
    }
    this._instancedMeshes = [];
    this._placements.clear();
  }
}
