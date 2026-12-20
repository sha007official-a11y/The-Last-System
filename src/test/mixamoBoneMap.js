/**
 * Explicit humanoid bone mapping from Male_Ranger.gltf (65-bone UE-Mannequin Armature)
 * to Mixamo Walking.fbx (65-bone mixamorig skeleton).
 *
 * `root` (UE container bone rotated -90 deg X) and `*_leaf_*` tip bones are intentionally
 * unmapped so the root transform remains intact and leaf tips inherit parent motion.
 */
export const MALE_RANGER_TO_MIXAMO_BONE_MAP = Object.freeze({
  // Spine & Head (6)
  pelvis: 'mixamorigHips',
  spine_01: 'mixamorigSpine',
  spine_02: 'mixamorigSpine1',
  spine_03: 'mixamorigSpine2',
  neck_01: 'mixamorigNeck',
  Head: 'mixamorigHead',

  // Left Arm & Hand (19)
  clavicle_l: 'mixamorigLeftShoulder',
  upperarm_l: 'mixamorigLeftArm',
  lowerarm_l: 'mixamorigLeftForeArm',
  hand_l: 'mixamorigLeftHand',
  thumb_01_l: 'mixamorigLeftHandThumb1',
  thumb_02_l: 'mixamorigLeftHandThumb2',
  thumb_03_l: 'mixamorigLeftHandThumb3',
  index_01_l: 'mixamorigLeftHandIndex1',
  index_02_l: 'mixamorigLeftHandIndex2',
  index_03_l: 'mixamorigLeftHandIndex3',
  middle_01_l: 'mixamorigLeftHandMiddle1',
  middle_02_l: 'mixamorigLeftHandMiddle2',
  middle_03_l: 'mixamorigLeftHandMiddle3',
  ring_01_l: 'mixamorigLeftHandRing1',
  ring_02_l: 'mixamorigLeftHandRing2',
  ring_03_l: 'mixamorigLeftHandRing3',
  pinky_01_l: 'mixamorigLeftHandPinky1',
  pinky_02_l: 'mixamorigLeftHandPinky2',
  pinky_03_l: 'mixamorigLeftHandPinky3',

  // Right Arm & Hand (19)
  clavicle_r: 'mixamorigRightShoulder',
  upperarm_r: 'mixamorigRightArm',
  lowerarm_r: 'mixamorigRightForeArm',
  hand_r: 'mixamorigRightHand',
  thumb_01_r: 'mixamorigRightHandThumb1',
  thumb_02_r: 'mixamorigRightHandThumb2',
  thumb_03_r: 'mixamorigRightHandThumb3',
  index_01_r: 'mixamorigRightHandIndex1',
  index_02_r: 'mixamorigRightHandIndex2',
  index_03_r: 'mixamorigRightHandIndex3',
  middle_01_r: 'mixamorigRightHandMiddle1',
  middle_02_r: 'mixamorigRightHandMiddle2',
  middle_03_r: 'mixamorigRightHandMiddle3',
  ring_01_r: 'mixamorigRightHandRing1',
  ring_02_r: 'mixamorigRightHandRing2',
  ring_03_r: 'mixamorigRightHandRing3',
  pinky_01_r: 'mixamorigRightHandPinky1',
  pinky_02_r: 'mixamorigRightHandPinky2',
  pinky_03_r: 'mixamorigRightHandPinky3',

  // Left Leg (4)
  thigh_l: 'mixamorigLeftUpLeg',
  calf_l: 'mixamorigLeftLeg',
  foot_l: 'mixamorigLeftFoot',
  ball_l: 'mixamorigLeftToeBase',

  // Right Leg (4)
  thigh_r: 'mixamorigRightUpLeg',
  calf_r: 'mixamorigRightLeg',
  foot_r: 'mixamorigRightFoot',
  ball_r: 'mixamorigRightToeBase',
});
