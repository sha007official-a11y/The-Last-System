import * as THREE from 'three';
import { PlayerAnimState } from '../player/PlayerAnimation.js';

const _tmpHandPos = new THREE.Vector3();

export const CombatRole = Object.freeze({
  RUSHER: 'rusher',
  MAGE: 'mage',
});

/**
 * Configurable mana-free class combat definitions for Rusher (Male Ranger) and
 * Arcane/Lightning Mage (Female Ranger). All damage & radius scaling connects to ProgressionManager.
 */
export const COMBAT_CLASSES = Object.freeze({
  [CombatRole.RUSHER]: Object.freeze({
    role: CombatRole.RUSHER,
    label: 'RUSHER // BLADE VANGUARD',
    usesWeapon: true,
    lockOnRange: 9.0,
    comboSteps: Object.freeze([
      {
        step: 1,
        animState: PlayerAnimState.SWORD_SLASH,
        name: 'Sword Slash',
        damage: 20,
        timeScale: 1.28,
        fallbackDuration: 1.15,
        hitStartNorm: 0.26,
        hitEndNorm: 0.68,
        transitionWindowNorm: 0.66,
        range: 3.15,
        minDot: 0.22,
        strongHit: false,
        dmgCategory: 'combo',
      },
      {
        step: 2,
        animState: PlayerAnimState.GREAT_SWORD_SLASH,
        name: 'Great Sword Slash',
        damage: 28,
        timeScale: 1.22,
        fallbackDuration: 1.05,
        hitStartNorm: 0.28,
        hitEndNorm: 0.68,
        transitionWindowNorm: 0.68,
        range: 3.35,
        minDot: 0.18,
        strongHit: false,
        dmgCategory: 'combo',
      },
      {
        step: 3,
        animState: PlayerAnimState.SWORD_ATTACK,
        name: 'Finishing Strike',
        damage: 40,
        timeScale: 1.28,
        fallbackDuration: 1.32,
        hitStartNorm: 0.30,
        hitEndNorm: 0.72,
        transitionWindowNorm: 0.72,
        range: 3.65,
        minDot: 0.12,
        strongHit: true,
        dmgCategory: 'heavy',
      },
    ]),
    rushAttack: Object.freeze({
      name: 'Vanguard Rush',
      damage: 36,
      cooldown: 3.2,
      dashSpeed: 21.5,
      dashDuration: 0.24,
      minTriggerRange: 3.2,
      maxRange: 9.2,
      hitRange: 3.7,
      minDot: -0.1,
      animState: PlayerAnimState.GREAT_SWORD_SLASH,
      timeScale: 1.45,
      strongHit: true,
    }),
    heavyStrike: Object.freeze({
      name: 'Crescent Cleave',
      damage: 44,
      cooldown: 4.2,
      range: 3.85,
      minDot: -0.15,
      animState: PlayerAnimState.SWORD_ATTACK,
      timeScale: 1.15,
      hitStartNorm: 0.30,
      hitEndNorm: 0.75,
      strongHit: true,
    }),
  }),

  [CombatRole.MAGE]: Object.freeze({
    role: CombatRole.MAGE,
    label: 'MAGE // ARCANE LIGHTNING',
    usesWeapon: false,
    lockOnRange: 26.0,
    preferredMinRange: 6.8,
    preferredMaxRange: 14.5,
    castRange: 24.0,
    arcaneBolt: Object.freeze({
      name: 'Arcane Bolt',
      damage: 17,
      interval: 0.42,
      projectileSpeed: 32.0,
      maxRange: 26.0,
      hitRadius: 0.72,
      animState: PlayerAnimState.SPELL_CAST,
      timeScale: 1.25,
      strongHit: false,
    }),
    lightningSpear: Object.freeze({
      name: 'Lightning Spear',
      damage: 42,
      cooldown: 3.0,
      projectileSpeed: 44.0,
      maxRange: 30.0,
      hitRadius: 0.85,
      animState: PlayerAnimState.SPELL_CAST,
      timeScale: 1.08,
      strongHit: true,
    }),
    thunderBurst: Object.freeze({
      name: 'Thunder Burst',
      damage: 34,
      cooldown: 5.5,
      castRange: 18.0,
      aoeRadius: 6.2,
      animState: PlayerAnimState.SPELL_CHANNEL,
      timeScale: 1.15,
      strongHit: true,
    }),
    arcaneBarrier: Object.freeze({
      name: 'Arcane Barrier',
      cooldown: 10.5,
      duration: 5.0,
      damageReduction: 0.65,
      animState: PlayerAnimState.SPELL_CHANNEL,
      timeScale: 1.3,
    }),
  }),
});

/**
 * Initialize persistent per-character tactical cooldowns and shield timer on a party member.
 * No mana resource is used or required.
 * @param {object} member
 * @param {string} role
 */
export function attachCombatClassState(member, role = CombatRole.RUSHER) {
  const cfg = COMBAT_CLASSES[role] || COMBAT_CLASSES[CombatRole.RUSHER];
  member.combatRole = cfg.role;
  member.classConfig = cfg;
  member.combatState = {
    primaryCooldown: 0,
    skill1Cooldown: 0, // Vanguard Rush / Lightning Spear
    skill2Cooldown: 0, // Crescent Cleave / Thunder Burst
    skill3Cooldown: 0, // Arcane Barrier
    barrierTimer: 0,
    barrierDamageReduction: cfg.arcaneBarrier?.damageReduction ?? 0,
  };
}

/**
 * Tick per-frame ability cooldowns and Arcane Barrier timer cleanly.
 * @param {object} member
 * @param {number} delta
 */
export function tickMemberCombatState(member, delta) {
  const st = member?.combatState;
  if (!st) return;

  if (st.primaryCooldown > 0) st.primaryCooldown = Math.max(0, st.primaryCooldown - delta);
  if (st.skill1Cooldown > 0) st.skill1Cooldown = Math.max(0, st.skill1Cooldown - delta);
  if (st.skill2Cooldown > 0) st.skill2Cooldown = Math.max(0, st.skill2Cooldown - delta);
  if (st.skill3Cooldown > 0) st.skill3Cooldown = Math.max(0, st.skill3Cooldown - delta);
  if (st.barrierTimer > 0) st.barrierTimer = Math.max(0, st.barrierTimer - delta);
}

/**
 * Compute world-space spell cast origin from character hands (`hand_r` / `hand_l`).
 * @param {object} member
 * @param {THREE.Vector3} [outVec]
 * @returns {THREE.Vector3}
 */
export function getCharacterCastOrigin(member, outVec) {
  const result = outVec || new THREE.Vector3();
  const handR = typeof member?.getBone === 'function' ? member.getBone('hand_r') : null;
  const handL = typeof member?.getBone === 'function' ? member.getBone('hand_l') : null;

  if (handR && handL) {
    handR.updateMatrixWorld(true);
    handL.updateMatrixWorld(true);
    const pR = handR.getWorldPosition(result);
    const pL = handL.getWorldPosition(_tmpHandPos);
    pR.lerp(pL, 0.35);
    return pR;
  }
  if (handR) {
    handR.updateMatrixWorld(true);
    return handR.getWorldPosition(result);
  }

  const pos = member.root.position;
  const yaw = member.root.rotation.y;
  return result.set(
    pos.x + Math.sin(yaw) * 0.45,
    pos.y + 1.32,
    pos.z + Math.cos(yaw) * 0.45
  );
}
