import * as THREE from 'three';
import { PlayerAnimState } from '../player/PlayerAnimation.js';
import { ensureCharacterRuneblade } from '../combat/Runeblade.js';
import {
  COMBAT_CLASSES,
  CombatRole,
  getCharacterCastOrigin,
  tickMemberCombatState,
} from '../data/combatClassCatalog.js';

/**
 * Attach shared per-character party vitals, damage, retreat threshold, and regeneration helpers.
 * @param {object} member
 * @param {{ id: string, name: string, slotIndex: number, maxHealth?: number, formationOffset?: { lateral: number, back: number } }} config
 */
export function attachPartyMemberVitals(
  member,
  { id, name, slotIndex, maxHealth = 100, formationOffset = { lateral: -1.45, back: 1.85 } }
) {
  member.id = id;
  member.name = name;
  member.slotIndex = slotIndex;
  member.maxHealth = maxHealth;
  member._healthFloat = maxHealth;
  member.isRetreating = false;
  member.formationOffset = formationOffset;

  Object.defineProperty(member, 'health', {
    configurable: true,
    enumerable: true,
    get() {
      if (this._healthFloat <= 0) return 0;
      return Math.max(1, Math.min(this.maxHealth, Math.round(this._healthFloat)));
    },
    set(val) {
      this._healthFloat = THREE.MathUtils.clamp(Number(val) || 0, 0, this.maxHealth);
    },
  });

  member.getHealthRatio = function getHealthRatio() {
    return this.maxHealth > 0 ? this._healthFloat / this.maxHealth : 0;
  };

  member.isAlive = function isAlive() {
    return this._healthFloat > 0;
  };

  member.isHealthyToLead = function isHealthyToLead() {
    return this.isAlive() && !this.isRetreating && this.getHealthRatio() > 0.2;
  };

  member.applyDamage = function applyDamage(amount) {
    if (!this.isAlive()) {
      return { applied: 0, defeated: false, enteredRetreat: false };
    }
    const incoming = Math.max(0, Math.round(amount));
    let effectiveAmount = incoming;
    const eqDef = Math.max(0, this.equipmentDefense || 0);
    if (incoming > 0 && eqDef > 0) {
      effectiveAmount = Math.max(1, Math.round(incoming * (100 / (100 + eqDef))));
    }
    if (effectiveAmount > 0 && this.combatState?.barrierTimer > 0) {
      const reduction = THREE.MathUtils.clamp(this.combatState.barrierDamageReduction || 0.65, 0, 0.9);
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * (1 - reduction)));
    }
    const deducted = Math.min(this._healthFloat, effectiveAmount);
    this._healthFloat = Math.max(0, this._healthFloat - deducted);
    if (this._healthFloat < 0.01) {
      this._healthFloat = 0;
    }
    const applied = deducted > 0 ? Math.max(1, Math.round(deducted)) : 0;
    const defeated = this._healthFloat <= 0;
    let enteredRetreat = false;

    if (defeated) {
      this._healthFloat = 0;
      this.isRetreating = false;
      if (this.combatState) this.combatState.barrierTimer = 0;
      this.animation?.playDeath?.();
    } else {
      if (this.getHealthRatio() <= 0.2 && !this.isRetreating) {
        this.isRetreating = true;
        enteredRetreat = true;
      }
      if (applied > 0 && !(this.combatState?.barrierTimer > 0)) {
        this.animation?.playHitReaction?.();
      }
    }

    return { applied, defeated, enteredRetreat };
  };

  member.regenerateHealth = function regenerateHealth(delta, ratePerSec = 0.02) {
    if (!this.isAlive() || this._healthFloat >= this.maxHealth) return 0;
    const prev = this._healthFloat;
    this._healthFloat = Math.min(this.maxHealth, this._healthFloat + this.maxHealth * ratePerSec * delta);
    if (this.isRetreating && this.getHealthRatio() >= 0.35) {
      this.isRetreating = false;
    }
    return this._healthFloat - prev;
  };

  member.healHealth = function healHealth(amount) {
    if (!this.isAlive() || this._healthFloat >= this.maxHealth) return 0;
    const prev = this._healthFloat;
    this._healthFloat = Math.min(this.maxHealth, this._healthFloat + Math.max(0, amount));
    if (this.isRetreating && this.getHealthRatio() >= 0.35) {
      this.isRetreating = false;
    }
    return Math.round(this._healthFloat - prev);
  };

  member.revive = function revive() {
    this._healthFloat = this.maxHealth;
    this.isRetreating = false;
    if (this.combatState) {
      this.combatState.primaryCooldown = 0;
      this.combatState.skill1Cooldown = 0;
      this.combatState.skill2Cooldown = 0;
      this.combatState.skill3Cooldown = 0;
      this.combatState.barrierTimer = 0;
    }
    this.animation?.revive?.();
  };
}

function appliedRounded(v) {
  return Math.max(0, Math.round(v));
}

export const CompanionAIState = Object.freeze({
  FOLLOW: 'FOLLOW',
  COMBAT: 'COMBAT',
  RETREAT: 'RETREAT',
  DEAD: 'DEAD',
});

export const COMPANION_COMBAT_SEQUENCE = Object.freeze([
  {
    step: 1,
    animState: PlayerAnimState.SWORD_SLASH,
    damage: 14,
    timeScale: 1.2,
    hitStartNorm: 0.28,
    hitEndNorm: 0.68,
    range: 3.05,
    minDot: 0.25,
    strongHit: false,
  },
  {
    step: 2,
    animState: PlayerAnimState.GREAT_SWORD_SLASH,
    damage: 18,
    timeScale: 1.15,
    hitStartNorm: 0.30,
    hitEndNorm: 0.68,
    range: 3.25,
    minDot: 0.2,
    strongHit: false,
  },
  {
    step: 3,
    animState: PlayerAnimState.SWORD_ATTACK,
    damage: 24,
    timeScale: 1.2,
    hitStartNorm: 0.32,
    hitEndNorm: 0.72,
    range: 3.4,
    minDot: 0.15,
    strongHit: true,
  },
]);

function lerpAngle(current, target, alpha) {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * alpha;
}

/**
 * Determine whether an entity is a valid hostile combat target (excludes friendly NPCs/civilians/allies).
 * @param {object} target
 */
export function isValidHostileTarget(target) {
  if (!target || !target.isAlive) return false;
  if (typeof target.health === 'number' && target.health <= 0) return false;
  if (target.isFriendly === true || target.isCivilian === true || target.isAlly === true) {
    return false;
  }
  if (
    target.faction === 'friendly' ||
    target.faction === 'player' ||
    target.faction === 'ally' ||
    target.faction === 'civilian'
  ) {
    return false;
  }
  if (target.isHostile === false) return false;
  return Boolean(target.position && typeof target.takeDamage === 'function');
}

