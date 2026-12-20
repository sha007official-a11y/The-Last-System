import * as THREE from 'three';
import { PlayerAnimState } from '../player/PlayerAnimation.js';
import { isValidHostileTarget } from '../companions/CompanionCombatAI.js';
import {
  COMBAT_CLASSES,
  CombatRole,
  getCharacterCastOrigin,
  tickMemberCombatState,
} from '../data/combatClassCatalog.js';
import {
  ensureCharacterRuneblade,
  FALLBACK_ROOT_POS,
  HAND_GRIP_POS,
  HAND_GRIP_ROT,
} from './Runeblade.js';

const RUSHER_COMBO_STEPS = COMBAT_CLASSES[CombatRole.RUSHER].comboSteps;

/**
 * Handles protagonist combat: 3-hit combo attacks, lock-on auto-facing,
 * range/direction hit detection, Q dodge with i-frames, and skeletal clip sync.
 */
export class CombatController {
  /**
   * @param {object} options
   * @param {import('../character/PlayerCharacter.js').PlayerCharacter} options.player
   * @param {import('../character/ThirdPersonController.js').ThirdPersonController} options.movementController
   * @param {import('./DamageSystem.js').DamageSystem} options.damageSystem
   * @param {import('./CombatEffects.js').CombatEffects} options.effects
   * @param {{ getGroundHeight: (x: number, z: number) => number, resolveCollision: (pos: THREE.Vector3, radius: number) => void }} options.world
   * @param {() => Array<{ id: string, isAlive: boolean, position: THREE.Vector3, takeDamage: (amount: number) => any }>} options.getEnemies
   * @param {() => boolean} options.isPlayerAlive
   * @param {() => void} [options.onCombatHudChange]
   */
  constructor({
    player,
    movementController,
    damageSystem,
    effects,
    magicManager = null,
    progressionManager = null,
    inventoryManager = null,
    world,
    getEnemies,
    isPlayerAlive,
    isBusy,
    onCombatHudChange,
  }) {
    this.player = player;
    this.movementController = movementController;
    this.damageSystem = damageSystem;
    this.effects = effects;
    this.magicManager = magicManager;
    this.progressionManager = progressionManager;
    this.inventoryManager = inventoryManager;
    this.world = world;
    this.getEnemies = getEnemies;
    this.isPlayerAlive = isPlayerAlive;
    this.isBusy = isBusy || (() => false);
    this._onCombatHudChange = onCombatHudChange;

    this.enabled = false;
    this._isSwitching = false;

    // Attack & combo state
    this.comboStep = 0;
    this.comboResetWindow = 0.85;
    this.lockOnRange = 9.0;

    this._attackTimer = 0;
    this._comboWindowTimer = 0;
    this._queuedNextCombo = false;
    this._isAttackHeld = false;
    this._activeAttack = null;
    this._hitEnemyIds = new Set();
    this._attackSeq = 0;

    // Rusher forward dash attack state
    this._rushState = null;

    // Dodge state
    this.dodgeDuration = 0.28;
    this.dodgeInvulnDuration = 0.34;
    this.dodgeSpeed = 14.5;
    this.dodgeCooldownMax = 1.1;

    this._dodgeTimer = 0;
    this._invulnTimer = 0;
    this._dodgeCooldown = 0;
    this._dodgeDir = new THREE.Vector3();

    this._forwardVec = new THREE.Vector3();
    this._toEnemyVec = new THREE.Vector3();
    this._castOrigin = new THREE.Vector3();
    this._castDir = new THREE.Vector3();

    this._ensureWeaponInHand();
    this._bindEvents();
  }

  get _weaponPivot() {
    return this.player?._weaponPivot || null;
  }

  setEnabled(active) {
    if (this.enabled === active) return;
    this.enabled = active;
    if (!active) {
      this.reset();
    }
  }

  /**
   * Toggle Runeblade visibility (or Mage arcane hand wisps) on the active character.
   * @param {boolean} visible
   */
  setWeaponVisible(visible) {
    if (this.player?.setWeaponVisible) {
      this.player.setWeaponVisible(visible);
      return;
    }
    const pivot = this._ensureWeaponInHand();
    if (pivot) {
      pivot.visible = visible;
    }
  }

