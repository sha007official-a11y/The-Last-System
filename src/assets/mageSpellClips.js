import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { UAL1_MONSTER_GLB_URL } from '../combat/MonsterAnimation.js';
import { PlayerAnimState } from '../player/PlayerAnimation.js';

let _ualSourcePromise = null;

function loadUalSource() {
  if (!_ualSourcePromise) {
    const loader = new GLTFLoader();
    _ualSourcePromise = loader.loadAsync(UAL1_MONSTER_GLB_URL);
  }
  return _ualSourcePromise;
}

function findFirstSkinnedMesh(root) {
  let found = null;
  root.traverse((n) => {
    if (!found && n.isSkinnedMesh) found = n;
  });
  return found;
}

/**
 * Retarget verified UAL1_Standard.glb hand-casting clips (`Spell_Simple_Shoot` and
 * `Spell_Simple_Enter`) onto Female_Ranger's matching 65-bone UE-Mannequin skeleton.
 * Preserves Female_Ranger proportions and limb hierarchy cleanly.
 * @param {THREE.Object3D} femaleModel
 * @returns {Promise<Record<string, THREE.AnimationClip>>}
 */
export async function loadFemaleMageSpellClips(femaleModel) {
  if (!femaleModel) return {};

  const ualGltf = await loadUalSource();
  const targetSkinned = findFirstSkinnedMesh(femaleModel);
  const sourceSkinned = findFirstSkinnedMesh(ualGltf.scene);
  if (!targetSkinned || !sourceSkinned) return {};

  targetSkinned.skeleton.pose();
  sourceSkinned.skeleton.pose();
  femaleModel.updateMatrixWorld(true);
  ualGltf.scene.updateMatrixWorld(true);

  const pelvisBone = targetSkinned.skeleton.bones.find((b) => /^pelvis$/i.test(b.name));
  const srcPelvisBone = sourceSkinned.skeleton.bones.find((b) => /^pelvis$/i.test(b.name));
  if (!pelvisBone || !srcPelvisBone) return {};

  const targetPelvisWorld = new THREE.Vector3();
  const srcPelvisWorld = new THREE.Vector3();
  pelvisBone.getWorldPosition(targetPelvisWorld);
  srcPelvisBone.getWorldPosition(srcPelvisWorld);
  const hipScale = srcPelvisWorld.y > 0.001 ? targetPelvisWorld.y / srcPelvisWorld.y : 1.0;

  const sourceByLower = new Map(
    sourceSkinned.skeleton.bones.map((b) => [b.name.toLowerCase(), b])
  );
  const nameMap = {};
  const localOffsets = {};
  const qTarget = new THREE.Quaternion();
  const qSource = new THREE.Quaternion();

  for (const tBone of targetSkinned.skeleton.bones) {
    const sBone = sourceByLower.get(tBone.name.toLowerCase());
    if (!sBone) continue;
    nameMap[tBone.name] = sBone.name;
    tBone.getWorldQuaternion(qTarget);
    sBone.getWorldQuaternion(qSource);
    const offsetQuat = qSource.clone().invert().multiply(qTarget);
    localOffsets[tBone.name] = new THREE.Matrix4().makeRotationFromQuaternion(offsetQuat);
  }

  const clipMapping = [
    { state: PlayerAnimState.SPELL_CAST, sourceName: 'Spell_Simple_Shoot', outName: 'Mage_Spell_Cast' },
    { state: PlayerAnimState.SPELL_CHANNEL, sourceName: 'Spell_Simple_Enter', outName: 'Mage_Spell_Channel' },
  ];

  const result = {};
  for (const { state, sourceName, outName } of clipMapping) {
    const rawClip = THREE.AnimationClip.findByName(ualGltf.animations, sourceName);
    if (!rawClip) continue;

    const retargeted = SkeletonUtils.retargetClip(targetSkinned, sourceSkinned, rawClip, {
      names: nameMap,
      hip: srcPelvisBone.name,
      scale: hipScale,
      hipInfluence: new THREE.Vector3(0, 1, 0),
      preserveBoneMatrix: true,
      preserveBonePositions: true,
      useFirstFramePosition: false,
      localOffsets,
    });

    const cleanTracks = [];
    for (const track of retargeted.tracks) {
      track.name = track.name.replace(/^\.bones\[([^\]]+)\]\./, '$1.');
      const dotIdx = track.name.lastIndexOf('.');
      const prop = dotIdx !== -1 ? track.name.slice(dotIdx + 1) : '';
      const boneName = dotIdx !== -1 ? track.name.slice(0, dotIdx) : track.name;
      if (prop === 'scale') continue;
      if (prop === 'position' && !/^pelvis$/i.test(boneName)) continue;
      cleanTracks.push(track);
    }

    retargeted.tracks = cleanTracks;
    retargeted.name = outName;
    result[state] = retargeted;
  }

  return result;
}