/**
 * Autonomous AI driver for an inactive party member:
 * - Follows active party leader smoothly when idle/retreating
 * - Detects and spreads across nearby hostile enemies when healthy
 * - Executes verified skeletal combat clips without player input
 * - Retreats cleanly at <= 20% HP, recovers to >= 35% HP before resuming combat
 * - Regenerates 2% maxHP/sec while recovering out of active combat
 */
export class CompanionCombatAI {
  /**
   * @param {object} options
   * @param {object} options.member
   * @param {{ getGroundHeight: (x: number, z: number) => number, resolveCollision: (pos: THREE.Vector3, radius: number) => void }} options.world
   * @param {import('./DamageSystem.js').DamageSystem} options.damageSystem
   * @param {import('./CombatEffects.js').CombatEffects} [options.effects]
   */
  constructor({
    member,
    world,
    damageSystem,
    effects = null,
    magicManager = null,
    progressionManager = null,
    inventoryManager = null,
  }) {
    this.member = member;
    this.world = world;
    this.damageSystem = damageSystem;
    this.effects = effects;
    this.magicManager = magicManager;
    this.progressionManager = progressionManager;
    this.inventoryManager = inventoryManager;

    this.state = CompanionAIState.FOLLOW;
    this.targetEnemyId = null;

    this.detectRadius = 22.0;
    this.leaderMaxLeash = 26.0;
    this.engageDistance = 2.15;
    this.retreatHealthRatio = 0.20;
    this.resumeHealthRatio = 0.35;
    this.regenRatePerSec = 0.02;

    this.walkSpeed = 5.6;
    this.runSpeed = 8.4;
    this.sprintSpeed = 11.4;
    this.gravity = -24.0;
    this.jumpVelocity = 10.1;

    this._following = false;
    this._currentSpeed = 0;
    this._velocityY = 0;
    this._isGrounded = true;
    this._airborneTime = 0;
    this._stuckTimer = 0;
    this._slideSign = ((member.slotIndex ?? 0) % 2 === 0) ? 1 : -1;
    this._prevLeaderPos = new THREE.Vector3();
    this._hasPrevLeaderPos = false;
    this._measuredLeaderSpeed = 0;

    this._activeAttack = null;
    this._rushState = null;
    this._attackCooldown = 0;
    this._comboIndex = 0;
    this._attackSeq = 0;
    this._hitTargetIds = new Set();

    this._targetPos = new THREE.Vector3();
    this._leaderForward = new THREE.Vector3();
    this._leaderRight = new THREE.Vector3();
    this._moveDir = new THREE.Vector3();
    this._awayFromLeader = new THREE.Vector3();
    this._awayFromAlly = new THREE.Vector3();
    this._awayFromThreat = new THREE.Vector3();
    this._forwardVec = new THREE.Vector3();
    this._toEnemyVec = new THREE.Vector3();
    this._castOrigin = new THREE.Vector3();
    this._castDir = new THREE.Vector3();
  }

  /**
   * Cancel active AI swing cleanly (used when retreating, hurt, dead, or taking player control).
   */
  cancelCombat() {
    this._activeAttack = null;
    this._rushState = null;
    this._hitTargetIds.clear();
    this.targetEnemyId = null;
    this._attackCooldown = 0.28;
    this.member.animation?.cancelCombatAnimations?.(0.12);
  }

  /**
   * Snap member into clean formation near the active leader.
   * @param {THREE.Vector3} leaderPos
   * @param {number} leaderYaw
   */
  snapToFormation(leaderPos, leaderYaw) {
    if (!this.member.isAlive?.()) return;
    this._computeFormationTarget(leaderPos, leaderYaw, this._targetPos);
    this.world.resolveCollision(this._targetPos, this.member.colliderRadius || 0.4);

    const dx = this._targetPos.x - leaderPos.x;
    const dz = this._targetPos.z - leaderPos.z;
    if (Math.hypot(dx, dz) < 1.15) {
      this._targetPos.x = leaderPos.x - Math.cos(leaderYaw) * 1.45;
      this._targetPos.z = leaderPos.z + Math.sin(leaderYaw) * 1.45;
      this.world.resolveCollision(this._targetPos, this.member.colliderRadius || 0.4);
    }

    const groundY = this.world.getGroundHeight(this._targetPos.x, this._targetPos.z);
    this.member.root.position.set(this._targetPos.x, groundY, this._targetPos.z);
    this.member.root.rotation.y = leaderYaw;

    this._following = false;
    this._currentSpeed = 0;
    this._velocityY = 0;
    this._isGrounded = true;
    this._airborneTime = 0;
    this._stuckTimer = 0;
    this._hasPrevLeaderPos = false;
    this._measuredLeaderSpeed = 0;
    this.cancelCombat();
    this.member.animation?.setMoveSpeed?.(0, this.walkSpeed, this.runSpeed, this.sprintSpeed);
    this.member.animation?.transitionTo?.(PlayerAnimState.IDLE, 0.05);
    this.member._updateShadow?.(groundY);
  }