  _ensureWeaponInHand() {
    if (this.player?.classConfig?.usesWeapon === false) {
      return null;
    }
    return ensureCharacterRuneblade(this.player);
  }

  /**
   * Returns true while dodge invulnerability frames are active.
   */
  isInvulnerable() {
    return this._invulnTimer > 0;
  }

  /**
   * Reassign active player character during party switching while preserving
   * per-character tactical cooldowns, Arcane Barrier timers, health, and position.
   * @param {object} nextPlayer
   */
  setActiveCharacter(nextPlayer) {
    this._isSwitching = true;
    const prevPlayer = this.player;
    this._activeAttack = null;
    this._rushState = null;
    this._queuedNextCombo = false;
    this._isAttackHeld = false;
    this._hitEnemyIds.clear();
    this._attackTimer = 0;
    this._comboWindowTimer = 0;
    this.comboStep = 0;
    this._dodgeTimer = 0;
    this._invulnTimer = 0;
    prevPlayer?.animation?.cancelCombatAnimations?.(0.1);

    if (nextPlayer && nextPlayer !== prevPlayer) {
      this.player = nextPlayer;
      this.lockOnRange = nextPlayer.classConfig?.lockOnRange || 9.0;
      this._ensureWeaponInHand();
      nextPlayer.animation?.cancelCombatAnimations?.(0.1);
    }
    this._isSwitching = false;
    this._notifyHud();
  }

  /**
   * Interrupt any active attack swing cleanly (e.g. on hit reaction or death) without clearing death state.
   */
  interruptAttack() {
    if (!this._activeAttack && !this._rushState && !this._queuedNextCombo && this.comboStep === 0) {
      return;
    }
    this._activeAttack = null;
    this._rushState = null;
    this._queuedNextCombo = false;
    this._hitEnemyIds.clear();
    this._attackTimer = 0;
    this._comboWindowTimer = 0;
    this.comboStep = 0;
    this._resetWeaponPose();
    this._notifyHud();
  }

  /**
   * Reset active attack, held input, dodge, and combo timers.
   */
  reset() {
    this.comboStep = 0;
    this._attackTimer = 0;
    this._comboWindowTimer = 0;
    this._queuedNextCombo = false;
    this._isAttackHeld = false;
    this._activeAttack = null;
    this._rushState = null;
    this._hitEnemyIds.clear();
    this._dodgeTimer = 0;
    this._invulnTimer = 0;
    this._dodgeCooldown = 0;
    this.player?.animation?.cancelCombatAnimations?.(0.1);
    this._resetWeaponPose();
    this._notifyHud();
  }

  _canStartAttack() {
    const animAllows = this.player?.animation?.canAttack ? this.player.animation.canAttack() : true;
    return (
      this.enabled &&
      !this._isSwitching &&
      !this.isBusy() &&
      this.isPlayerAlive() &&
      animAllows &&
      this._dodgeTimer <= 0
    );
  }

  /**
   * Trigger a basic attack (Sword Combo for Rusher, Arcane Bolt for Mage).
   */
  triggerAttack() {
    if (!this._canStartAttack()) return;

    if (this.player?.combatRole === CombatRole.MAGE) {
      this._castArcaneBolt();
      return;
    }

    if (this._activeAttack || this._rushState) {
      const progress = this._getActiveAttackProgress();
      if (progress >= 0.22) {
        this._queuedNextCombo = true;
      }
      return;
    }

    const nextStep =
      this._comboWindowTimer > 0 && this.comboStep > 0 && this.comboStep < RUSHER_COMBO_STEPS.length
        ? this.comboStep + 1
        : 1;

    this._startComboHit(nextStep);
  }

