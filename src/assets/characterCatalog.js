/**
 * Protagonist glTF model path and skeleton compatibility metadata.
 *
 * Skeleton & animation audit (Phase 3 & Phase 4):
 * - Male_Ranger.gltf: 65-joint UE-Mannequin-style Armature (`root`, `pelvis`, `spine_01..03`,
 *   `upperarm_l/r`, `thigh_l/r`, etc.), 0 embedded animation clips.
 * - Legacy/Modular Parts/Female_Peasant_Body.gltf: 1 clip named `Jog_Fwd_Loop` (1.167s),
 *   verified to have 0.0 keyframe delta across all 195 channels (static baked T-pose).
 * - Uploaded animated GLBs (stylized_sci-fi_officer_with_gun_animated.glb [146 joints, 5 clips]
 *   & stylized_sci-_fi_soldier_animated.glb [102 joints, 1 clip]): Reallusion CC_Base_* skeletons
 *   in cm scale with Twist/ShareBone/_scaleCompensation nodes — structurally incompatible;
 *   not retargeted blindly.
 * - cyborg.glb: Static mesh (0 skins, 0 animations).
 */
import { resolveAssetUrl } from './assetUrl.js';

export const PROTAGONIST_ASSET = Object.freeze({
  id: 'male_ranger',
  path: resolveAssetUrl('/assets/characters/fantasy/Modular Character Outfits - Fantasy[Standard]/Exports/glTF (Godot-Unreal)/Outfits/Male_Ranger.gltf'),
  rawHeightMeters: 1.825,
  targetHeightMeters: 1.82,
  forwardAxis: '+Z',
  skeletonProfile: 'UE_MANNEQUIN_65',
  combatRole: 'rusher',
});

/**
 * Verified retargeted animation-only GLB clips for Male_Ranger (Phase 8).
 * Non-looping clips (JUMP, LAND) include optional subclip frame ranges (at 30 fps)
 * so takeoff and ground-contact align cleanly with ThirdPersonController physics.
 */
export const PROTAGONIST_ANIMATIONS = Object.freeze({
  IDLE: {
    url: resolveAssetUrl('/assets/characters/test/Male_Ranger_Idle_Anim.glb'),
    clipName: 'Idle_InPlace',
  },
  WALK: {
    url: resolveAssetUrl('/assets/characters/test/Male_Ranger_Walk_Anim.glb'),
    clipName: 'Walk_InPlace',
  },
  RUN: {
    url: resolveAssetUrl('/assets/characters/test/Male_Ranger_Run_Anim.glb'),
    clipName: 'Run_InPlace',
  },
  SPRINT: {
    url: resolveAssetUrl('/assets/characters/test/Male_Ranger_Sprint_Anim.glb'),
    clipName: 'Sprint_InPlace',
  },
  JUMP: {
    url: resolveAssetUrl('/assets/characters/test/Male_Ranger_Jump_Anim.glb'),
    clipName: 'Jump_SkeletalOnly',
    subclip: { name: 'Jump_Takeoff', startFrame: 15.5, endFrame: 39.5, fps: 30 },
  },
  FALL: {
    url: resolveAssetUrl('/assets/characters/test/Male_Ranger_Fall_Anim.glb'),
    clipName: 'Fall_InPlace',
  },
  LAND: {
    url: resolveAssetUrl('/assets/characters/test/Male_Ranger_Landing_Anim.glb'),
    clipName: 'Landing',
    subclip: { name: 'Landing_Ground', startFrame: 11.5, endFrame: 52.5, fps: 30 },
  },
  SWORD_SLASH: {
    url: resolveAssetUrl('/assets/characters/test/Male_Ranger_Sword_Slash_Anim.glb'),
    clipName: 'Sword_Slash',
  },
  GREAT_SWORD_SLASH: {
    url: resolveAssetUrl('/assets/characters/test/Male_Ranger_Great_Sword_Slash_Anim.glb'),
    clipName: 'Great_Sword_Slash',
  },
  SWORD_ATTACK: {
    url: resolveAssetUrl('/assets/characters/test/Male_Ranger_Sword_Attack_Anim.glb'),
    clipName: 'Sword_Attack',
  },
  HIT_REACTION: {
    url: resolveAssetUrl('/assets/characters/test/Male_Ranger_Hit_Anim.glb'),
    clipName: 'Hit_Reaction',
  },
  DYING: {
    url: resolveAssetUrl('/assets/characters/test/Male_Ranger_Dying_Anim.glb'),
    clipName: 'Dying',
  },
});

/**
 * Three supporting gang companion slots (excluding the Hero).
 * Audit of existing project assets:
 * - Slot 1: Female_Ranger.gltf (22,712 tris, 1.76 m, 65-bone UE-Mannequin rig, 100% clip match).
 * - Slots 2 & 3: Intentionally unassigned (null). Male_Peasant.gltf / Female_Peasant.gltf are
 *   unarmed civilian villager models rather than combat allies; sci-fi/cyborg GLBs use incompatible
 *   skeletons or static meshes and are excluded.
 */
export const MAX_COMPANION_SLOTS = 3;

export const COMPANION_SLOTS = Object.freeze([
  Object.freeze({
    slotIndex: 0,
    slotLabel: 'Companion Slot 1',
    id: 'female_ranger',
    name: 'Female Ranger',
    path: resolveAssetUrl('/assets/characters/fantasy/Modular Character Outfits - Fantasy[Standard]/Exports/glTF (Godot-Unreal)/Outfits/Female_Ranger.gltf'),
    rawHeightMeters: 1.76,
    targetHeightMeters: 1.74,
    groundOffsetY: 0.007,
    skeletonProfile: 'UE_MANNEQUIN_65',
    combatRole: 'mage',
    darkHooded: true,
    formationOffset: Object.freeze({ lateral: -1.45, back: 1.85 }),
  }),
  null,
  null,
]);