  /**
   * Advance inactive companion state machine, movement, combat, retreat, and regeneration.
   * @param {number} delta
   * @param {object} context
   */
  update(
    delta,
    {
      leader,
      enemies = [],
      targetClaimCounts = new Map(),
      leaderSpeed = null,
      leaderIsSprinting = false,
      partyMembers = [],
    }
  ) {
    if (!this.member.model || !this.member.root?.visible) return;

    const dt = Math.min(delta, 0.05);
    if (this.member.classConfig?.usesWeapon !== false) {
      ensureCharacterRuneblade(this.member);
    }
    tickMemberCombatState(this.member, dt);

    // 1. Dead state: lock out attacks, follow steering, and regeneration permanently until revived
    if (!this.member.isAlive()) {
      if (this.state !== CompanionAIState.DEAD) {
        this.state = CompanionAIState.DEAD;
        this._activeAttack = null;
        this._hitTargetIds.clear();
        this.targetEnemyId = null;
        this._currentSpeed = 0;
        this.member.animation?.playDeath?.();
      }
      const pos = this.member.root.position;
      const groundY = this.world.getGroundHeight(pos.x, pos.z);
      this._stepGravityOnly(dt, groundY);
      this.member.animation?.update?.(dt, {
        isGrounded: this._isGrounded,
        isMoving: false,
        hasInput: false,
        isRunning: false,
        isSprinting: false,
        velocityY: this._velocityY,
        justLanded: false,
      });
      this.member._updateShadow?.(groundY);
      return;
    }

    const anim = this.member.animation;
    const leaderPos = leader.root.position;
    const leaderYaw = leader.root.rotation.y;
    const healthRatio = this.member.getHealthRatio();

    if (typeof leaderSpeed === 'number') {
      this._measuredLeaderSpeed = leaderSpeed;
    } else if (this._hasPrevLeaderPos && dt > 1e-4) {
      const ld = Math.hypot(
        leaderPos.x - this._prevLeaderPos.x,
        leaderPos.z - this._prevLeaderPos.z
      );
      this._measuredLeaderSpeed = THREE.MathUtils.lerp(
        this._measuredLeaderSpeed,
        ld / dt,
        1 - Math.exp(-10 * dt)
      );
    }
    this._prevLeaderPos.copy(leaderPos);
    this._hasPrevLeaderPos = true;

    // 2. Threshold checks with hysteresis (retreat <= 20%, resume combat >= 35%)
    if (healthRatio <= this.retreatHealthRatio) {
      if (!this.member.isRetreating) {
        this.member.isRetreating = true;
      }
    } else if (this.member.isRetreating && healthRatio >= this.resumeHealthRatio) {
      this.member.isRetreating = false;
    }

    if (this._attackCooldown > 0) {
      this._attackCooldown = Math.max(0, this._attackCooldown - dt);
    }

    // 3. Cancel active combat immediately if forced into retreat or hit reaction
    if (this.member.isRetreating || anim?.isHitReacting?.()) {
      if (this._activeAttack) {
        this._activeAttack = null;
        this._hitTargetIds.clear();
      }
      this.targetEnemyId = null;
      if (this.member.isRetreating) {
        anim?.cancelCombatAnimations?.(0.1);
      }
    }

    // 4. Select state: RETREAT -> COMBAT -> FOLLOW
    let targetEnemy = null;
    if (this.member.isRetreating) {
      this.state = CompanionAIState.RETREAT;
    } else {
      targetEnemy = this._pickBestHostileTarget(enemies, leaderPos, targetClaimCounts);
      this.targetEnemyId = targetEnemy ? targetEnemy.id : null;
      if (targetEnemy) {
        targetClaimCounts.set(targetEnemy.id, (targetClaimCounts.get(targetEnemy.id) || 0) + 1);
        this.state = CompanionAIState.COMBAT;
      } else {
        if (this._activeAttack) {
          this._activeAttack = null;
          this._hitTargetIds.clear();
        }
        this.state = CompanionAIState.FOLLOW;
      }
    }

    // 5. Regeneration only when NOT actively fighting (FOLLOW or RETREAT), capped at maxHealth
    if (
      (this.state === CompanionAIState.RETREAT || this.state === CompanionAIState.FOLLOW) &&
      this.member.health < this.member.maxHealth
    ) {
      this.member.regenerateHealth(dt, this.regenRatePerSec);
    }

    // 6. Advance active skeletal attack hit detection or execute role-specific AI combat
    if (this.state === CompanionAIState.COMBAT && targetEnemy) {
      if (this.member.combatRole === CombatRole.MAGE) {
        this._updateMageCombatBehavior(dt, targetEnemy, leaderPos, enemies, partyMembers);
      } else {
        this._updateCombatBehavior(dt, targetEnemy, leaderPos);
      }
    } else {
      this._updateFollowOrRetreatBehavior(
        dt,
        leaderPos,
        leaderYaw,
        enemies,
        this._measuredLeaderSpeed,
        leaderIsSprinting,
        partyMembers
      );
    }
  }

  _pickBestHostileTarget(enemies, leaderPos, targetClaimCounts) {
    const pos = this.member.root.position;
    let bestEnemy = null;
    let bestScore = Infinity;
    const livingCount = enemies.reduce((acc, e) => acc + (isValidHostileTarget(e) ? 1 : 0), 0);

    for (const enemy of enemies) {
      if (!isValidHostileTarget(enemy)) continue;

      const distToSelf = Math.hypot(enemy.position.x - pos.x, enemy.position.z - pos.z);
      const distToLeader = Math.hypot(enemy.position.x - leaderPos.x, enemy.position.z - leaderPos.z);

      if (distToSelf > this.detectRadius && distToLeader > this.detectRadius) continue;

      // Spread across multiple living targets (across allies AND away from leader's close melee target)
      const claimCount = targetClaimCounts.get(enemy.id) || 0;
      const spreadPenalty = claimCount * 100.0;
      const leaderEngagementPenalty = livingCount > 1 && distToLeader < 3.4 ? 18.0 : 0;
      const keepBonus = enemy.id === this.targetEnemyId ? -1.25 : 0;
      const score = distToSelf + spreadPenalty + leaderEngagementPenalty + keepBonus;

      if (score < bestScore) {
        bestScore = score;
        bestEnemy = enemy;
      }
    }

    return bestEnemy;
  }

  _hasVerifiedCombatClips() {
    const anim = this.member.animation;
    if (!anim) return false;
    return (
      COMPANION_COMBAT_SEQUENCE.some((s) => anim.hasClip(s.animState)) ||
      anim.hasClip(PlayerAnimState.SPELL_CAST)
    );
  }