  /**
   * Trigger Role Skill 1 (KeyF): Vanguard Rush for Rusher, Lightning Spear for Mage.
   */
  triggerSkill1() {
    if (!this._canStartAttack()) return;
    const st = this.player?.combatState;
    const cfg = this.player?.classConfig;
    if (!st || !cfg || st.skill1Cooldown > 0) return;

    if (cfg.role === CombatRole.MAGE) {
      const spec = cfg.lightningSpear;
      if (!this.magicManager) return;
      st.skill1Cooldown = spec.cooldown;
      this._launchMagicProjectile('lightning_spear', spec);
      this._notifyHud();
      return;
    }

    // Rusher: Vanguard Rush forward lunge + heavy slash
    if (this._rushState || this._activeAttack) return;
    const rush = cfg.rushAttack;
    const mods = this.progressionManager?.getRusherModifiers?.();
    const dashSpeed = rush.dashSpeed + (mods?.rushSpeedBonus || 0);
    st.skill1Cooldown = rush.cooldown;

    const target = this._faceNearestEnemy(rush.maxRange);
    const yaw = this.player.root.rotation.y;
    const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();

    let dashDur = rush.dashDuration;
    if (target) {
      const dist = Math.hypot(
        target.position.x - this.player.root.position.x,
        target.position.z - this.player.root.position.z
      );
      const standoff = target.isBoss
        ? Math.max(1.7, (target.colliderRadius || 0.6) + 0.95)
        : 1.7;
      const travelNeeded = Math.max(0.8, dist - standoff);
      dashDur = Math.min(rush.dashDuration, travelNeeded / dashSpeed);
    }

    this._rushState = {
      dir,
      speed: dashSpeed,
      remaining: Math.max(0.08, dashDur),
      spec: {
        ...rush,
        damage: Math.round(rush.damage * (mods?.rushDmgMult || 1)),
      },
    };
    this.effects.spawnHitParticles(
      {
        x: this.player.root.position.x,
        y: this.player.root.position.y + 0.9,
        z: this.player.root.position.z,
      },
      0x60a5fa,
      14
    );
    this._notifyHud();
  }

  /**
   * Trigger Role Skill 2 (KeyX): Crescent Cleave for Rusher, Thunder Burst AoE for Mage.
   */
  triggerSkill2() {
    if (!this._canStartAttack()) return;
    const st = this.player?.combatState;
    const cfg = this.player?.classConfig;
    if (!st || !cfg || st.skill2Cooldown > 0) return;

    if (cfg.role === CombatRole.MAGE) {
      const spec = cfg.thunderBurst;
      if (!this.magicManager) return;
      const mods = this.progressionManager?.getMageModifiers?.();
      st.skill2Cooldown = spec.cooldown;

      const target = this._faceNearestEnemy(spec.castRange);
      const pos = this.player.root.position;
      const yaw = this.player.root.rotation.y;
      const center = target
        ? target.position.clone()
        : new THREE.Vector3(
            pos.x + Math.sin(yaw) * 8.0,
            this.world.getGroundHeight(pos.x + Math.sin(yaw) * 8.0, pos.z + Math.cos(yaw) * 8.0),
            pos.z + Math.cos(yaw) * 8.0
          );

      this.player?.animation?.playAttack?.(spec.animState, {
        timeScale: spec.timeScale,
        blendDuration: 0.08,
      });
      getCharacterCastOrigin(this.player, this._castOrigin);
      const eqAtk = this.inventoryManager?.getCombatModifiers?.()?.attackBonus || 0;
      const magicEqBonus = Math.round(eqAtk * 0.85);
      this.magicManager.triggerThunderBurst({
        attackerId: 'player',
        center,
        radius: spec.aoeRadius + (mods?.burstRadiusBonus || 0),
        damage: Math.round(spec.damage * (mods?.burstDmgMult || 1)) + magicEqBonus,
        castOrigin: this._castOrigin,
        magicStage: mods?.magicStage || 1,
      });
      this._notifyHud();
      return;
    }

    // Rusher: Crescent Cleave heavy strike
    if (this._activeAttack || this._rushState) return;
    const heavy = cfg.heavyStrike;
    const mods = this.progressionManager?.getRusherModifiers?.();
    st.skill2Cooldown = heavy.cooldown;
    this._startCustomMeleeAttack(
      { ...heavy, damage: Math.round(heavy.damage * (mods?.heavyDmgMult || 1)) },
      3
    );
  }

