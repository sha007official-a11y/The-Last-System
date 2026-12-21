import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { resolveAssetUrl } from '../assets/assetUrl.js';

export const MonsterAnimState = Object.freeze({
  IDLE: 'IDLE',
  WALK: 'WALK',
  CHASE: 'CHASE',
  COMBAT_MOVE: 'COMBAT_MOVE',
  ATTACK: 'ATTACK',
  ATTACK_HEAVY: 'ATTACK_HEAVY',
  HIT: 'HIT',
  DEAD: 'DEAD',
  BOSS_ROAR: 'BOSS_ROAR',
  BOSS_HEAVY: 'BOSS_HEAVY',
  BOSS_SLAM: 'BOSS_SLAM',
  BOSS_CHARGE: 'BOSS_CHARGE',
  BOSS_CAST: 'BOSS_CAST',
});

export const UAL1_MONSTER_GLB_URL = encodeURI(
  resolveAssetUrl('/assets/monsters/ual-source/UAL1_Standard.glb')
);

const UAL1_SOURCE_CLIP_MAP = Object.freeze({
  [MonsterAnimState.IDLE]: { sourceClip: 'Idle_Loop', loop: true, stripHorizontal: true },
  [MonsterAnimState.CHASE]: { sourceClip: 'Jog_Fwd_Loop', loop: true, stripHorizontal: true },
  [MonsterAnimState.ATTACK]: { sourceClip: 'Punch_Jab', loop: false, stripHorizontal: true },
  [MonsterAnimState.HIT]: { sourceClip: 'Hit_Chest', loop: false, stripHorizontal: true },
  [MonsterAnimState.DEAD]: { sourceClip: 'Death01', loop: false, stripHorizontal: false },
});

export const BOSS_UAL1_CLIP_MAP = Object.freeze({
  [MonsterAnimState.BOSS_ROAR]: { sourceClip: 'Spell_Simple_Enter', loop: false, stripHorizontal: true },
  [MonsterAnimState.BOSS_HEAVY]: { sourceClip: 'Sword_Attack', loop: false, stripHorizontal: true },
  [MonsterAnimState.BOSS_SLAM]: { sourceClip: 'Punch_Cross', loop: false, stripHorizontal: true },
  [MonsterAnimState.BOSS_CHARGE]: { sourceClip: 'Sprint_Loop', loop: true, stripHorizontal: true },
  [MonsterAnimState.BOSS_CAST]: { sourceClip: 'Spell_Simple_Shoot', loop: false, stripHorizontal: true },
});

export const FOREST_BOSS_NATIVE_MAP = Object.freeze({
  [MonsterAnimState.IDLE]: { sourceClip: 'Idle_2', loop: true },
  [MonsterAnimState.WALK]: { sourceClip: 'Walking', loop: true },
  [MonsterAnimState.CHASE]: { sourceClip: 'Running', loop: true },
  [MonsterAnimState.ATTACK]: { sourceClip: 'Alert', loop: false },
  [MonsterAnimState.HIT]: { sourceClip: 'Alert', loop: false },
  [MonsterAnimState.DEAD]: { sourceClip: 'ShotandFall', loop: false, trimEnd: 2.65 },
  [MonsterAnimState.BOSS_ROAR]: { sourceClip: 'Scream', loop: false },
  [MonsterAnimState.BOSS_HEAVY]: { sourceClip: 'Alert', loop: false },
  [MonsterAnimState.BOSS_SLAM]: { sourceClip: 'Scream', loop: false },
  [MonsterAnimState.BOSS_CHARGE]: { sourceClip: 'Running', loop: true },
  [MonsterAnimState.BOSS_CAST]: { sourceClip: 'Alert', loop: false },
});

const AG_TO_KING_BONE_MAP = Object.freeze({
  Hips_00: 'pelvis',
  LeftUpLeg_01: 'thigh_l',
  LeftLeg_02: 'calf_l',
  LeftFoot_03: 'foot_l',
  RightUpLeg_05: 'thigh_r',
  RightLeg_06: 'calf_r',
  RightFoot_07: 'foot_r',
  Spine02_09: 'spine_01',
  Spine_011: 'chest',
  LeftArm_013: 'upperarm_l',
  LeftForeArm_014: 'lowerarm_l',
  LeftHand_015: 'hand_l',
  RightArm_017: 'upperarm_r',
  RightForeArm_018: 'lowerarm_r',
  RightHand_019: 'hand_r',
  neck_020: 'neck',
  Head_021: 'head',
});