  _updateMageCombatBehavior(dt, targetEnemy, leaderPos, enemies, partyMembers = []) {
    const pos = this.member.root.position;
    const anim = this.member.animation;
    const cfg = this.member.classConfig || COMBAT_CLASSES[CombatRole.MAGE];
    const st = this.member.combatState;

    if (anim?.isHitReacting?.()) {
      this._currentSpeed = 0;
      const groundY = this.world.getGroundHeight(pos.x, pos.z);
      this._stepGravityOnly(dt, groundY);
      anim.update(dt, {
        isGrounded: this._isGrounded,
        isMoving: false,
        hasInput: false,
        isRunning: false,
        isSprinting: false,
        velocityY: this._velocityY,
        justLanded: false,
      });
      this.member._updateShadow?.(groundY);
      return;
    }

    const dx = targetEnemy.position.x - pos.x;
    const dz = targetEnemy.position.z - pos.z;
    const dist = Math.hypot(dx, dz);
    const faceYaw = dist > 0.05 ? Math.atan2(dx, dz) : this.member.root.rotation.y;

    let nearestThreat = null;
    let nearestThreatDist = Infinity;
    for (const enemy of enemies) {
      if (!isValidHostileTarget(enemy)) continue;
      const ed = Math.hypot(enemy.position.x - pos.x, enemy.position.z - pos.z);
      if (ed < nearestThreatDist) {
        nearestThreatDist = ed;
        nearestThreat = enemy;
      }
    }

    // Defensive Arcane Barrier when threatened closely or wounded (mana-free)
    if (
      st &&
      st.skill3Cooldown <= 0 &&
      (this.member.getHealthRatio() < 0.75 || nearestThreatDist < 5.5)
    ) {
      const mods = this.progressionManager?.getMageModifiers?.();
      st.skill3Cooldown = cfg.arcaneBarrier.cooldown;
      st.barrierTimer = cfg.arcaneBarrier.duration + (mods?.barrierDurationBonus || 0);
      st.barrierDamageReduction = Math.min(
        0.88,
        cfg.arcaneBarrier.damageReduction + (mods?.barrierReductionBonus || 0)
      );
      anim?.playAttack?.(cfg.arcaneBarrier.animState, {
        timeScale: cfg.arcaneBarrier.timeScale,
        blendDuration: 0.08,
      });
      this.effects?.spawnHitParticles?.(
        { x: pos.x, y: pos.y + 1.1, z: pos.z },
        0x38bdf8,
        16
      );
    }

    const hasLos =
      typeof this.world?.hasLineOfSight === 'function'
        ? this.world.hasLineOfSight(pos, targetEnemy.position)
        : true;

    // Standoff & kiting positioning: stay safely at range (or reposition around obstacles when blocked)
    const minRange = (cfg.preferredMinRange || 6.8) + (nearestThreat?.isBoss ? 1.8 : 0);
    const maxRange = (cfg.preferredMaxRange || 14.5) + (targetEnemy?.isBoss ? 1.2 : 0);
    let desiredSpeed = 0;
    this._moveDir.set(0, 0, 0);

    if (!hasLos && dist > 1.8) {
      const dirX = dx / dist;
      const dirZ = dz / dist;
      this._moveDir.set(dirX - dirZ * 0.85 * this._slideSign, 0, dirZ + dirX * 0.85 * this._slideSign);
      desiredSpeed = this.runSpeed;
    } else if (nearestThreat && nearestThreatDist < minRange) {
      const ax = pos.x - nearestThreat.position.x;
      const az = pos.z - nearestThreat.position.z;
      const ad = Math.hypot(ax, az) || 1;
      this._awayFromThreat.set(ax / ad, 0, az / ad);
      this._moveDir.copy(this._awayFromThreat);
      this._moveDir.x += -this._awayFromThreat.z * 0.35 * this._slideSign;
      this._moveDir.z += this._awayFromThreat.x * 0.35 * this._slideSign;
      desiredSpeed = nearestThreatDist < 4.5 ? this.runSpeed : this.walkSpeed;
    } else if (dist > maxRange) {
      this._moveDir.set(dx / dist, 0, dz / dist);
      desiredSpeed = dist > maxRange + 4.0 ? this.runSpeed : this.walkSpeed;
    } else {
      const distLeader = Math.hypot(leaderPos.x - pos.x, leaderPos.z - pos.z);
      if (distLeader > 18.0) {
        this._moveDir.set((leaderPos.x - pos.x) / distLeader, 0, (leaderPos.z - pos.z) / distLeader);
        desiredSpeed = this.runSpeed;
      }
    }

    this._applyAllySeparation(pos, partyMembers);
    if (this._moveDir.lengthSq() > 1e-4) {
      this._moveDir.normalize();
    }

    this._moveWithCollisionAndAnimate(dt, desiredSpeed, desiredSpeed > 0, faceYaw);

    if (desiredSpeed === 0 && dist > 0.05) {
      this.member.root.rotation.y = lerpAngle(
        this.member.root.rotation.y,
        faceYaw,
        1 - Math.exp(-14 * dt)
      );
    }

    if (!st || !this.magicManager || !hasLos || dist > cfg.castRange || !anim?.canAttack?.()) {
      return;
    }

    const mods = this.progressionManager?.getMageModifiers?.();

    if (st.skill2Cooldown <= 0 && dist <= cfg.thunderBurst.castRange) {
      let clusterCount = 0;
      const effRadius = cfg.thunderBurst.aoeRadius + (mods?.burstRadiusBonus || 0);
      for (const e of enemies) {
        if (!isValidHostileTarget(e)) continue;
        if (Math.hypot(e.position.x - targetEnemy.position.x, e.position.z - targetEnemy.position.z) <= effRadius) {
          clusterCount += 1;
        }
      }
      if (clusterCount >= 2 || nearestThreatDist < 4.5) {
        st.skill2Cooldown = cfg.thunderBurst.cooldown;
        this.member.root.rotation.y = faceYaw;
        getCharacterCastOrigin(this.member, this._castOrigin);
        anim?.playAttack?.(cfg.thunderBurst.animState, {
          timeScale: cfg.thunderBurst.timeScale,
          blendDuration: 0.08,
        });
        const eqAtk = this.inventoryManager?.getCombatModifiers?.()?.attackBonus || 0;
        const aiBurstBonus = Math.round(eqAtk * 0.5);
        this.magicManager.triggerThunderBurst({
          attackerId: `companion:${this.member.id}`,
          center: targetEnemy.position.clone(),
          radius: effRadius,
          damage: Math.round(cfg.thunderBurst.damage * (mods?.burstDmgMult || 1)) + aiBurstBonus,
          castOrigin: this._castOrigin,
          magicStage: mods?.magicStage || 1,
        });
        return;
      }
    }

    if (st.skill1Cooldown <= 0) {
      const spec = cfg.lightningSpear;
      st.skill1Cooldown = spec.cooldown;
      this._castAIProjectile('lightning_spear', spec, targetEnemy, faceYaw, mods);
      return;
    }

    if (st.primaryCooldown <= 0) {
      const spec = cfg.arcaneBolt;
      st.primaryCooldown = spec.interval + 0.16;
      this._castAIProjectile('arcane_bolt', spec, targetEnemy, faceYaw, mods);
    }
  }

