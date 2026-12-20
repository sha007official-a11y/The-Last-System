import * as THREE from 'three';
import { SWORD_EVOLUTION_STAGES } from '../data/progressionCatalog.js';

export const HAND_GRIP_POS = new THREE.Vector3(-0.012, 0.088, 0.022);
export const HAND_GRIP_ROT = new THREE.Euler(1.36, 0.08, -0.18);
export const FALLBACK_ROOT_POS = new THREE.Vector3(0.38, 0.92, 0.18);

/**
 * Create a dark-fantasy Runeblade mesh centered at the hilt grip so attaching
 * to `hand_r` seats the handle naturally inside the character's fist,
 * complete with evolvable aura envelope and guard rune gem for Stages 1-5.
 * @returns {THREE.Group}
 */
export function createRunebladeMesh() {
  const bladeGroup = new THREE.Group();
  bladeGroup.name = 'RunebladeWeapon';

  const hiltMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.3,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0x60a5fa,
    emissive: 0x3b82f6,
    emissiveIntensity: 1.0,
    metalness: 0.6,
    roughness: 0.2,
  });
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0xc084fc,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.22, 8), hiltMat);
  handle.position.y = -0.02;
  bladeGroup.add(handle);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.032, 0.055), hiltMat);
  guard.position.y = 0.095;
  bladeGroup.add(guard);

  const runeCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), edgeMat);
  runeCore.position.set(0, 0.1, 0);
  bladeGroup.add(runeCore);

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.86, 0.018), edgeMat);
  blade.position.y = 0.54;
  bladeGroup.add(blade);

  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.16, 4), edgeMat);
  tip.position.y = 1.04;
  tip.rotation.y = Math.PI / 4;
  bladeGroup.add(tip);

  const auraBlade = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.94, 0.036), auraMat);
  auraBlade.position.y = 0.58;
  auraBlade.visible = false;
  bladeGroup.add(auraBlade);

  bladeGroup.userData.evolutionMaterials = {
    hiltMat,
    edgeMat,
    auraMat,
    auraBlade,
    runeCore,
  };

  return bladeGroup;
}

/**
 * Apply visual Runeblade evolution stage (1..5) onto the existing weapon mesh.
 * @param {object} character
 * @param {number} [stage=1]
 */
export function updateRunebladeEvolution(character, stage = 1) {
  if (!character) return;
  const clampedStage = Math.max(1, Math.min(SWORD_EVOLUTION_STAGES.length, Math.round(stage)));
  character._swordStage = clampedStage;

  const pivot = character._weaponPivot;
  if (!pivot) return;

  const bladeGroup = pivot.children[0];
  const ev = bladeGroup?.userData?.evolutionMaterials;
  const spec = SWORD_EVOLUTION_STAGES[clampedStage - 1] || SWORD_EVOLUTION_STAGES[0];
  if (!ev || !spec) return;

  ev.hiltMat.color.setHex(spec.hiltColor);
  ev.edgeMat.color.setHex(spec.edgeColor);
  ev.edgeMat.emissive.setHex(spec.emissiveColor);
  ev.edgeMat.emissiveIntensity = spec.emissiveIntensity;

  ev.auraMat.color.setHex(spec.emissiveColor);
  ev.auraMat.opacity = spec.auraOpacity;
  ev.auraBlade.visible = spec.auraOpacity > 0.01;
  ev.runeCore.scale.setScalar(1 + (clampedStage - 1) * 0.18);

  bladeGroup.scale.set(
    1 + (clampedStage - 1) * 0.035,
    spec.scale,
    1 + (clampedStage - 1) * 0.035
  );
}

/**
 * Ensure a character owns a Runeblade pivot parented cleanly to `hand_r` once loaded.
 * @param {object} character
 * @returns {THREE.Group | null}
 */
export function ensureCharacterRuneblade(character) {
  if (!character) return null;

  if (!character._weaponPivot) {
    const pivot = new THREE.Group();
    pivot.name = `RunebladePivot_${character.id || 'member'}`;
    pivot.add(createRunebladeMesh());
    pivot.position.copy(FALLBACK_ROOT_POS);
    pivot.rotation.set(0.55, 0, -0.18);
    character.root?.add(pivot);
    character._weaponPivot = pivot;
    character._weaponAttachedToHand = false;
  }

  if (!character._weaponAttachedToHand && typeof character.getBone === 'function') {
    const rightHand = character.getBone('hand_r');
    if (rightHand) {
      rightHand.add(character._weaponPivot);
      character._weaponPivot.position.copy(HAND_GRIP_POS);
      character._weaponPivot.rotation.copy(HAND_GRIP_ROT);
      character._weaponAttachedToHand = true;
    }
  }

  if (character._swordStage) {
    updateRunebladeEvolution(character, character._swordStage);
  }

  return character._weaponPivot;
}