const AG_TO_UAL_BONE_MAP = Object.freeze({
  Hips_00: 'pelvis',
  LeftUpLeg_01: 'thigh_l',
  LeftLeg_02: 'calf_l',
  LeftFoot_03: 'foot_l',
  LeftToeBase_04: 'ball_l',
  RightUpLeg_05: 'thigh_r',
  RightLeg_06: 'calf_r',
  RightFoot_07: 'foot_r',
  RightToeBase_08: 'ball_r',
  Spine02_09: 'spine_01',
  Spine01_010: 'spine_02',
  Spine_011: 'spine_03',
  LeftShoulder_012: 'clavicle_l',
  LeftArm_013: 'upperarm_l',
  LeftForeArm_014: 'lowerarm_l',
  LeftHand_015: 'hand_l',
  RightShoulder_016: 'clavicle_r',
  RightArm_017: 'upperarm_r',
  RightForeArm_018: 'lowerarm_r',
  RightHand_019: 'hand_r',
  neck_020: 'neck_01',
  Head_021: 'Head',
});

export const MISSION5_NATIVE_MAP = Object.freeze({
  [MonsterAnimState.IDLE]: { sourceClip: 'Idle', loop: true },
  [MonsterAnimState.WALK]: { sourceClip: 'Walk', loop: true },
  [MonsterAnimState.CHASE]: { sourceClip: 'Run', loop: true },
  [MonsterAnimState.COMBAT_MOVE]: { sourceClip: 'Combat_Move', loop: true },
  [MonsterAnimState.ATTACK]: { sourceClip: 'Attack_Basic', loop: false },
  [MonsterAnimState.ATTACK_HEAVY]: { sourceClip: 'Attack_Heavy', loop: false },
  [MonsterAnimState.HIT]: { sourceClip: 'Hit_Reaction', loop: false },
  [MonsterAnimState.DEAD]: { sourceClip: 'Death', loop: false },
  [MonsterAnimState.BOSS_ROAR]: { sourceClip: 'Special_Roar', fallbackClip: 'Attack_Heavy', loop: false },
  [MonsterAnimState.BOSS_HEAVY]: { sourceClip: 'Attack_Heavy', loop: false },
  [MonsterAnimState.BOSS_SLAM]: { sourceClip: 'Special_Slam', fallbackClip: 'Attack_Heavy', loop: false },
  [MonsterAnimState.BOSS_CHARGE]: { sourceClip: 'Run', loop: true },
  [MonsterAnimState.BOSS_CAST]: { sourceClip: 'Special_Cast', fallbackClip: 'Attack_Basic', loop: false },
});

/**
 * Heavy, weighty native clip mapping tailored for the Colossal Ashen King (~6.7m-7.2m tall).
 * Uses `Walk` as primary intimidating giant stride and reserves `Run` for Rush Charge.
 */
export const MISSION5_KING_NATIVE_MAP = Object.freeze({
  [MonsterAnimState.IDLE]: { sourceClip: 'Idle', loop: true },
  [MonsterAnimState.WALK]: { sourceClip: 'Walk', loop: true },
  [MonsterAnimState.CHASE]: { sourceClip: 'Walk', loop: true },
  [MonsterAnimState.COMBAT_MOVE]: { sourceClip: 'Combat_Move', loop: true },
  [MonsterAnimState.ATTACK]: { sourceClip: 'Attack_Basic', loop: false },
  [MonsterAnimState.ATTACK_HEAVY]: { sourceClip: 'Attack_Heavy', loop: false },
  [MonsterAnimState.HIT]: { sourceClip: 'Hit_Reaction', loop: false },
  [MonsterAnimState.DEAD]: { sourceClip: 'Death', loop: false },
  [MonsterAnimState.BOSS_ROAR]: { sourceClip: 'Special_Roar', fallbackClip: 'Attack_Heavy', loop: false },
  [MonsterAnimState.BOSS_HEAVY]: { sourceClip: 'Attack_Heavy', loop: false },
  [MonsterAnimState.BOSS_SLAM]: { sourceClip: 'Special_Slam', fallbackClip: 'Attack_Heavy', loop: false },
  [MonsterAnimState.BOSS_CHARGE]: { sourceClip: 'Run', loop: true },
  [MonsterAnimState.BOSS_CAST]: { sourceClip: 'Special_Cast', fallbackClip: 'Attack_Basic', loop: false },
});

function trimClipToDuration(clip, maxDuration) {
  if (!clip || !Number.isFinite(maxDuration) || maxDuration >= clip.duration) {
    return clip.clone();
  }
  const trimmedTracks = [];
  for (const track of clip.tracks) {
    const stride = track.getValueSize();
    const times = [];
    const values = [];
    for (let i = 0; i < track.times.length; i++) {
      const t = track.times[i];
      if (t <= maxDuration + 1e-4) {
        times.push(Math.min(t, maxDuration));
        for (let k = 0; k < stride; k++) {
          values.push(track.values[i * stride + k]);
        }
      }
    }
    if (times.length === 0) continue;
    const TrackCtor = track.constructor;
    trimmedTracks.push(new TrackCtor(track.name, times, values));
  }
  return new THREE.AnimationClip(clip.name, maxDuration, trimmedTracks);
}