  _castAIProjectile(kind, spec, targetEnemy, faceYaw, mods = null) {
    this.member.root.rotation.y = faceYaw;
    getCharacterCastOrigin(this.member, this._castOrigin);
    this._castDir.set(
      targetEnemy.position.x - this._castOrigin.x,
      targetEnemy.position.y + 0.95 - this._castOrigin.y,
      targetEnemy.position.z - this._castOrigin.z
    );
    this.member.animation?.playAttack?.(spec.animState, {
      timeScale: spec.timeScale,
      blendDuration: 0.07,
    });
    const dmgMult = kind === 'lightning_spear' ? (mods?.spearDmgMult || 1) : (mods?.boltDmgMult || 1);
    const speedBonus = kind === 'arcane_bolt' ? (mods?.boltSpeedBonus || 0) : 0;
    const eqAtk = this.inventoryManager?.getCombatModifiers?.()?.attackBonus || 0;
    const aiProjBonus = Math.round(eqAtk * (kind === 'lightning_spear' ? 0.5 : 0.4));

    this.magicManager.spawnProjectile({
      kind,
      attackerId: `companion:${this.member.id}`,
      origin: this._castOrigin,
      direction: this._castDir,
      speed: spec.projectileSpeed + speedBonus,
      maxRange: spec.maxRange,
      damage: Math.round(spec.damage * dmgMult) + aiProjBonus,
      hitRadius: spec.hitRadius,
      strongHit: Boolean(spec.strongHit),
      isCritical: kind === 'lightning_spear',
      magicStage: mods?.magicStage || 1,
    });
  }

  _updateCombatBehavior(dt, targetEnemy, leaderPos) {
    const anim = this.member.animation;
    const pos = this.member.root.position;
    const st = this.member.combatState;
    const rusherCfg = this.member.classConfig || COMBAT_CLASSES[CombatRole.RUSHER];

    // Leash back toward leader if enemy is far outside party combat perimeter
    const distFromLeader = Math.hypot(pos.x - leaderPos.x, pos.z - leaderPos.z);
    if (distFromLeader > this.leaderMaxLeash) {
      this._rushState = null;
      this._updateFollowOrRetreatBehavior(dt, leaderPos, Math.atan2(leaderPos.x - pos.x, leaderPos.z - pos.z), []);
      return;
    }

    const dx = targetEnemy.position.x - pos.x;
    const dz = targetEnemy.position.z - pos.z;
    const dist = Math.hypot(dx, dz);

    // Pause steering cleanly during hit-reaction stagger
    if (anim?.isHitReacting?.()) {
      this._currentSpeed = 0;
      this._activeAttack = null;
      this._rushState = null;
      this._hitTargetIds.clear();
      const groundY = this.world.getGroundHeight(pos.x, pos.z);
      this._stepGravityOnly(dt, groundY);
      anim.update(dt, {
        isGrounded: this._isGrounded,
        isMoving: false,
        hasInput: false,
        isRunning: false,
        isSprinting: false,
        velocityY: this._velocityY,
        justLanded: false,
      });
      this.member._updateShadow?.(groundY);
      return;
    }

    // Rusher AI active forward lunge dash
    if (this._rushState) {
      const rs = this._rushState;
      const stepDist = rs.speed * Math.min(dt, rs.remaining);
      pos.x += rs.dir.x * stepDist;
      this.world.resolveCollision(pos, this.member.colliderRadius || 0.42);
      pos.z += rs.dir.z * stepDist;
      this.world.resolveCollision(pos, this.member.colliderRadius || 0.42);
      pos.y = this.world.getGroundHeight(pos.x, pos.z);
      rs.remaining -= dt;
      this.member.root.rotation.y = lerpAngle(
        this.member.root.rotation.y,
        Math.atan2(dx, dz),
        1 - Math.exp(-16 * dt)
      );
      const rushStopDist = targetEnemy.isBoss
        ? Math.max(2.1, (targetEnemy.colliderRadius || 0.6) + 0.95)
        : 2.1;
      if (rs.remaining <= 0 || dist <= rushStopDist) {
        this._rushState = null;
        this._startCompanionCustomSkill(rs.spec);
      }
      this.member._updateShadow?.(pos.y);
      return;
    }

    // Active swing timeline tracking & single-hit-per-swing damage
    if (this._activeAttack) {
      const atk = this._activeAttack;
      const progress = anim?.getActionProgress ? anim.getActionProgress(atk.animState) : 1;

      if (dist > 0.05) {
        const faceYaw = Math.atan2(dx, dz);
        this.member.root.rotation.y = lerpAngle(this.member.root.rotation.y, faceYaw, 1 - Math.exp(-10 * dt));
      }

      if (!atk.vfxSpawned && progress >= atk.hitStartNorm && this.effects) {
        atk.vfxSpawned = true;
        this.effects.spawnSlashArc({
          position: this.member.root.position,
          yaw: this.member.root.rotation.y,
          comboStep: atk.step,
          swordStage: this.member?._swordStage || 1,
        });
      }

      if (progress >= atk.hitStartNorm && progress <= atk.hitEndNorm) {
        this._checkCompanionMeleeHit(atk, targetEnemy);
      }

      const swingDone = anim?.state !== atk.animState || progress >= 0.985;
      if (swingDone) {
        this._activeAttack = null;
        this._hitTargetIds.clear();
        this._attackCooldown = 0.25;
      }

      const groundY = this.world.getGroundHeight(pos.x, pos.z);
      this._stepGravityOnly(dt, groundY);
      anim?.setMoveSpeed?.(0, this.walkSpeed, this.runSpeed, this.sprintSpeed);
      anim?.update?.(dt, {
        isGrounded: this._isGrounded,
        isMoving: false,
        hasInput: false,
        isRunning: false,
        isSprinting: false,
        velocityY: this._velocityY,
        justLanded: false,
      });
      this.member._updateShadow?.(groundY);
      return;
    }

    // Keep clear of enemy collider so companions never become stuck inside large Boss bodies
    const minStandoff = (targetEnemy.colliderRadius || 0.55) + (this.member.colliderRadius || 0.42) + 0.15;
    if (dist > 0.01 && dist < minStandoff) {
      const push = minStandoff - dist;
      pos.x -= (dx / dist) * push;
      pos.z -= (dz / dist) * push;
      this.world.resolveCollision(pos, this.member.colliderRadius || 0.42);
    }

    // Approach enemy crisply (or trigger Rusher Vanguard Rush dash from mid-range)
    const effectiveEngageDist =
      this.engageDistance + Math.max(0, (targetEnemy.colliderRadius || 0.55) - 0.5);
    if (dist > effectiveEngageDist) {
      if (
        !this._activeAttack &&
        st &&
        st.skill1Cooldown <= 0 &&
        rusherCfg.rushAttack &&
        dist >= rusherCfg.rushAttack.minTriggerRange &&
        dist <= rusherCfg.rushAttack.maxRange &&
        anim?.canAttack?.()
      ) {
        const rush = rusherCfg.rushAttack;
        const mods = this.progressionManager?.getRusherModifiers?.();
        const dashSpeed = rush.dashSpeed + (mods?.rushSpeedBonus || 0);
        st.skill1Cooldown = rush.cooldown;
        const dir = new THREE.Vector3(dx / dist, 0, dz / dist);
        const rushStop = targetEnemy.isBoss
          ? Math.max(1.7, (targetEnemy.colliderRadius || 0.6) + 0.95)
          : 1.7;
        const travel = Math.max(0.8, dist - rushStop);
        this._rushState = {
          dir,
          speed: dashSpeed,
          remaining: Math.min(rush.dashDuration, travel / dashSpeed),
          spec: { ...rush, damage: Math.round(rush.damage * (mods?.rushDmgMult || 1)) },
        };
        this.effects?.spawnHitParticles?.({ x: pos.x, y: pos.y + 0.9, z: pos.z }, 0x60a5fa, 12);
        return;
      }

      this._moveDir.set(dx / dist, 0, dz / dist);
      const desiredSpeed = dist > 4.8 ? this.runSpeed : this.walkSpeed * 1.08;
      this._moveWithCollisionAndAnimate(dt, desiredSpeed, true, Math.atan2(dx, dz));
      return;
    }

    // Face target smoothly at melee range
    if (dist > 0.05) {
      const targetYaw = Math.atan2(dx, dz);
      this.member.root.rotation.y = lerpAngle(this.member.root.rotation.y, targetYaw, 1 - Math.exp(-14 * dt));
    }

    this._currentSpeed = 0;

    // Trigger Rusher Heavy Cleave on cooldown, else verified melee combo
    if (
      st &&
      st.skill2Cooldown <= 0 &&
      rusherCfg.heavyStrike &&
      this._attackCooldown <= 0 &&
      anim?.canAttack?.()
    ) {
      const mods = this.progressionManager?.getRusherModifiers?.();
      st.skill2Cooldown = rusherCfg.heavyStrike.cooldown;
      if (
        this._startCompanionCustomSkill({
          ...rusherCfg.heavyStrike,
          damage: Math.round(rusherCfg.heavyStrike.damage * (mods?.heavyDmgMult || 1)),
        })
      ) {
        const groundY = this.world.getGroundHeight(pos.x, pos.z);
        this._stepGravityOnly(dt, groundY);
        anim.update(dt, {
          isGrounded: this._isGrounded,
          isMoving: false,
          hasInput: false,
          isRunning: false,
          isSprinting: false,
          velocityY: this._velocityY,
          justLanded: false,
        });
        this.member._updateShadow?.(groundY);
        return;
      }
    }

    // Trigger next compatible skeletal swing when ready (never invent animations if missing)
    if (this._attackCooldown <= 0 && this._hasVerifiedCombatClips() && anim?.canAttack?.()) {
      const started = this._startCompanionAttack();
      if (started) {
        const groundY = this.world.getGroundHeight(pos.x, pos.z);
        this._stepGravityOnly(dt, groundY);
        anim.update(dt, {
          isGrounded: this._isGrounded,
          isMoving: false,
          hasInput: false,
          isRunning: false,
          isSprinting: false,
          velocityY: this._velocityY,
          justLanded: false,
        });
        this.member._updateShadow?.(groundY);
        return;
      }
    }

    const groundY = this.world.getGroundHeight(pos.x, pos.z);
    this._stepGravityOnly(dt, groundY);
    anim?.setMoveSpeed?.(0, this.walkSpeed, this.runSpeed, this.sprintSpeed);
    anim?.update?.(dt, {
      isGrounded: this._isGrounded,
      isMoving: false,
      hasInput: false,
      isRunning: false,
      isSprinting: false,
      velocityY: this._velocityY,
      justLanded: false,
    });
    this.member._updateShadow?.(groundY);
  }