  /**
   * Trigger Role Skill 3 (KeyV): Arcane Barrier defensive shield for Mage.
   */
  triggerSkill3() {
    if (!this._canStartAttack()) return;
    const st = this.player?.combatState;
    const cfg = this.player?.classConfig;
    if (!st || !cfg || cfg.role !== CombatRole.MAGE) return;

    const spec = cfg.arcaneBarrier;
    if (st.skill3Cooldown > 0) return;

    const mods = this.progressionManager?.getMageModifiers?.();
    st.skill3Cooldown = spec.cooldown;
    st.barrierTimer = spec.duration + (mods?.barrierDurationBonus || 0);
    st.barrierDamageReduction = Math.min(0.88, spec.damageReduction + (mods?.barrierReductionBonus || 0));

    this.player?.animation?.playAttack?.(spec.animState, {
      timeScale: spec.timeScale,
      blendDuration: 0.08,
    });
    this.effects.spawnHitParticles(
      {
        x: this.player.root.position.x,
        y: this.player.root.position.y + 1.1,
        z: this.player.root.position.z,
      },
      0x38bdf8,
      18
    );
    this._notifyHud();
  }

  _castArcaneBolt() {
    const st = this.player?.combatState;
    const cfg = this.player?.classConfig;
    if (!st || !cfg || cfg.role !== CombatRole.MAGE || !this.magicManager) return;
    const spec = cfg.arcaneBolt;
    if (st.primaryCooldown > 0) return;

    st.primaryCooldown = spec.interval;
    this._launchMagicProjectile('arcane_bolt', spec);
    this._notifyHud();
  }

  _launchMagicProjectile(kind, spec) {
    const target = this._faceNearestEnemy(spec.maxRange);
    getCharacterCastOrigin(this.player, this._castOrigin);
    const mods = this.progressionManager?.getMageModifiers?.();
    const eqAtk = this.inventoryManager?.getCombatModifiers?.()?.attackBonus || 0;
    const dmgMult = kind === 'lightning_spear' ? (mods?.spearDmgMult || 1) : (mods?.boltDmgMult || 1);
    const speedBonus = kind === 'arcane_bolt' ? (mods?.boltSpeedBonus || 0) : 0;

    if (target) {
      this._castDir.set(
        target.position.x - this._castOrigin.x,
        target.position.y + 0.95 - this._castOrigin.y,
        target.position.z - this._castOrigin.z
      );
    } else {
      const yaw = this.player.root.rotation.y;
      this._castDir.set(Math.sin(yaw), -0.02, Math.cos(yaw));
    }

    this.player?.animation?.playAttack?.(spec.animState, {
      timeScale: spec.timeScale,
      blendDuration: 0.07,
    });

    const magicEqBonus = Math.round(
      eqAtk * (kind === 'lightning_spear' ? 0.85 : 0.6)
    );
    this.magicManager.spawnProjectile({
      kind,
      attackerId: 'player',
      origin: this._castOrigin,
      direction: this._castDir,
      speed: spec.projectileSpeed + speedBonus,
      maxRange: spec.maxRange,
      damage: Math.round(spec.damage * dmgMult) + magicEqBonus,
      hitRadius: spec.hitRadius,
      strongHit: Boolean(spec.strongHit),
      isCritical: kind === 'lightning_spear',
      magicStage: mods?.magicStage || 1,
    });
  }

  /**
   * Trigger Q dodge dash with brief invulnerability frames.
   */
  triggerDodge() {
    const animAllows = this.player?.animation?.canMove ? this.player.animation.canMove() : true;
    if (!this.enabled || !this.isPlayerAlive() || !animAllows) return;
    if (this._dodgeTimer > 0 || this._dodgeCooldown > 0) return;

    // Cancel active swing or rush lunge cleanly so dodge stays responsive
    this._activeAttack = null;
    this._rushState = null;
    this._queuedNextCombo = false;
    this._hitEnemyIds.clear();
    this.player?.animation?.cancelCombatAnimations?.(0.08);
    this._resetWeaponPose();

    this._dodgeTimer = this.dodgeDuration;
    this._invulnTimer = this.dodgeInvulnDuration;
    this._dodgeCooldown = this.dodgeCooldownMax;

    const moveDir = this.movementController.getCurrentMoveDirection?.();
    if (moveDir && moveDir.lengthSq() > 0.01) {
      this._dodgeDir.copy(moveDir).normalize();
    } else {
      const yaw = this.player.root.rotation.y;
      this._dodgeDir.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
    }

    this.player.root.rotation.y = Math.atan2(this._dodgeDir.x, this._dodgeDir.z);
    this.effects.spawnHitParticles(
      {
        x: this.player.root.position.x,
        y: this.player.root.position.y + 0.9,
        z: this.player.root.position.z,
      },
      0xc084fc,
      12
    );

    this._notifyHud();
  }