/**
 * Bind native embedded skeletal animations from an animated boss GLB (e.g., arcane_guardian.glb)
 * directly to MonsterAnimState keys without retargeting or mutating the skeleton.
 * @param {THREE.AnimationClip[]} sourceClips
 * @param {Record<string, { sourceClip: string, fallbackClip?: string, loop: boolean, trimEnd?: number }>} [clipMap]
 * @returns {Record<string, THREE.AnimationClip>}
 */
export function buildNativeMonsterClips(sourceClips = [], clipMap = FOREST_BOSS_NATIVE_MAP) {
  const clips = {};
  for (const [stateKey, spec] of Object.entries(clipMap)) {
    let found = THREE.AnimationClip.findByName(sourceClips, spec.sourceClip);
    if (!found && spec.fallbackClip) {
      found = THREE.AnimationClip.findByName(sourceClips, spec.fallbackClip);
    }
    if (!found) continue;
    const cloned = spec.trimEnd ? trimClipToDuration(found, spec.trimEnd) : found.clone();
    cloned.name = `Native_${stateKey}`;
    cloned.userData = { ...(cloned.userData || {}), loop: Boolean(spec.loop) };
    clips[stateKey] = cloned;
  }
  return clips;
}

/**
 * Retarget a clip onto a target skeleton using world-space rest-pose orientation deltas.
 * Safe for Sketchfab-exported rigs (e.g. arcane_guardian.glb) whose baked boneInverses
 * are incompatible with SkeletonUtils.retarget()'s forced skeleton.pose() reset.
 */
