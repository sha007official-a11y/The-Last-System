import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MALE_RANGER_TO_MIXAMO_BONE_MAP } from './mixamoBoneMap.js';

export const RANGER_GLTF_URL = encodeURI(
  '/assets/characters/fantasy/Modular Character Outfits - Fantasy[Standard]/Exports/glTF (Godot-Unreal)/Outfits/Male_Ranger.gltf'
);

/**
 * Clean Godot/Unreal COLOR_0 mask attribute and preserve original PBR textures on Male_Ranger.
 * @param {THREE.Object3D} root
 */
export function prepareRangerMaterials(root) {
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
        mat.needsUpdate = true;
      }
    }
  });
}

function buildLocalOffsets(targetSkinnedMesh, sourceBones) {
  const localOffsets = {};
  const targetBonesByName = new Map(
    targetSkinnedMesh.skeleton.bones.map((b) => [b.name, b])
  );
  const sourceBonesByName = new Map(sourceBones.map((b) => [b.name, b]));

  const qTarget = new THREE.Quaternion();
  const qSource = new THREE.Quaternion();

  for (const [targetName, sourceName] of Object.entries(MALE_RANGER_TO_MIXAMO_BONE_MAP)) {
    const tBone = targetBonesByName.get(targetName);
    const sBone = sourceBonesByName.get(sourceName);
    if (!tBone || !sBone) continue;

    tBone.getWorldQuaternion(qTarget);
    sBone.getWorldQuaternion(qSource);

    const offsetQuat = qSource.clone().invert().multiply(qTarget);
    localOffsets[targetName] = new THREE.Matrix4().makeRotationFromQuaternion(offsetQuat);
  }

  return localOffsets;
}

/**
 * Retarget a Mixamo FBX animation clip onto Male_Ranger's 65-bone skeleton.
 * @param {THREE.Object3D} rangerRoot
 * @param {THREE.Group} fbxGroup
 * @param {{ clipName?: string, stripForwardZ?: boolean, stripLateralX?: boolean, centerHorizontally?: boolean, clampUpwardVerticalRoot?: boolean, skipGroundCalibration?: boolean, enforceLoopEndpoints?: boolean }} [options]
 */