  /**
   * Update active swing hit detection, animation-synchronized combo windows, and dodge dash.
   * @param {number} delta
   */
  update(delta) {
    if (!this.enabled) return;

    const stPre = this.player?.combatState;
    const hadCooldownTimers = Boolean(
      stPre &&
        (stPre.primaryCooldown > 0 ||
          stPre.skill1Cooldown > 0 ||
          stPre.skill2Cooldown > 0 ||
          stPre.skill3Cooldown > 0 ||
          stPre.barrierTimer > 0)
    );

    let hudDirty = hadCooldownTimers;
    this._ensureWeaponInHand();
    tickMemberCombatState(this.player, delta);

    if (this._invulnTimer > 0) {
      this._invulnTimer = Math.max(0, this._invulnTimer - delta);
      hudDirty = true;
    }

    if (this._dodgeCooldown > 0) {
      this._dodgeCooldown = Math.max(0, this._dodgeCooldown - delta);
      hudDirty = true;
    }

    if (this._dodgeTimer > 0) {
      this._dodgeTimer = Math.max(0, this._dodgeTimer - delta);
      const pos = this.player.root.position;
      const step = this.dodgeSpeed * delta;
      pos.x += this._dodgeDir.x * step;
      this.world.resolveCollision(pos, this.player.colliderRadius);
      pos.z += this._dodgeDir.z * step;
      this.world.resolveCollision(pos, this.player.colliderRadius);
      const dodgeGroundY = this.world.getGroundHeight(pos.x, pos.z);
      if (pos.y <= dodgeGroundY + 0.25) {
        pos.y = dodgeGroundY;
      }
      hudDirty = true;
    }

    // Rusher forward dash step into immediate cleave attack
    if (this._rushState) {
      if (!this._canStartAttack()) {
        this._rushState = null;
      } else {
        const rs = this._rushState;
        const dtStep = Math.min(delta, rs.remaining);
        const pos = this.player.root.position;
        const moveDist = rs.speed * dtStep;
        pos.x += rs.dir.x * moveDist;
        this.world.resolveCollision(pos, this.player.colliderRadius);
        pos.z += rs.dir.z * moveDist;
        this.world.resolveCollision(pos, this.player.colliderRadius);
        pos.y = this.world.getGroundHeight(pos.x, pos.z);
        rs.remaining -= delta;
        hudDirty = true;

        if (rs.remaining <= 0) {
          const spec = rs.spec;
          this._rushState = null;
          this._startCustomMeleeAttack(spec, 2);
          return;
        }
      }
    }

    if (this._comboWindowTimer > 0 && !this._activeAttack) {
      this._comboWindowTimer = Math.max(0, this._comboWindowTimer - delta);
      if (this._comboWindowTimer === 0 && this.comboStep !== 0) {
        this.comboStep = 0;
        hudDirty = true;
      }
    }

    if (this.player?.combatRole === CombatRole.MAGE) {
      if (this._isAttackHeld && this._canStartAttack()) {
        this._castArcaneBolt();
      }
      if (hudDirty) this._notifyHud();
      return;
    }

    if (this._activeAttack) {
      if (!this._canStartAttack()) {
        this.interruptAttack();
        return;
      }

      this._attackTimer += delta;
      const attack = this._activeAttack;
      const progress = this._getActiveAttackProgress();
      this._resetWeaponPose();

      if (!attack.vfxSpawned && progress >= attack.hitStartNorm) {
        attack.vfxSpawned = true;
        this.effects.spawnSlashArc({
          position: this.player.root.position,
          yaw: this.player.root.rotation.y,
          comboStep: attack.step,
          swordStage: this.player?._swordStage || 1,
        });
      }

      if (progress >= attack.hitStartNorm && progress <= attack.hitEndNorm) {
        this._checkMeleeHits(attack);
      }

      const wantsContinue = (this._isAttackHeld || this._queuedNextCombo) && this._canStartAttack();

      // Transition into next combo swing as soon as the current animation enters its combo window
      if (!attack.isCustomSkill && wantsContinue && progress >= attack.transitionWindowNorm) {
        const nextStep = attack.step < RUSHER_COMBO_STEPS.length ? attack.step + 1 : 1;
        this._startComboHit(nextStep);
        return;
      }

      const anim = this.player?.animation;
      const animFinished = attack.usesSkeletalClip
        ? anim?.state !== attack.animState || progress >= 0.99
        : progress >= 1;

      if (animFinished) {
        const finishedStep = attack.step;
        this._activeAttack = null;
        this._hitEnemyIds.clear();
        this._comboWindowTimer =
          attack.isCustomSkill || finishedStep === RUSHER_COMBO_STEPS.length ? 0 : this.comboResetWindow;
        if (attack.isCustomSkill || finishedStep === RUSHER_COMBO_STEPS.length) {
          this.comboStep = 0;
        }
        this._queuedNextCombo = false;
        hudDirty = true;
      } else {
        hudDirty = true;
      }
    } else if (this._isAttackHeld && !this._rushState && this._canStartAttack()) {
      const nextStep =
        this._comboWindowTimer > 0 && this.comboStep > 0 && this.comboStep < RUSHER_COMBO_STEPS.length
          ? this.comboStep + 1
          : 1;
      this._startComboHit(nextStep);
      return;
    }

    if (hudDirty) {
      this._notifyHud();
    }
  }