  _startCompanionCustomSkill(spec) {
    const anim = this.member.animation;
    if (!anim?.hasClip?.(spec.animState)) return false;

    const played = anim.playAttack(spec.animState, {
      timeScale: spec.timeScale || 1.25,
      blendDuration: 0.08,
    });
    if (!played) return false;

    this._attackSeq += 1;
    this._hitTargetIds.clear();
    this._activeAttack = {
      step: 3,
      animState: spec.animState,
      damage: spec.damage,
      timeScale: spec.timeScale || 1.25,
      hitStartNorm: spec.hitStartNorm ?? 0.22,
      hitEndNorm: spec.hitEndNorm ?? 0.72,
      range: spec.hitRange || spec.range || 3.6,
      minDot: spec.minDot ?? -0.1,
      strongHit: Boolean(spec.strongHit),
      vfxSpawned: false,
      attackId: `companion-${this.member.id}-skill-${this._attackSeq}`,
    };
    return true;
  }

  _startCompanionAttack() {
    const anim = this.member.animation;
    const spec = COMPANION_COMBAT_SEQUENCE[this._comboIndex % COMPANION_COMBAT_SEQUENCE.length];
    if (!anim?.hasClip?.(spec.animState)) return false;

    const played = anim.playAttack(spec.animState, {
      timeScale: spec.timeScale,
      blendDuration: 0.1,
    });
    if (!played) return false;

    const mods = this.progressionManager?.getRusherModifiers?.();
    const mult = spec.step === 3 ? (mods?.heavyDmgMult || 1) : (mods?.comboDmgMult || 1);
    const eqAtk = this.inventoryManager?.getCombatModifiers?.()?.attackBonus || 0;

    this._comboIndex = (this._comboIndex + 1) % COMPANION_COMBAT_SEQUENCE.length;
    this._attackSeq += 1;
    this._hitTargetIds.clear();
    this._activeAttack = {
      ...spec,
      damage: Math.round(spec.damage * mult) + eqAtk,
      vfxSpawned: false,
      attackId: `companion-${this.member.id}-${this._attackSeq}`,
    };
    return true;
  }

  _checkCompanionMeleeHit(attack, primaryTarget) {
    if (!isValidHostileTarget(primaryTarget)) return;
    if (this._hitTargetIds.has(primaryTarget.id)) return;

    const selfPos = this.member.root.position;
    const yaw = this.member.root.rotation.y;
    this._forwardVec.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();

    this._toEnemyVec.subVectors(primaryTarget.position, selfPos);
    const flatDx = this._toEnemyVec.x;
    const flatDz = this._toEnemyVec.z;
    const dist = Math.hypot(flatDx, flatDz);

    // Prevent unrealistic attack distances while accounting for large Boss collider width
    const reachBonus = primaryTarget.isBoss
      ? Math.max(0, (primaryTarget.colliderRadius || 0.6) - 0.5)
      : 0;
    if (dist > attack.range + reachBonus) return;

    const inFront =
      dist <= 1.2 + reachBonus ||
      (dist > 1e-4 &&
        (flatDx / dist) * this._forwardVec.x + (flatDz / dist) * this._forwardVec.z >= attack.minDot);
    if (!inFront) return;

    this._hitTargetIds.add(primaryTarget.id);
    const isPunish = Boolean(primaryTarget.isVulnerableWindow?.());
    const finalDamage = isPunish
      ? Math.round(attack.damage * (primaryTarget.punishDamageMult || 1.35))
      : attack.damage;
    this.damageSystem.applyDamage({
      attackId: attack.attackId,
      attackerId: `companion:${this.member.id}`,
      targetId: primaryTarget.id,
      amount: finalDamage,
      isCritical: attack.step === 3 || isPunish,
      isStrongHit: attack.strongHit || isPunish,
      hitPosition: {
        x: primaryTarget.position.x,
        y: primaryTarget.position.y + 1.1,
        z: primaryTarget.position.z,
      },
      target: primaryTarget,
    });
  }