export function retargetMixamoClipToRanger(
  rangerRoot,
  fbxGroup,
  {
    clipName = 'Retargeted_Clip',
    stripForwardZ = true,
    stripLateralX = false,
    centerHorizontally = false,
    clampUpwardVerticalRoot = false,
    skipGroundCalibration = false,
    enforceLoopEndpoints = true,
  } = {}
) {
  let targetSkinnedMesh = null;
  rangerRoot.traverse((node) => {
    if (!targetSkinnedMesh && node.isSkinnedMesh) {
      targetSkinnedMesh = node;
    }
  });

  if (!targetSkinnedMesh) {
    throw new Error('Male_Ranger.gltf has no SkinnedMesh.');
  }

  const fbxBones = [];
  fbxGroup.traverse((node) => {
    if (node.isBone) fbxBones.push(node);
  });
  fbxGroup.skeleton = new THREE.Skeleton(fbxBones);

  targetSkinnedMesh.skeleton.pose();
  rangerRoot.updateMatrixWorld(true);
  fbxGroup.updateMatrixWorld(true);

  const pelvisBone = targetSkinnedMesh.skeleton.bones.find((b) => b.name === 'pelvis');
  const hipsBone = fbxBones.find((b) => b.name === 'mixamorigHips');
  const pelvisWorldPos = new THREE.Vector3();
  const hipsWorldPos = new THREE.Vector3();
  pelvisBone.getWorldPosition(pelvisWorldPos);
  hipsBone.getWorldPosition(hipsWorldPos);

  const hipScale = pelvisWorldPos.y / hipsWorldPos.y;
  const localOffsets = buildLocalOffsets(targetSkinnedMesh, fbxBones);

  const rawClip = fbxGroup.animations[0];
  if (!rawClip) {
    throw new Error('FBX asset contains no animation clips.');
  }

  const retargeted = SkeletonUtils.retargetClip(targetSkinnedMesh, fbxGroup, rawClip, {
    names: MALE_RANGER_TO_MIXAMO_BONE_MAP,
    hip: 'mixamorigHips',
    scale: hipScale,
    hipInfluence: new THREE.Vector3(stripLateralX ? 0 : 1, 1, stripForwardZ ? 0 : 1),
    preserveBoneMatrix: true,
    preserveBonePositions: true,
    useFirstFramePosition: false,
    localOffsets,
  });

  for (const track of retargeted.tracks) {
    track.name = track.name.replace(/^\.bones\[([^\]]+)\]\./, '$1.');
  }
  retargeted.name = clipName;

  // Center horizontal pelvis position around origin if requested (keeps idle micro-sway in place)
  const pelvisPosTrack = retargeted.tracks.find((t) => t.name === 'pelvis.position');
  if (pelvisPosTrack && centerHorizontally && pelvisPosTrack.values.length >= 3) {
    const startX = pelvisPosTrack.values[0];
    const startY = pelvisPosTrack.values[1];
    for (let i = 0; i < pelvisPosTrack.values.length; i += 3) {
      pelvisPosTrack.values[i] -= startX;
      pelvisPosTrack.values[i + 1] -= startY;
    }
  }

  // Optionally separate/clamp upward vertical jump lift above standing hip height
  // (keeps crouch compression for takeoff/landing while physics drives airborne height)
  let separatedVerticalLiftMax = 0;
  if (pelvisPosTrack && clampUpwardVerticalRoot && pelvisPosTrack.values.length >= 3) {
    const standingPelvisZ = pelvisPosTrack.values[2];
    for (let i = 0; i < pelvisPosTrack.values.length; i += 3) {
      const lift = pelvisPosTrack.values[i + 2] - standingPelvisZ;
      if (lift > 0) {
        separatedVerticalLiftMax = Math.max(separatedVerticalLiftMax, lift);
        pelvisPosTrack.values[i + 2] = standingPelvisZ;
      }
    }
  }

  // Enforce exact seamless loop endpoints (t=0 matches t=duration) for looping clips
  if (enforceLoopEndpoints) {
    for (const track of retargeted.tracks) {
      const stride = track.getValueSize();
      const lastOffset = track.values.length - stride;
      for (let k = 0; k < stride; k++) {
        track.values[lastOffset + k] = track.values[k];
      }
    }
  }

  // Calibrate foot ground contact across the cycle
  targetSkinnedMesh.skeleton.pose();
  const tempMixer = new THREE.AnimationMixer(rangerRoot);
  const tempAction = tempMixer.clipAction(retargeted);
  tempAction.setLoop(THREE.LoopOnce);
  tempAction.clampWhenFinished = true;
  tempAction.play();

  let minFootY = Infinity;
  let maxFootY = -Infinity;
  const footL = targetSkinnedMesh.skeleton.bones.find((b) => b.name === 'foot_l');
  const footR = targetSkinnedMesh.skeleton.bones.find((b) => b.name === 'foot_r');
  const ballL = targetSkinnedMesh.skeleton.bones.find((b) => b.name === 'ball_l');
  const ballR = targetSkinnedMesh.skeleton.bones.find((b) => b.name === 'ball_r');
  const samplePos = new THREE.Vector3();

  targetSkinnedMesh.skeleton.pose();
  rangerRoot.updateMatrixWorld(true);
  const restBallY = new THREE.Vector3();
  ballL.getWorldPosition(restBallY);
  const soleOffset = restBallY.y;

  const sampleCount = 32;
  for (let i = 0; i < sampleCount; i++) {
    tempMixer.setTime((i / sampleCount) * retargeted.duration);
    rangerRoot.updateMatrixWorld(true);
    for (const joint of [footL, footR, ballL, ballR]) {
      if (!joint) continue;
      joint.getWorldPosition(samplePos);
      minFootY = Math.min(minFootY, samplePos.y);
      maxFootY = Math.max(maxFootY, samplePos.y);
    }
  }
  tempMixer.stopAllAction();

  const groundAdjustY =
    clampUpwardVerticalRoot || skipGroundCalibration
      ? 0
      : -(minFootY - soleOffset + 0.01);
  if (pelvisPosTrack && Math.abs(groundAdjustY) > 0.002) {
    for (let i = 0; i < pelvisPosTrack.values.length; i += 3) {
      pelvisPosTrack.values[i + 2] += groundAdjustY;
    }
  }

  targetSkinnedMesh.skeleton.pose();
  rangerRoot.updateMatrixWorld(true);

  return {
    clip: retargeted,
    diagnostics: {
      mappedBones: Object.keys(localOffsets).length,
      hipScale: Number(hipScale.toFixed(6)),
      duration: Number(retargeted.duration.toFixed(4)),
      trackCount: retargeted.tracks.length,
      minFootJointYBeforeCalib: Number(minFootY.toFixed(4)),
      groundAdjustY: Number(groundAdjustY.toFixed(4)),
      separatedVerticalLiftMax: Number(separatedVerticalLiftMax.toFixed(4)),
    },
  };
}

/**
 * Export a lightweight animation-only GLB containing only the bone hierarchy and clip(s)
 * (no duplicated meshes, materials, or textures).
 * @param {THREE.Object3D} rangerRoot
 * @param {THREE.AnimationClip | THREE.AnimationClip[]} clipOrClips
 * @returns {Promise<ArrayBuffer>}
 */
export async function exportAnimationOnlyGlb(rangerRoot, clipOrClips) {
  const rootBone = rangerRoot.getObjectByName('root');
  if (!rootBone) {
    throw new Error('Could not find "root" bone in Male_Ranger hierarchy.');
  }

  const animOnlyScene = new THREE.Scene();
  animOnlyScene.name = 'Male_Ranger_AnimRig';
  animOnlyScene.add(rootBone.clone(true));

  const animations = Array.isArray(clipOrClips) ? clipOrClips : [clipOrClips];
  const exporter = new GLTFExporter();
  return exporter.parseAsync(animOnlyScene, {
    binary: true,
    animations,
  });
}