  _getActiveAttackProgress() {
    const attack = this._activeAttack;
    if (!attack) return 1;
    const anim = this.player?.animation;
    if (attack.usesSkeletalClip && anim) {
      if (anim.state !== attack.animState) {
        return 1;
      }
      return anim.getActionProgress(attack.animState);
    }
    return Math.min(1, this._attackTimer / Math.max(0.1, attack.duration));
  }

  /**
   * Role identity and live icon cooldown snapshot for minimal HUD indicators.
   */
  getHudSnapshot() {
    const cfg = this.player?.classConfig || COMBAT_CLASSES[CombatRole.RUSHER];
    const st = this.player?.combatState || {};
    const isMage = cfg.role === CombatRole.MAGE;
    const primaryMax = isMage ? cfg.arcaneBolt?.interval || 0.36 : 0;
    const skill1Max = isMage ? cfg.lightningSpear?.cooldown || 2.8 : cfg.rushAttack?.cooldown || 2.5;
    const skill2Max = isMage ? cfg.thunderBurst?.cooldown || 4.8 : cfg.heavyStrike?.cooldown || 3.4;
    const skill3Max = isMage ? cfg.arcaneBarrier?.cooldown || 8.0 : 0;
    const barrierDurBonus = isMage
      ? this.progressionManager?.getMageModifiers?.()?.barrierDurationBonus || 0
      : 0;
    const barrierMax = isMage ? (cfg.arcaneBarrier?.duration || 4.5) + barrierDurBonus : 0;
    const clampRatio = (rem, max) => (max > 0 && rem > 0 ? Math.min(1, Math.max(0, rem / max)) : 0);

    return {
      role: cfg.role,
      roleLabel: cfg.label,
      characterId: this.player?.id || 'male_ranger',
      characterName: this.player?.name || 'Male Ranger',
      comboStep: this.comboStep,
      isInvulnerable: this.isInvulnerable(),
      isAttacking: Boolean(this._activeAttack || this._rushState),
      cooldowns: {
        primaryRatio: clampRatio(st.primaryCooldown || 0, primaryMax),
        skill1Ratio: clampRatio(st.skill1Cooldown || 0, skill1Max),
        skill2Ratio: clampRatio(st.skill2Cooldown || 0, skill2Max),
        skill3Ratio: clampRatio(st.skill3Cooldown || 0, skill3Max),
        dodgeRatio: clampRatio(this._dodgeCooldown || 0, this.dodgeCooldownMax),
        barrierRatio: clampRatio(st.barrierTimer || 0, barrierMax),
        skill1Rem: Math.max(0, st.skill1Cooldown || 0),
        skill2Rem: Math.max(0, st.skill2Cooldown || 0),
        skill3Rem: Math.max(0, st.skill3Cooldown || 0),
        dodgeRem: Math.max(0, this._dodgeCooldown || 0),
      },
    };
  }