  _updateFollowOrRetreatBehavior(
    dt,
    leaderPos,
    leaderYaw,
    enemies,
    leaderSpeed = 0,
    leaderIsSprinting = false,
    partyMembers = []
  ) {
    const pos = this.member.root.position;
    const anim = this.member.animation;

    if (anim?.isHitReacting?.()) {
      this._currentSpeed = 0;
      const groundY = this.world.getGroundHeight(pos.x, pos.z);
      this._stepGravityOnly(dt, groundY);
      anim.update(dt, {
        isGrounded: this._isGrounded,
        isMoving: false,
        hasInput: false,
        isRunning: false,
        isSprinting: false,
        velocityY: this._velocityY,
        justLanded: false,
      });
      this.member._updateShadow?.(groundY);
      return;
    }

    this._computeFormationTarget(leaderPos, leaderYaw, this._targetPos);

    const toTargetX = this._targetPos.x - pos.x;
    const toTargetZ = this._targetPos.z - pos.z;
    const distToTarget = Math.hypot(toTargetX, toTargetZ);

    const fromLeaderX = pos.x - leaderPos.x;
    const fromLeaderZ = pos.z - leaderPos.z;
    const distToLeader = Math.hypot(fromLeaderX, fromLeaderZ);

    // Non-combat emergency warp only when genuinely stranded far away or trapped by geometry
    if (
      this.state === CompanionAIState.FOLLOW &&
      (distToLeader > 34.0 || (this._stuckTimer > 3.2 && distToLeader > 14.0))
    ) {
      this.snapToFormation(leaderPos, leaderYaw);
      return;
    }

    const tooCloseToLeader = distToLeader < 1.12;

    if (this.state === CompanionAIState.RETREAT) {
      // Check immediate nearby danger to evade away from close threats toward leader safety
      let nearestThreat = null;
      let nearestDist = 5.5;
      for (const enemy of enemies) {
        if (!isValidHostileTarget(enemy)) continue;
        const ed = Math.hypot(enemy.position.x - pos.x, enemy.position.z - pos.z);
        if (ed < nearestDist) {
          nearestDist = ed;
          nearestThreat = enemy;
        }
      }

      if (!this._following) {
        if (distToTarget > 0.85 || tooCloseToLeader || nearestThreat) {
          this._following = true;
        }
      } else if (distToTarget < 0.48 && !tooCloseToLeader && !nearestThreat) {
        this._following = false;
      }

      this._moveDir.set(0, 0, 0);
      if (distToTarget > 0.05) {
        this._moveDir.set(toTargetX / distToTarget, 0, toTargetZ / distToTarget);
      }
      if (nearestThreat) {
        const ax = pos.x - nearestThreat.position.x;
        const az = pos.z - nearestThreat.position.z;
        const ad = Math.hypot(ax, az);
        if (ad > 1e-3) {
          this._awayFromThreat.set(ax / ad, 0, az / ad);
          this._moveDir.addScaledVector(this._awayFromThreat, 1.5);
        }
      }
      if (tooCloseToLeader) {
        this._pushAwayFromLeader(fromLeaderX, fromLeaderZ, distToLeader, leaderYaw);
      }
      this._applyAllySeparation(pos, partyMembers);
      if (this._moveDir.lengthSq() > 1e-4) {
        this._moveDir.normalize();
      }

      const desiredSpeed = this._following
        ? nearestThreat || distToTarget > 3.0
          ? this.runSpeed
          : this.walkSpeed
        : 0;
      this._moveWithCollisionAndAnimate(dt, desiredSpeed, this._following, leaderYaw);
      return;
    }

    // Pure FOLLOW state hysteresis
    if (!this._following) {
      if (distToTarget > 0.88 || tooCloseToLeader) {
        this._following = true;
      }
    } else if (distToTarget < 0.42 && !tooCloseToLeader && leaderSpeed < 0.5) {
      this._following = false;
    }

    let desiredSpeed = 0;
    if (this._following) {
      const effectiveLeaderSprint = leaderIsSprinting || leaderSpeed >= 8.2;
      if (distToTarget > 4.2 || distToLeader > 6.4) {
        desiredSpeed = this.sprintSpeed;
      } else if (effectiveLeaderSprint && distToTarget > 1.7) {
        desiredSpeed = Math.max(this.sprintSpeed * 0.96, leaderSpeed * 1.04);
      } else if (distToTarget > 2.2 || leaderSpeed > this.walkSpeed + 0.9) {
        desiredSpeed = this.runSpeed;
      } else {
        desiredSpeed = THREE.MathUtils.clamp(
          Math.max(this.walkSpeed, distToTarget * 2.4),
          this.walkSpeed * 0.85,
          this.runSpeed
        );
      }
    }

    this._moveDir.set(0, 0, 0);
    if (distToTarget > 0.05) {
      this._moveDir.set(toTargetX / distToTarget, 0, toTargetZ / distToTarget);
    }
    if (tooCloseToLeader) {
      this._pushAwayFromLeader(fromLeaderX, fromLeaderZ, distToLeader, leaderYaw);
    }
    this._applyAllySeparation(pos, partyMembers);
    if (this._moveDir.lengthSq() > 1e-4) {
      this._moveDir.normalize();
    }

    this._moveWithCollisionAndAnimate(dt, desiredSpeed, this._following, leaderYaw);
  }