function retargetClipWorldDelta({
  targetRoot,
  sourceRoot,
  sourceClip,
  boneMap,
  targetHipName,
  sourceHipName,
  sourceRestClip = null,
  clipName,
  stripHorizontal = true,
  stripVertical = false,
  fps = 30,
  loop = false,
}) {
  const targetWorking = SkeletonUtils.clone(targetRoot);
  const sourceWorking = SkeletonUtils.clone(sourceRoot);
  targetWorking.updateMatrixWorld(true);

  const targetRest = new Map();
  targetWorking.traverse((n) => {
    if (!n.isBone || !boneMap[n.name]) return;
    const qWorld = new THREE.Quaternion();
    const pWorld = new THREE.Vector3();
    n.getWorldQuaternion(qWorld);
    n.getWorldPosition(pWorld);
    targetRest.set(n.name, { bone: n, qWorld, pWorld });
  });

  let restMixer = null;
  if (sourceRestClip) {
    restMixer = new THREE.AnimationMixer(sourceWorking);
    restMixer.clipAction(sourceRestClip).play();
    restMixer.setTime(0);
  }
  sourceWorking.updateMatrixWorld(true);

  const mappedSourceNames = new Set(Object.values(boneMap));
  const sourceRest = new Map();
  sourceWorking.traverse((n) => {
    if (!n.isBone || !mappedSourceNames.has(n.name)) return;
    const qWorld = new THREE.Quaternion();
    const pWorld = new THREE.Vector3();
    n.getWorldQuaternion(qWorld);
    n.getWorldPosition(pWorld);
    sourceRest.set(n.name, {
      bone: n,
      qWorld,
      qWorldInv: qWorld.clone().invert(),
      pWorld,
    });
  });
  restMixer?.stopAllAction();

  const tHipRest = targetRest.get(targetHipName);
  const sHipRest = sourceRest.get(sourceHipName);
  if (!tHipRest || !sHipRest) {
    throw new Error(`Missing hip bones for retargeting (${targetHipName} / ${sourceHipName}).`);
  }
  const hipScale = sHipRest.pWorld.y > 0.01 ? tHipRest.pWorld.y / sHipRest.pWorld.y : 1.0;

  const orderedTargetNames = [];
  targetWorking.traverse((n) => {
    if (n.isBone && targetRest.has(n.name) && sourceRest.has(boneMap[n.name])) {
      orderedTargetNames.push(n.name);
    }
  });

  const dur = Math.max(sourceClip.duration, 0.05);
  const frameCount = Math.max(2, Math.round(dur * fps) + 1);
  const times = new Float32Array(frameCount);
  const rotValues = new Map(orderedTargetNames.map((n) => [n, new Float32Array(frameCount * 4)]));
  const hipPosValues = new Float32Array(frameCount * 3);

  const mixer = new THREE.AnimationMixer(sourceWorking);
  const action = mixer.clipAction(sourceClip);
  action.play();

  const qSrcWorld = new THREE.Quaternion();
  const qTargetWorld = new THREE.Quaternion();
  const qParentWorld = new THREE.Quaternion();
  const qLocal = new THREE.Quaternion();
  const pSrcHip = new THREE.Vector3();
  const pTargetHipWorld = new THREE.Vector3();
  const pLocal = new THREE.Vector3();
  const invParentMat = new THREE.Matrix4();

  for (let f = 0; f < frameCount; f++) {
    const t = f === frameCount - 1 ? dur : (f / (frameCount - 1)) * dur;
    times[f] = t;
    mixer.setTime(t);
    sourceWorking.updateMatrixWorld(true);

    for (const tName of orderedTargetNames) {
      const tEntry = targetRest.get(tName);
      const sEntry = sourceRest.get(boneMap[tName]);
      const tb = tEntry.bone;
      const sb = sEntry.bone;

      if (tName === targetHipName) {
        sb.getWorldPosition(pSrcHip);
        const dx = stripHorizontal ? 0 : (pSrcHip.x - sEntry.pWorld.x) * hipScale;
        const dy = stripVertical ? 0 : (pSrcHip.y - sEntry.pWorld.y) * hipScale;
        const dz = stripHorizontal ? 0 : (pSrcHip.z - sEntry.pWorld.z) * hipScale;
        pTargetHipWorld.set(tEntry.pWorld.x + dx, tEntry.pWorld.y + dy, tEntry.pWorld.z + dz);
        if (tb.parent) {
          tb.parent.updateMatrixWorld(true);
          invParentMat.copy(tb.parent.matrixWorld).invert();
          pLocal.copy(pTargetHipWorld).applyMatrix4(invParentMat);
        } else {
          pLocal.copy(pTargetHipWorld);
        }
        tb.position.copy(pLocal);
        pLocal.toArray(hipPosValues, f * 3);
      }

      sb.getWorldQuaternion(qSrcWorld);
      qTargetWorld.copy(qSrcWorld).multiply(sEntry.qWorldInv).multiply(tEntry.qWorld);
      if (tb.parent) {
        tb.parent.getWorldQuaternion(qParentWorld);
        qLocal.copy(qParentWorld).invert().multiply(qTargetWorld).normalize();
      } else {
        qLocal.copy(qTargetWorld).normalize();
      }
      tb.quaternion.copy(qLocal);
      tb.updateMatrixWorld(true);
      qLocal.toArray(rotValues.get(tName), f * 4);
    }
  }

  action.stop();

  const tracks = [new THREE.VectorKeyframeTrack(`${targetHipName}.position`, times, hipPosValues)];
  for (const tName of orderedTargetNames) {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${tName}.quaternion`, times, rotValues.get(tName)));
  }

  const out = new THREE.AnimationClip(clipName, dur, tracks);
  out.userData = { ...(out.userData || {}), loop: Boolean(loop) };
  return out;
}

/**
 * Build the complete 10-action animation set for Mission 03's Elder Grove Keeper (arcane_guardian.glb):
 * - Native locomotion/roar/death clips (Idle_2, Walking, Running, Scream, trimmed ShotandFall)
 * - World-delta retargeted combat clips from Ember_Demon_King.glb & UAL1_Standard.glb
 *   (Attack_Basic, Sword_Attack sweep, Special_Slam, Special_Cast, Hit_Reaction)
 */
export function buildElderGroveKeeperClips(agGltf, ualGltf, kingGltf) {
  const clips = buildNativeMonsterClips(agGltf?.animations || [], FOREST_BOSS_NATIVE_MAP);
  const agScene = agGltf?.scene;
  if (!agScene) return clips;

  const kingClips = kingGltf?.animations || [];
  const ualClips = ualGltf?.animations || [];

  const kingSpecs = [
    [MonsterAnimState.ATTACK, 'Attack_Basic', false],
    [MonsterAnimState.BOSS_SLAM, 'Special_Slam', false],
    [MonsterAnimState.BOSS_CAST, 'Special_Cast', false],
    [MonsterAnimState.HIT, 'Hit_Reaction', true],
  ];

  if (kingGltf?.scene) {
    for (const [stateKey, sourceClipName, stripVertical] of kingSpecs) {
      const sourceClip = THREE.AnimationClip.findByName(kingClips, sourceClipName);
      if (!sourceClip) continue;
      clips[stateKey] = retargetClipWorldDelta({
        targetRoot: agScene,
        sourceRoot: kingGltf.scene,
        sourceClip,
        boneMap: AG_TO_KING_BONE_MAP,
        targetHipName: 'Hips_00',
        sourceHipName: 'pelvis',
        clipName: `ElderGrove_${stateKey}`,
        stripHorizontal: true,
        stripVertical,
        loop: false,
      });
    }
  }

  const ualSweep = THREE.AnimationClip.findByName(ualClips, 'Sword_Attack');
  const ualIdleRest = THREE.AnimationClip.findByName(ualClips, 'Idle_Loop');
  if (ualGltf?.scene && ualSweep) {
    clips[MonsterAnimState.BOSS_HEAVY] = retargetClipWorldDelta({
      targetRoot: agScene,
      sourceRoot: ualGltf.scene,
      sourceClip: ualSweep,
      sourceRestClip: ualIdleRest || null,
      boneMap: AG_TO_UAL_BONE_MAP,
      targetHipName: 'Hips_00',
      sourceHipName: 'pelvis',
      clipName: `ElderGrove_${MonsterAnimState.BOSS_HEAVY}`,
      stripHorizontal: true,
      stripVertical: false,
      loop: false,
    });
  }

  return clips;
}

const _forestBossPbrCache = new WeakMap();

/**
 * Generate cached micro-surface normal and roughness maps from the Elder Grove Keeper's
 * 1024x1024 baseColorTexture so bark, moss, and armor reliefs catch Mission 3 sunset light
 * without altering the creature's base colors or adding artificial neon.
 * @param {THREE.Object3D} root
 */
export function enhanceForestBossMaterials(root) {
  if (!root) return;
  root.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (!mat || !mat.map || !mat.map.image) continue;
      let pair = _forestBossPbrCache.get(mat.map);
      if (!pair && typeof document !== 'undefined') {
        const img = mat.map.image;
        const w = img.width || img.naturalWidth || 0;
        const h = img.height || img.naturalHeight || 0;
        if (w > 0 && h > 0) {
          const srcCanvas = document.createElement('canvas');
          srcCanvas.width = w;
          srcCanvas.height = h;
          const srcCtx = srcCanvas.getContext('2d');
          if (srcCtx) {
            srcCtx.drawImage(img, 0, 0, w, h);
            const rgba = srcCtx.getImageData(0, 0, w, h).data;
            const lum = new Float32Array(w * h);
            for (let i = 0; i < w * h; i++) {
              const p = i * 4;
              lum[i] = (0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]) / 255;
            }

            const normCanvas = document.createElement('canvas');
            normCanvas.width = w;
            normCanvas.height = h;
            const normCtx = normCanvas.getContext('2d');

            const roughCanvas = document.createElement('canvas');
            roughCanvas.width = w;
            roughCanvas.height = h;
            const roughCtx = roughCanvas.getContext('2d');

            if (normCtx && roughCtx) {
              const normImg = normCtx.createImageData(w, h);
              const roughImg = roughCtx.createImageData(w, h);
              const nd = normImg.data;
              const rd = roughImg.data;
              const strength = 2.6;

              for (let y = 0; y < h; y++) {
                const ym = y > 0 ? y - 1 : 0;
                const yp = y < h - 1 ? y + 1 : h - 1;
                for (let x = 0; x < w; x++) {
                  const xm = x > 0 ? x - 1 : 0;
                  const xp = x < w - 1 ? x + 1 : w - 1;
                  const tl = lum[ym * w + xm];
                  const t = lum[ym * w + x];
                  const tr = lum[ym * w + xp];
                  const l = lum[y * w + xm];
                  const c = lum[y * w + x];
                  const r = lum[y * w + xp];
                  const bl = lum[yp * w + xm];
                  const b = lum[yp * w + x];
                  const br = lum[yp * w + xp];

                  const dX = tr + 2 * r + br - (tl + 2 * l + bl);
                  const dY = bl + 2 * b + br - (tl + 2 * t + tr);
                  let nx = -dX * strength;
                  let ny = -dY * strength;
                  let nz = 1.0;
                  const invLen = 1 / Math.hypot(nx, ny, nz);
                  nx *= invLen;
                  ny *= invLen;
                  nz *= invLen;

                  const o = (y * w + x) * 4;
                  nd[o] = Math.round((nx * 0.5 + 0.5) * 255);
                  nd[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
                  nd[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
                  nd[o + 3] = 255;

                  // Crevices stay matte/rough (~0.92), exposed ridges slightly firmer (~0.58)
                  const roughVal = Math.round((0.92 - c * 0.34) * 255);
                  rd[o] = roughVal;
                  rd[o + 1] = roughVal;
                  rd[o + 2] = roughVal;
                  rd[o + 3] = 255;
                }
              }

              normCtx.putImageData(normImg, 0, 0);
              roughCtx.putImageData(roughImg, 0, 0);

              const normalMap = new THREE.CanvasTexture(normCanvas);
              normalMap.wrapS = mat.map.wrapS;
              normalMap.wrapT = mat.map.wrapT;
              normalMap.flipY = mat.map.flipY;
              normalMap.colorSpace = THREE.NoColorSpace;
              normalMap.needsUpdate = true;

              const roughnessMap = new THREE.CanvasTexture(roughCanvas);
              roughnessMap.wrapS = mat.map.wrapS;
              roughnessMap.wrapT = mat.map.wrapT;
              roughnessMap.flipY = mat.map.flipY;
              roughnessMap.colorSpace = THREE.NoColorSpace;
              roughnessMap.needsUpdate = true;

              pair = { normalMap, roughnessMap };
              _forestBossPbrCache.set(mat.map, pair);
            }
          }
        }
      }

      if (pair) {
        if (!mat.normalMap) {
          mat.normalMap = pair.normalMap;
          mat.normalScale = new THREE.Vector2(0.85, 0.85);
        }
        if (!mat.roughnessMap) {
          mat.roughnessMap = pair.roughnessMap;
        }
        mat.roughness = 0.88;
        mat.metalness = 0.14;
        mat.needsUpdate = true;
      }
    }
  });
}
const _downscaledTexCache = new WeakMap();

function downscaleMonsterTexture(tex, maxSize = 1024, isColor = false) {
  if (!tex || !tex.image) return tex;
  if (_downscaledTexCache.has(tex)) {
    return _downscaledTexCache.get(tex);
  }
  const img = tex.image;
  const w = img.width || img.naturalWidth || 0;
  const h = img.height || img.naturalHeight || 0;
  if (!w || !h || (w <= maxSize && h <= maxSize) || typeof document === 'undefined') {
    _downscaledTexCache.set(tex, tex);
    return tex;
  }
  const scale = maxSize / Math.max(w, h);
  const nw = Math.max(64, Math.round(w * scale));
  const nh = Math.max(64, Math.round(h * scale));
  const canvas = document.createElement('canvas');
  canvas.width = nw;
  canvas.height = nh;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    _downscaledTexCache.set(tex, tex);
    return tex;
  }
  ctx.drawImage(img, 0, 0, nw, nh);
  const resized = new THREE.CanvasTexture(canvas);
  resized.flipY = tex.flipY;
  resized.wrapS = tex.wrapS;
  resized.wrapT = tex.wrapT;
  resized.colorSpace = isColor ? THREE.SRGBColorSpace : tex.colorSpace;
  resized.needsUpdate = true;
  tex.dispose?.();
  _downscaledTexCache.set(tex, resized);
  _downscaledTexCache.set(resized, resized);
  return resized;
}

/**
 * Strip engine-specific vertex color mask attributes and downscale oversized embedded PBR maps
 * so Bestiary/Guardian GLB monsters render crisply while staying lightweight on Intel iGPUs.
 * @param {THREE.Object3D} root
 * @param {{ maxTextureSize?: number }} [options]
 */
export function prepareMonsterMaterials(root, { maxTextureSize = 1024 } = {}) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    node.frustumCulled = false;

    if (node.geometry?.attributes?.color) {
      node.geometry.deleteAttribute('color');
    }

    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.vertexColors) {
        mat.vertexColors = false;
      }
      if (mat.map) {
        mat.map = downscaleMonsterTexture(mat.map, maxTextureSize, true);
      }
      if (mat.emissiveMap) {
        mat.emissiveMap = downscaleMonsterTexture(mat.emissiveMap, maxTextureSize, true);
      }
      if (mat.normalMap) {
        mat.normalMap = downscaleMonsterTexture(mat.normalMap, maxTextureSize, false);
      }
      if (mat.roughnessMap) {
        mat.roughnessMap = downscaleMonsterTexture(mat.roughnessMap, maxTextureSize, false);
      }
      if (mat.metalnessMap) {
        mat.metalnessMap = downscaleMonsterTexture(mat.metalnessMap, maxTextureSize, false);
      }
      mat.needsUpdate = true;
    }
  });
}

function findFirstSkinnedMesh(root) {
  let found = null;
  root.traverse((n) => {
    if (!found && n.isSkinnedMesh) found = n;
  });
  return found;
}

function buildSharedBoneMap(targetBones, sourceBones) {
  const sourceByLower = new Map(sourceBones.map((b) => [b.name.toLowerCase(), b]));
  const nameMap = {};
  const localOffsets = {};
  const qTarget = new THREE.Quaternion();
  const qSource = new THREE.Quaternion();

  for (const tBone of targetBones) {
    const sBone = sourceByLower.get(tBone.name.toLowerCase());
    if (!sBone) continue;
    nameMap[tBone.name] = sBone.name;

    tBone.getWorldQuaternion(qTarget);
    sBone.getWorldQuaternion(qSource);
    const offsetQuat = qSource.clone().invert().multiply(qTarget);
    localOffsets[tBone.name] = new THREE.Matrix4().makeRotationFromQuaternion(offsetQuat);
  }

  return { nameMap, localOffsets };
}

/**
 * Retarget the verified subset of UAL1_Standard.glb clips onto a UE-Mannequin-named
 * monster rig (Imp.glb / Puglin.glb, 55/55 bone name match), preserving monster
 * limb proportions and scaling pelvis translation cleanly to the monster's body height.
 *
 * @param {THREE.Object3D} targetModel
 * @param {THREE.Object3D} sourceScene
 * @param {THREE.AnimationClip[]} sourceClips
 * @returns {{ clips: Record<string, THREE.AnimationClip>, diagnostics: object }}
 */
export function retargetUalClipsToMonster(targetModel, sourceScene, sourceClips, extraClipMap = {}) {
  const combinedClipMap = { ...UAL1_SOURCE_CLIP_MAP, ...extraClipMap };
  const targetSkinned = findFirstSkinnedMesh(targetModel);
  const sourceSkinned = findFirstSkinnedMesh(sourceScene);
  if (!targetSkinned || !sourceSkinned) {
    throw new Error('Monster retargeting requires SkinnedMesh on both target and source.');
  }

  targetSkinned.skeleton.pose();
  sourceSkinned.skeleton.pose();
  targetModel.updateMatrixWorld(true);
  sourceScene.updateMatrixWorld(true);

  const pelvisBone = targetSkinned.skeleton.bones.find((b) => /^pelvis$/i.test(b.name));
  const srcPelvisBone = sourceSkinned.skeleton.bones.find((b) => /^pelvis$/i.test(b.name));
  if (!pelvisBone || !srcPelvisBone) {
    throw new Error('Pelvis bone missing from source or monster skeleton.');
  }

  const targetPelvisWorld = new THREE.Vector3();
  const srcPelvisWorld = new THREE.Vector3();
  pelvisBone.getWorldPosition(targetPelvisWorld);
  srcPelvisBone.getWorldPosition(srcPelvisWorld);
  const hipScale = srcPelvisWorld.y > 0.001 ? targetPelvisWorld.y / srcPelvisWorld.y : 1.0;

  const { nameMap, localOffsets } = buildSharedBoneMap(
    targetSkinned.skeleton.bones,
    sourceSkinned.skeleton.bones
  );

  const clips = {};
  const clipDiagnostics = {};

  for (const [stateKey, spec] of Object.entries(combinedClipMap)) {
    const rawClip = THREE.AnimationClip.findByName(sourceClips, spec.sourceClip);
    if (!rawClip) continue;

    const retargeted = SkeletonUtils.retargetClip(targetSkinned, sourceSkinned, rawClip, {
      names: nameMap,
      hip: srcPelvisBone.name,
      scale: hipScale,
      hipInfluence: new THREE.Vector3(
        spec.stripHorizontal ? 0 : 1,
        1,
        spec.stripHorizontal ? 0 : 1
      ),
      preserveBoneMatrix: true,
      preserveBonePositions: true,
      useFirstFramePosition: false,
      localOffsets,
    });

    // Keep only normalized bone tracks & strip non-pelvis position/scale so monster limb proportions hold
    const cleanTracks = [];
    for (const track of retargeted.tracks) {
      track.name = track.name.replace(/^\.bones\[([^\]]+)\]\./, '$1.');
      const dotIdx = track.name.lastIndexOf('.');
      const prop = dotIdx !== -1 ? track.name.slice(dotIdx + 1) : '';
      const boneName = dotIdx !== -1 ? track.name.slice(0, dotIdx) : track.name;
      if (prop === 'scale') continue;
      if (prop === 'position' && !/^pelvis$/i.test(boneName)) continue;

      if (spec.loop && track.values.length >= track.getValueSize() * 2) {
        const stride = track.getValueSize();
        const endOffset = track.values.length - stride;
        for (let k = 0; k < stride; k++) {
          track.values[endOffset + k] = track.values[k];
        }
      }
      cleanTracks.push(track);
    }

    retargeted.tracks = cleanTracks;
    retargeted.name = `Monster_${stateKey}`;
    clips[stateKey] = retargeted;
    clipDiagnostics[stateKey] = {
      source: spec.sourceClip,
      duration: Number(retargeted.duration.toFixed(3)),
      tracks: cleanTracks.length,
    };
  }

  return {
    clips,
    diagnostics: {
      mappedBones: Object.keys(nameMap).length,
      targetBones: targetSkinned.skeleton.bones.length,
      hipScale: Number(hipScale.toFixed(4)),
      targetPelvisY: Number(targetPelvisWorld.y.toFixed(4)),
      sourcePelvisY: Number(srcPelvisWorld.y.toFixed(4)),
      clips: clipDiagnostics,
    },
  };
}

/**
 * Per-enemy AnimationMixer state machine aligned with EnemyAIState (`IDLE`, `CHASE`, `ATTACK`, `HIT`, `DEAD`).
 */
export class MonsterAnimationController {
  /**
   * @param {THREE.Object3D} modelRoot
   * @param {Record<string, THREE.AnimationClip>} clips
   */
  constructor(modelRoot, clips = {}) {
    this.modelRoot = modelRoot;
    this.mixer = new THREE.AnimationMixer(modelRoot);
    this.actions = new Map();
    this.state = MonsterAnimState.IDLE;
    this._currentAction = null;
    this._hitTimer = 0;
    this._actionHoldTimer = 0;
    this._isDead = false;

    for (const [state, clip] of Object.entries(clips)) {
      if (!clip) continue;
      const action = this.mixer.clipAction(clip);
      const spec = UAL1_SOURCE_CLIP_MAP[state] || BOSS_UAL1_CLIP_MAP[state];
      const shouldLoopOnce =
        typeof clip.userData?.loop === 'boolean'
          ? !clip.userData.loop
          : Boolean(spec && !spec.loop);
      if (shouldLoopOnce) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      this.actions.set(state, action);
    }

    if (this.actions.has(MonsterAnimState.IDLE)) {
      this._currentAction = this.actions.get(MonsterAnimState.IDLE);
      this._currentAction.reset().play();
    }
  }

  playState(nextState, { fadeDuration = 0.16, timeScale = 1.0, forceRestart = false, holdDuration = 0 } = {}) {
    if (this._isDead && nextState !== MonsterAnimState.DEAD) return false;
    const action = this.actions.get(nextState);
    if (!action) return false;

    if (this._currentAction === action && !forceRestart) {
      action.setEffectiveTimeScale(timeScale);
      if (holdDuration > 0) {
        this._actionHoldTimer = Math.max(this._actionHoldTimer, holdDuration);
      }
      return true;
    }

    action.reset();
    action.enabled = true;
    action.setEffectiveTimeScale(timeScale);
    action.setEffectiveWeight(1);
    action.play();

    if (this._currentAction && this._currentAction !== action) {
      this._currentAction.crossFadeTo(action, fadeDuration, false);
    }

    this._currentAction = action;
    this.state = nextState;
    if (holdDuration > 0) {
      this._actionHoldTimer = holdDuration;
    } else if (nextState === MonsterAnimState.IDLE || nextState === MonsterAnimState.WALK || nextState === MonsterAnimState.CHASE) {
      this._actionHoldTimer = 0;
    }
    return true;
  }

  playHitReaction() {
    if (this._isDead) return;
    if (this.playState(MonsterAnimState.HIT, { fadeDuration: 0.08, timeScale: 1.15, forceRestart: true })) {
      const clip = this.actions.get(MonsterAnimState.HIT)?.getClip();
      this._hitTimer = clip ? Math.min(0.45, clip.duration / 1.15) : 0.35;
    }
  }

  playDeath() {
    this._isDead = true;
    this._hitTimer = 0;
    this._actionHoldTimer = 0;
    this.playState(MonsterAnimState.DEAD, { fadeDuration: 0.12, timeScale: 1.2, forceRestart: true });
  }

  resetToIdle() {
    this._isDead = false;
    this._hitTimer = 0;
    this._actionHoldTimer = 0;
    this.playState(MonsterAnimState.IDLE, { fadeDuration: 0.15, forceRestart: true });
  }

  getDeathDuration() {
    const clip = this.actions.get(MonsterAnimState.DEAD)?.getClip();
    return clip ? clip.duration / 1.2 : 2.1;
  }

  update(delta, aiState, options = {}) {
    if (this._isDead) {
      this.mixer.update(delta);
      return;
    }

    if (this._hitTimer > 0) {
      this._hitTimer = Math.max(0, this._hitTimer - delta);
      this.mixer.update(delta);
      return;
    }

    if (this._actionHoldTimer > 0) {
      this._actionHoldTimer = Math.max(0, this._actionHoldTimer - delta);
      this.mixer.update(delta);
      return;
    }

    if (aiState === 'ATTACK') {
      const hasHeavy = this.actions.has(MonsterAnimState.ATTACK_HEAVY);
      if (this._prevAiState !== 'ATTACK') {
        this._attackAlt = (this._attackAlt || 0) + 1;
      }
      const nextAtk =
        hasHeavy && this._attackAlt % 2 === 0
          ? MonsterAnimState.ATTACK_HEAVY
          : MonsterAnimState.ATTACK;
      this.playState(nextAtk, { fadeDuration: 0.1, timeScale: 1.2 });
    } else if (aiState === 'CHASE') {
      const dist = options?.distanceToTarget;
      const useWalk = Boolean(options?.useWalk && this.actions.has(MonsterAnimState.WALK));
      const useCombatMove =
        !useWalk &&
        typeof dist === 'number' &&
        dist <= 4.8 &&
        this.actions.has(MonsterAnimState.COMBAT_MOVE);
      const nextMove = useWalk
        ? MonsterAnimState.WALK
        : useCombatMove
          ? MonsterAnimState.COMBAT_MOVE
          : MonsterAnimState.CHASE;
      this.playState(nextMove, { fadeDuration: 0.16, timeScale: options?.timeScale ?? 1.05 });
    } else {
      this.playState(MonsterAnimState.IDLE, { fadeDuration: 0.2, timeScale: options?.idleTimeScale ?? 1.0 });
    }
    this._prevAiState = aiState;

    this.mixer.update(delta);
  }

  dispose() {
    this.mixer.stopAllAction();
  }
}