  _startComboHit(stepIndex) {
    const spec = RUSHER_COMBO_STEPS[stepIndex - 1];
    const mods = this.progressionManager?.getRusherModifiers?.();
    const eqAtk = this.inventoryManager?.getCombatModifiers?.()?.attackBonus || 0;
    const dmgMult =
      spec.dmgCategory === 'heavy' ? (mods?.heavyDmgMult || 1) : (mods?.comboDmgMult || 1);

    this.comboStep = spec.step;
    this._attackTimer = 0;
    this._queuedNextCombo = false;
    this._comboWindowTimer = this.comboResetWindow;
    this._hitEnemyIds.clear();

    this._faceNearestEnemy(this.lockOnRange);

    const blendDuration = stepIndex === 1 ? 0.09 : 0.11;
    const startedClip = Boolean(
      this.player?.animation?.playAttack?.(spec.animState, {
        timeScale: spec.timeScale,
        blendDuration,
      })
    );
    const clipDuration =
      startedClip && this.player?.animation?.getActionDuration
        ? this.player.animation.getActionDuration(spec.animState)
        : spec.fallbackDuration;

    this._attackSeq += 1;
    this._activeAttack = {
      ...spec,
      damage: Math.round(spec.damage * dmgMult) + eqAtk,
      isCustomSkill: false,
      duration: clipDuration || spec.fallbackDuration,
      usesSkeletalClip: startedClip,
      vfxSpawned: false,
      attackId: `player-combo-${spec.step}-${this._attackSeq}`,
    };

    this._resetWeaponPose();
    this._notifyHud();
  }

  _startCustomMeleeAttack(spec, visualStep = 2) {
    this.comboStep = visualStep;
    this._attackTimer = 0;
    this._queuedNextCombo = false;
    this._hitEnemyIds.clear();

    this._faceNearestEnemy(this.lockOnRange);
    const startedClip = Boolean(
      this.player?.animation?.playAttack?.(spec.animState, {
        timeScale: spec.timeScale || 1.25,
        blendDuration: 0.08,
      })
    );
    const clipDuration =
      startedClip && this.player?.animation?.getActionDuration
        ? this.player.animation.getActionDuration(spec.animState)
        : 0.95;

    const eqAtk = this.inventoryManager?.getCombatModifiers?.()?.attackBonus || 0;
    this._attackSeq += 1;
    this._activeAttack = {
      step: visualStep,
      animState: spec.animState,
      name: spec.name,
      damage: spec.damage + eqAtk,
      range: spec.hitRange || spec.range || 3.6,
      minDot: spec.minDot ?? -0.1,
      hitStartNorm: spec.hitStartNorm ?? 0.22,
      hitEndNorm: spec.hitEndNorm ?? 0.72,
      transitionWindowNorm: 0.95,
      strongHit: Boolean(spec.strongHit),
      isCustomSkill: true,
      duration: clipDuration || 0.95,
      usesSkeletalClip: startedClip,
      vfxSpawned: false,
      attackId: `player-skill-${spec.name}-${this._attackSeq}`,
    };

    this._resetWeaponPose();
    this._notifyHud();
  }