  _applyAllySeparation(pos, partyMembers) {
    if (!Array.isArray(partyMembers) || partyMembers.length <= 1) return;
    for (const ally of partyMembers) {
      if (!ally || ally === this.member || ally.isPlayerControlled || !ally.isAlive?.() || !ally.root) {
        continue;
      }
      const dx = pos.x - ally.root.position.x;
      const dz = pos.z - ally.root.position.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 1e-5 && distSq < 1.25 * 1.25) {
        const dist = Math.sqrt(distSq);
        this._awayFromAlly.set(dx / dist, 0, dz / dist);
        this._moveDir.addScaledVector(this._awayFromAlly, (1.25 - dist) * 1.2);
      }
    }
  }

  _pushAwayFromLeader(fromLeaderX, fromLeaderZ, distToLeader, leaderYaw) {
    if (distToLeader > 1e-3) {
      this._awayFromLeader.set(fromLeaderX / distToLeader, 0, fromLeaderZ / distToLeader);
    } else {
      this._awayFromLeader.set(-Math.cos(leaderYaw), 0, Math.sin(leaderYaw));
    }
    this._moveDir.addScaledVector(this._awayFromLeader, 1.35);
  }

  _moveWithCollisionAndAnimate(dt, desiredSpeed, hasInput, idleFacingYaw) {
    const pos = this.member.root.position;
    const radius = this.member.colliderRadius || 0.4;

    const accelRate = desiredSpeed > this._currentSpeed ? 14.0 : 15.0;
    this._currentSpeed = THREE.MathUtils.lerp(
      this._currentSpeed,
      desiredSpeed,
      1 - Math.exp(-accelRate * dt)
    );
    if (desiredSpeed === 0 && this._currentSpeed < 0.14) {
      this._currentSpeed = 0;
    }

    let actualMoveSpeed = 0;
    let isMoving = false;

    if (this._currentSpeed > 0.08 && this._moveDir.lengthSq() > 1e-4) {
      const startX = pos.x;
      const startZ = pos.z;

      const stepX = this._moveDir.x * this._currentSpeed * dt;
      const stepZ = this._moveDir.z * this._currentSpeed * dt;
      const maxStep = Math.max(Math.abs(stepX), Math.abs(stepZ));
      const subSteps = Math.max(1, Math.min(4, Math.ceil(maxStep / (radius * 0.65))));
      const subDx = stepX / subSteps;
      const subDz = stepZ / subSteps;

      for (let s = 0; s < subSteps; s++) {
        pos.x += subDx;
        this.world.resolveCollision(pos, radius);
        pos.z += subDz;
        this.world.resolveCollision(pos, radius);
      }

      const movedDist = Math.hypot(pos.x - startX, pos.z - startZ);
      const intendedDist = Math.hypot(stepX, stepZ);

      if (intendedDist > 1e-4 && movedDist < intendedDist * 0.25) {
        this._stuckTimer += dt;
        const perpX = -this._moveDir.z * this._slideSign;
        const perpZ = this._moveDir.x * this._slideSign;
        pos.x += perpX * this._currentSpeed * 0.72 * dt;
        pos.z += perpZ * this._currentSpeed * 0.72 * dt;
        this.world.resolveCollision(pos, radius);
        if (this._stuckTimer > 0.85 && Math.hypot(pos.x - startX, pos.z - startZ) < intendedDist * 0.22) {
          this._slideSign *= -1;
          this._stuckTimer = 0.25;
        }
      } else {
        this._stuckTimer = Math.max(0, this._stuckTimer - dt * 2);
      }

      const finalMoved = Math.hypot(pos.x - startX, pos.z - startZ);
      actualMoveSpeed = dt > 0 ? finalMoved / dt : 0;
      isMoving = actualMoveSpeed > 0.2;

      if (finalMoved > 0.002) {
        const travelYaw = Math.atan2(pos.x - startX, pos.z - startZ);
        this.member.root.rotation.y = lerpAngle(
          this.member.root.rotation.y,
          travelYaw,
          1 - Math.exp(-15.5 * dt)
        );
      }
    } else {
      this._stuckTimer = 0;
      this.member.root.rotation.y = lerpAngle(
        this.member.root.rotation.y,
        idleFacingYaw,
        1 - Math.exp(-6 * dt)
      );
    }

    const wasGrounded = this._isGrounded;
    const aheadGroundY = this.world.getGroundHeight(
      pos.x + this._moveDir.x * 0.65,
      pos.z + this._moveDir.z * 0.65
    );
    if (this._isGrounded && isMoving && aheadGroundY - pos.y > 0.35 && aheadGroundY - pos.y <= 1.35) {
      this._velocityY = this.jumpVelocity;
      this._isGrounded = false;
      this._airborneTime = 0;
    }

    this._velocityY += this.gravity * dt;
    pos.y += this._velocityY * dt;

    const groundY = this.world.getGroundHeight(pos.x, pos.z);
    let justLanded = false;
    if (pos.y <= groundY) {
      pos.y = groundY;
      this._velocityY = 0;
      this._isGrounded = true;
      justLanded = !wasGrounded && this._airborneTime >= 0.18;
      this._airborneTime = 0;
    } else {
      this._isGrounded = false;
      this._airborneTime += dt;
    }

    const isSprinting = isMoving && desiredSpeed >= Math.max(this.runSpeed + 1.1, this.sprintSpeed * 0.82);
    const isRunning = isMoving && !isSprinting && desiredSpeed >= this.walkSpeed + 1.0;

    if (this.member.animation) {
      this.member.animation.setMoveSpeed(
        actualMoveSpeed,
        this.walkSpeed,
        this.runSpeed,
        this.sprintSpeed
      );
      this.member.animation.update(dt, {
        isGrounded: this._isGrounded,
        isMoving,
        hasInput,
        isRunning,
        isSprinting,
        velocityY: this._velocityY,
        justLanded,
      });
    }

    this.member._updateShadow?.(groundY);
  }

  _stepGravityOnly(dt, groundY) {
    const pos = this.member.root.position;
    if (pos.y > groundY || !this._isGrounded) {
      this._velocityY += this.gravity * dt;
      pos.y += this._velocityY * dt;
      if (pos.y <= groundY) {
        pos.y = groundY;
        this._velocityY = 0;
        this._isGrounded = true;
        this._airborneTime = 0;
      } else {
        this._isGrounded = false;
        this._airborneTime += dt;
      }
    } else {
      pos.y = groundY;
      this._velocityY = 0;
      this._isGrounded = true;
    }
  }

  _computeFormationTarget(leaderPos, leaderYaw, outVec) {
    this._leaderForward.set(Math.sin(leaderYaw), 0, Math.cos(leaderYaw)).normalize();
    this._leaderRight.set(-Math.cos(leaderYaw), 0, Math.sin(leaderYaw)).normalize();

    const lateral = this.member.formationOffset?.lateral ?? -1.45;
    const back = this.member.formationOffset?.back ?? 1.85;

    outVec
      .copy(leaderPos)
      .addScaledVector(this._leaderRight, lateral)
      .addScaledVector(this._leaderForward, -back);
  }
}