  _faceNearestEnemy(rangeLimit = this.lockOnRange) {
    const enemies = this.getEnemies();
    const playerPos = this.player.root.position;
    let nearest = null;
    let nearestDistSq = rangeLimit * rangeLimit;

    for (const enemy of enemies) {
      if (!isValidHostileTarget(enemy)) continue;
      const dx = enemy.position.x - playerPos.x;
      const dz = enemy.position.z - playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= nearestDistSq) {
        nearestDistSq = dSq;
        nearest = enemy;
      }
    }

    if (nearest) {
      const dx = nearest.position.x - playerPos.x;
      const dz = nearest.position.z - playerPos.z;
      if (dx * dx + dz * dz > 1e-4) {
        this.player.root.rotation.y = Math.atan2(dx, dz);
      }
    }
    return nearest;
  }

  _checkMeleeHits(attack) {
    const playerPos = this.player.root.position;
    const yaw = this.player.root.rotation.y;
    this._forwardVec.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();

    for (const enemy of this.getEnemies()) {
      if (!isValidHostileTarget(enemy) || this._hitEnemyIds.has(enemy.id)) continue;

      this._toEnemyVec.subVectors(enemy.position, playerPos);
      const flatDx = this._toEnemyVec.x;
      const flatDz = this._toEnemyVec.z;
      const dist = Math.hypot(flatDx, flatDz);

      const reachBonus = enemy.isBoss ? Math.max(0, (enemy.colliderRadius || 0.6) - 0.5) : 0;
      if (dist > attack.range + reachBonus) continue;

      let inFrontCone = dist <= 1.1 + reachBonus;
      if (!inFrontCone && dist > 1e-4) {
        const dot = (flatDx / dist) * this._forwardVec.x + (flatDz / dist) * this._forwardVec.z;
        inFrontCone = dot >= attack.minDot;
      }

      if (!inFrontCone) continue;

      if (
        typeof this.world?.hasLineOfSight === 'function' &&
        !this.world.hasLineOfSight(playerPos, enemy.position)
      ) {
        continue;
      }

      this._hitEnemyIds.add(enemy.id);

      const isPunish = Boolean(enemy.isVulnerableWindow?.());
      const finalDamage = isPunish
        ? Math.round(attack.damage * (enemy.punishDamageMult || 1.35))
        : attack.damage;

      this.damageSystem.applyDamage({
        attackId: attack.attackId,
        attackerId: 'player',
        targetId: enemy.id,
        amount: finalDamage,
        isCritical: attack.step === 3 || isPunish,
        isStrongHit: attack.strongHit || isPunish,
        hitPosition: {
          x: enemy.position.x,
          y: enemy.position.y + 1.1,
          z: enemy.position.z,
        },
        target: enemy,
      });
    }
  }

  _resetWeaponPose() {
    const pivot = this._ensureWeaponInHand();
    if (!pivot) return;
    if (this.player?._weaponAttachedToHand) {
      pivot.position.copy(HAND_GRIP_POS);
      pivot.rotation.copy(HAND_GRIP_ROT);
    } else {
      pivot.position.copy(FALLBACK_ROOT_POS);
      pivot.rotation.set(0.55, 0, -0.18);
    }
  }

  _notifyHud() {
    if (this._onCombatHudChange) {
      this._onCombatHudChange();
    }
  }

  _bindEvents() {
    window.addEventListener('mousedown', (event) => {
      if (!this.enabled) return;
      // Ignore clicks on UI buttons/HUD elements
      if (event.target instanceof HTMLElement && event.target.closest('button')) {
        return;
      }
      if (event.button === 0) {
        this._isAttackHeld = true;
        this.triggerAttack();
      }
    });

    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) {
        this._isAttackHeld = false;
      }
    });

    window.addEventListener('blur', () => {
      this._isAttackHeld = false;
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this._isAttackHeld = false;
      }
    });

    window.addEventListener('keydown', (event) => {
      if (!this.enabled) return;
      if (event.code === 'KeyQ' && !event.repeat) {
        this.triggerDodge();
      } else if (event.code === 'KeyF' && !event.repeat) {
        this.triggerSkill1();
      } else if (event.code === 'KeyX' && !event.repeat) {
        this.triggerSkill2();
      } else if (event.code === 'KeyV' && !event.repeat) {
        this.triggerSkill3();
      }
    });
  }
}
