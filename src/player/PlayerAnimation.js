import * as THREE from 'three';

/**
 * Supported protagonist animation states.
 */
export const PlayerAnimState = Object.freeze({
  IDLE: 'IDLE',
  WALK: 'WALK',
  RUN: 'RUN',
  SPRINT: 'SPRINT',
  JUMP: 'JUMP',
  FALL: 'FALL',
  LAND: 'LAND',
  SWORD_SLASH: 'SWORD_SLASH',
  GREAT_SWORD_SLASH: 'GREAT_SWORD_SLASH',
  SWORD_ATTACK: 'SWORD_ATTACK',
  SPELL_CAST: 'SPELL_CAST',
  SPELL_CHANNEL: 'SPELL_CHANNEL',
  HIT_REACTION: 'HIT_REACTION',
  DYING: 'DYING',
});

const ATTACK_STATES = new Set([
  PlayerAnimState.SWORD_SLASH,
  PlayerAnimState.GREAT_SWORD_SLASH,
  PlayerAnimState.SWORD_ATTACK,
  PlayerAnimState.SPELL_CAST,
  PlayerAnimState.SPELL_CHANNEL,
]);

const ONE_SHOT_STATES = new Set([
  PlayerAnimState.JUMP,
  PlayerAnimState.LAND,
  PlayerAnimState.SWORD_SLASH,
  PlayerAnimState.GREAT_SWORD_SLASH,
  PlayerAnimState.SWORD_ATTACK,
  PlayerAnimState.SPELL_CAST,
  PlayerAnimState.SPELL_CHANNEL,
  PlayerAnimState.HIT_REACTION,
  PlayerAnimState.DYING,
]);

const DEFAULT_BLEND_SECONDS = 0.16;
const LAND_MIN_IMPACT_SECONDS = 0.08;
const LAND_MAX_RECOVERY_SECONDS = 0.52;

// Tuned stride calibration reference speeds (m/s) for Mixamo Walk/Run/Sprint cycles
const NATIVE_STRIDE_SPEED = Object.freeze({
  WALK: 3.05,
  RUN: 4.65,
  SPRINT: 5.95,
});

/**
 * Rotates a bone around a world-space axis while preserving its parent hierarchy.
 * @param {THREE.Bone} bone
 * @param {THREE.Vector3} worldAxis
 * @param {number} angleRad
 */
function rotateBoneWorldAxis(bone, worldAxis, angleRad) {
  if (!bone || !bone.parent) return;
  bone.parent.updateMatrixWorld(true);
  bone.updateMatrixWorld(true);

  const parentWorldQuat = new THREE.Quaternion();
  bone.parent.getWorldQuaternion(parentWorldQuat);

  const boneWorldQuat = new THREE.Quaternion();
  bone.getWorldQuaternion(boneWorldQuat);

  const deltaWorld = new THREE.Quaternion().setFromAxisAngle(worldAxis, angleRad);
  const nextWorld = deltaWorld.multiply(boneWorldQuat);

  bone.quaternion.copy(parentWorldQuat).invert().multiply(nextWorld);
  bone.updateMatrixWorld(true);
}

/**
 * Protagonist animation state machine backed by Three.js AnimationMixer and AnimationAction.
 * Handles smooth state transitions (IDLE, WALK, RUN, SPRINT, JUMP, FALL, LAND),
 * movement-speed time-scaling, and single-active-action crossfading when compatible clips are registered.
 *
 * When no compatible clips are loaded, preserves a clean, relaxed idle rest pose.
 */
export class PlayerAnimation {
  /**
   * @param {THREE.Object3D} modelRoot
   * @param {Record<string, THREE.AnimationClip>} [initialClips]
   */
  constructor(modelRoot, initialClips = {}) {
    this.modelRoot = modelRoot;
    this.mixer = new THREE.AnimationMixer(modelRoot);
    this.actions = new Map();

    this.state = PlayerAnimState.IDLE;
    this.previousState = PlayerAnimState.IDLE;
    this.hasCompatibleClips = false;

    this._desiredGroundedState = PlayerAnimState.IDLE;
    this._speedScale = 1.0;
    this._currentMoveSpeed = 0;
    this._walkSpeed = 5.6;
    this._runSpeed = 7.3;
    this._sprintSpeed = 9.6;

    this._landElapsed = 0;
    this._blendTimeRemaining = 0;
    this._elapsed = 0;
    this._combatTimeScale = 1.0;
    this._isCurrentlyGrounded = true;

    this._bones = new Map();
    this._restQuats = new Map();

    this._collectBones();
    this._bindMixerEvents();

    if (initialClips && Object.keys(initialClips).length > 0) {
      this.registerClips(initialClips);
    } else {
      this._applyNaturalIdleRestPose();
    }
  }

  /**
   * Register compatible AnimationClips keyed by PlayerAnimState.
   * @param {Record<string, THREE.AnimationClip>} clipMap
   */
  registerClips(clipMap) {
    for (const [state, clip] of Object.entries(clipMap)) {
      if (clip) {
        this.registerClip(state, clip);
      }
    }
  }

  /**
   * Register a single compatible AnimationClip for a given state.
   * @param {string} state
   * @param {THREE.AnimationClip} clip
   */
  registerClip(state, clip) {
    const action = this.mixer.clipAction(clip);
    if (ONE_SHOT_STATES.has(state)) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }

    this.actions.set(state, action);
    this.hasCompatibleClips = true;

    if (state === this.state) {
      this._activateSoloAction(action, 0);
    }
  }

  /**
   * Returns true if the given animation state clip is loaded.
   * @param {string} state
   */
  hasClip(state) {
    return this.actions.has(state);
  }

  /**
   * True when performing any sword attack animation.
   */
  isAttacking() {
    return ATTACK_STATES.has(this.state);
  }

  /**
   * True when flinching in a hit reaction animation.
   */
  isHitReacting() {
    return this.state === PlayerAnimState.HIT_REACTION;
  }

  /**
   * True when defeated and playing/holding the dying animation.
   */
  isDead() {
    return this.state === PlayerAnimState.DYING;
  }

  /**
   * True if locomotion steering/jumping is allowed.
   */
  canMove() {
    return !this.isDead() && !this.isHitReacting();
  }

  /**
   * True if initiating or chaining sword attacks is permitted by animation state.
   */
  canAttack() {
    return !this.isDead() && !this.isHitReacting();
  }

  /**
   * Normalized playback progress [0..1] for the given state action.
   * @param {string} [state]
   */
  getActionProgress(state = this.state) {
    const action = this.actions.get(state);
    if (!action) return 1;
    const duration = action.getClip().duration;
    if (duration <= 0) return 1;
    return THREE.MathUtils.clamp(action.time / duration, 0, 1);
  }

  /**
   * Effective duration in seconds accounting for playback timeScale.
   * @param {string} [state]
   */
  getActionDuration(state = this.state) {
    const action = this.actions.get(state);
    if (!action) return 0;
    const scale = Math.max(0.05, Math.abs(action.getEffectiveTimeScale() || 1));
    return action.getClip().duration / scale;
  }

  /**
   * Trigger a skeletal sword attack clip, overriding locomotion smoothly.
   * @param {string} attackState
   * @param {{ timeScale?: number, blendDuration?: number }} [options]
   * @returns {boolean}
   */
  playAttack(attackState, { timeScale = 1.25, blendDuration = 0.09 } = {}) {
    if (!ATTACK_STATES.has(attackState) || !this.canAttack()) return false;
    if (!this.actions.has(attackState)) return false;

    this.transitionTo(attackState, blendDuration, {
      forceRestart: true,
      timeScale,
    });
    return true;
  }

  /**
   * Play hit reaction flinch (interrupts movement and active attacks).
   * @param {{ timeScale?: number, blendDuration?: number }} [options]
   * @returns {boolean}
   */
  playHitReaction({ timeScale = 1.1, blendDuration = 0.08 } = {}) {
    if (this.isDead()) return false;
    if (this.isHitReacting() && this.getActionProgress(PlayerAnimState.HIT_REACTION) < 0.35) {
      return true;
    }
    if (!this.actions.has(PlayerAnimState.HIT_REACTION)) return false;

    this.transitionTo(PlayerAnimState.HIT_REACTION, blendDuration, {
      forceRestart: true,
      timeScale,
    });
    return true;
  }

  /**
   * Play dying animation once and lock out all locomotion/combat overrides.
   * @param {{ timeScale?: number, blendDuration?: number }} [options]
   * @returns {boolean}
   */
  playDeath({ timeScale = 1.0, blendDuration = 0.14 } = {}) {
    if (this.state === PlayerAnimState.DYING) return true;
    if (!this.actions.has(PlayerAnimState.DYING)) {
      this.state = PlayerAnimState.DYING;
      return false;
    }

    this.transitionTo(PlayerAnimState.DYING, blendDuration, {
      forceRestart: true,
      timeScale,
    });
    return true;
  }

  /**
   * Clear dying or hit-reaction lock (used on encounter respawn/reset).
   * @param {number} [blendDuration]
   */
  revive(blendDuration = 0.2) {
    this._combatTimeScale = 1.0;
    this.transitionTo(PlayerAnimState.IDLE, blendDuration, {
      forceRestart: true,
      timeScale: 1.0,
    });
  }

  /**
   * Cancel active attack or hit-reaction cleanly (used on dodge or character switch).
   * Never revives a dead character.
   * @param {number} [blendDuration]
   */
  cancelCombatAnimations(blendDuration = 0.14) {
    if (this.isDead()) return;
    if (!this.isAttacking() && !this.isHitReacting()) return;

    this._combatTimeScale = 1.0;
    const recoveryTarget = this._isCurrentlyGrounded
      ? this._desiredGroundedState || PlayerAnimState.IDLE
      : PlayerAnimState.FALL;
    this.transitionTo(recoveryTarget, blendDuration, {
      forceRestart: false,
      timeScale: null,
    });
  }

  /**
   * Synchronize animation playback speed with actual horizontal movement speed.
   * @param {number} currentSpeed
   * @param {number} walkSpeed
   * @param {number} runSpeed
   * @param {number} [sprintSpeed]
   */
  setMoveSpeed(currentSpeed, walkSpeed, runSpeed, sprintSpeed = runSpeed) {
    this._currentMoveSpeed = currentSpeed;
    this._walkSpeed = walkSpeed || this._walkSpeed;
    this._runSpeed = runSpeed || this._runSpeed;
    this._sprintSpeed = sprintSpeed || this._sprintSpeed;

    this._speedScale = this._computeSpeedScaleForState(this.state);

    const activeAction = this.actions.get(this.state);
    if (activeAction) {
      activeAction.setEffectiveTimeScale(this._speedScale);
    }
  }

  /**
   * Update desired locomotion & airborne flags from the movement controller and advance blending.
   * @param {number} delta
   * @param {{ isGrounded: boolean, isMoving: boolean, isRunning?: boolean, isSprinting: boolean, velocityY: number, justLanded: boolean }} locomotion
   */
  update(delta, locomotion) {
    this._elapsed += delta;

    if (locomotion) {
      this._updateStateMachine(delta, locomotion);
    }

    if (this._blendTimeRemaining > 0) {
      this._blendTimeRemaining = Math.max(0, this._blendTimeRemaining - delta);
      if (this._blendTimeRemaining === 0) {
        this._stopNonActiveActions();
      }
    }

    if (this.hasCompatibleClips && this.actions.size > 0) {
      this.mixer.update(delta);
      return;
    }

    // Fallback when no compatible animation clips exist: subtle idle breathing only.
    const spine = this._bones.get('spine_02');
    const spineRest = this._restQuats.get('spine_02');
    if (spine && spineRest) {
      const breath = Math.sin(this._elapsed * 2.0) * 0.012;
      spine.quaternion
        .copy(spineRest)
        .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(breath, 0, 0)));
    }
  }

  /**
   * Force a transition to a target state with smooth crossfading.
   * @param {string} nextState
   * @param {number} [blendDuration]
   * @param {{ forceRestart?: boolean, timeScale?: number | null }} [options]
   */
  transitionTo(
    nextState,
    blendDuration = DEFAULT_BLEND_SECONDS,
    { forceRestart = false, timeScale = null } = {}
  ) {
    if (!forceRestart && this.state === nextState) return;

    const targetState = this._resolveAvailableState(nextState);
    if (!forceRestart && this.state === targetState) return;

    const sameStateRestart = this.state === targetState && forceRestart;
    this.previousState = this.state;
    this.state = targetState;
    this._blendTimeRemaining = sameStateRestart ? 0 : blendDuration;

    if (targetState === PlayerAnimState.LAND) {
      this._landElapsed = 0;
    }

    const nextAction = this.actions.get(targetState);
    if (!nextAction) return;

    const prevAction = sameStateRestart ? null : this.actions.get(this.previousState);
    this._stopConflictingActions(targetState, sameStateRestart ? null : this.previousState);

    if (typeof timeScale === 'number') {
      this._combatTimeScale = timeScale;
      this._speedScale = timeScale;
    } else {
      this._speedScale = this._computeSpeedScaleForState(targetState);
    }

    nextAction.enabled = true;
    nextAction.paused = false;
    nextAction.setEffectiveTimeScale(this._speedScale);
    nextAction.setEffectiveWeight(1.0);
    nextAction.reset().play();

    if (prevAction && prevAction !== nextAction) {
      // Unpause finished LoopOnce clips briefly so fadeOut blends cleanly to weight 0
      prevAction.paused = false;
      prevAction.crossFadeTo(nextAction, blendDuration, false);
    } else {
      nextAction.fadeIn(Math.min(blendDuration, 0.08));
    }
  }

  _resolveAvailableState(requestedState) {
    if (!this.hasCompatibleClips || this.actions.has(requestedState)) {
      return requestedState;
    }
    if (requestedState === PlayerAnimState.SPRINT && this.actions.has(PlayerAnimState.RUN)) {
      return PlayerAnimState.RUN;
    }
    if (requestedState === PlayerAnimState.RUN && this.actions.has(PlayerAnimState.WALK)) {
      return PlayerAnimState.WALK;
    }
    if (requestedState === PlayerAnimState.FALL && this.actions.has(PlayerAnimState.JUMP)) {
      return PlayerAnimState.JUMP;
    }
    return this.actions.has(PlayerAnimState.IDLE) ? PlayerAnimState.IDLE : requestedState;
  }

  _computeSpeedScaleForState(state) {
    if (state === PlayerAnimState.WALK) {
      return THREE.MathUtils.clamp(this._currentMoveSpeed / NATIVE_STRIDE_SPEED.WALK, 0.85, 1.95);
    }
    if (state === PlayerAnimState.RUN) {
      return THREE.MathUtils.clamp(this._currentMoveSpeed / NATIVE_STRIDE_SPEED.RUN, 0.9, 1.9);
    }
    if (state === PlayerAnimState.SPRINT) {
      return THREE.MathUtils.clamp(this._currentMoveSpeed / NATIVE_STRIDE_SPEED.SPRINT, 0.95, 1.95);
    }
    if (state === PlayerAnimState.JUMP || state === PlayerAnimState.LAND) {
      return 1.15;
    }
    if (
      ATTACK_STATES.has(state) ||
      state === PlayerAnimState.HIT_REACTION ||
      state === PlayerAnimState.DYING
    ) {
      return this._combatTimeScale || 1.0;
    }
    return 1.0;
  }

  _selectGroundedState({ isMoving, hasInput = isMoving, isRunning = false, isSprinting }) {
    const speed = this._currentMoveSpeed;
    if (!hasInput && speed < 0.35) {
      return PlayerAnimState.IDLE;
    }

    const enterSprint = Math.max(this._walkSpeed + 1.4, this._sprintSpeed * 0.72);
    const exitSprint = enterSprint - 0.65;
    const enterRun = Math.max(this._walkSpeed + 0.9, this._runSpeed * 0.82);
    const exitRun = enterRun - 0.65;

    if (
      (isSprinting && speed >= enterSprint) ||
      (this.state === PlayerAnimState.SPRINT && speed >= exitSprint && isSprinting)
    ) {
      return PlayerAnimState.SPRINT;
    }

    if (
      speed >= enterRun ||
      (isRunning && speed >= 1.5) ||
      (this.state === PlayerAnimState.RUN && speed >= exitRun) ||
      (this.state === PlayerAnimState.SPRINT && speed >= exitRun)
    ) {
      return PlayerAnimState.RUN;
    }

    if (hasInput || speed >= 0.22) {
      return PlayerAnimState.WALK;
    }

    return PlayerAnimState.IDLE;
  }

  _updateStateMachine(
    delta,
    { isGrounded, isMoving, hasInput = isMoving, isRunning = false, isSprinting, velocityY, justLanded }
  ) {
    this._isCurrentlyGrounded = isGrounded;
    this._desiredGroundedState = this._selectGroundedState({
      isMoving,
      hasInput,
      isRunning,
      isSprinting,
    });

    // Highest priority: death holds terminal state without restarting or letting locomotion override it
    if (this.state === PlayerAnimState.DYING) {
      return;
    }

    // Second priority: hit reaction locks out locomotion until clip finishes (event or fallback)
    if (this.state === PlayerAnimState.HIT_REACTION) {
      if (this.getActionProgress(PlayerAnimState.HIT_REACTION) >= 0.98) {
        this.transitionTo(
          isGrounded ? this._desiredGroundedState : PlayerAnimState.FALL,
          0.16
        );
      }
      return;
    }

    // Third priority: active sword attacks override IDLE/WALK/RUN/SPRINT without bone fighting
    if (ATTACK_STATES.has(this.state)) {
      if (this.getActionProgress(this.state) >= 0.985) {
        this.transitionTo(
          isGrounded ? this._desiredGroundedState : PlayerAnimState.FALL,
          0.16
        );
      }
      return;
    }

    if (!isGrounded) {
      this._landElapsed = 0;
      const jumpAction = this.actions.get(PlayerAnimState.JUMP);
      const jumpFinished =
        this.state === PlayerAnimState.JUMP &&
        jumpAction &&
        jumpAction.time >= jumpAction.getClip().duration - 0.04;

      if (velocityY > -0.35 && this.state !== PlayerAnimState.FALL && !jumpFinished) {
        this.transitionTo(PlayerAnimState.JUMP, 0.06);
      } else {
        this.transitionTo(PlayerAnimState.FALL, 0.14);
      }
      return;
    }

    if (justLanded) {
      this.transitionTo(PlayerAnimState.LAND, 0.07);
      return;
    }

    if (this.state === PlayerAnimState.LAND) {
      this._landElapsed += delta;
      // Blend immediately back into movement when keys are held, or finish landing into IDLE when stopped
      if (hasInput && this._landElapsed >= LAND_MIN_IMPACT_SECONDS) {
        this.transitionTo(this._desiredGroundedState, 0.14);
      } else if (!hasInput && this._landElapsed >= LAND_MAX_RECOVERY_SECONDS) {
        this.transitionTo(this._desiredGroundedState, 0.18);
      }
      return;
    }

    // Grounded locomotion transitions (IDLE <-> WALK <-> RUN <-> SPRINT)
    const blend =
      this.state === PlayerAnimState.IDLE || this._desiredGroundedState === PlayerAnimState.IDLE
        ? 0.16
        : 0.14;

    this.transitionTo(this._desiredGroundedState, blend);
  }

  _bindMixerEvents() {
    this.mixer.addEventListener('finished', (event) => {
      if (event.action === this.actions.get(PlayerAnimState.LAND) && this.state === PlayerAnimState.LAND) {
        this.transitionTo(this._desiredGroundedState, 0.22);
      } else if (
        event.action === this.actions.get(PlayerAnimState.JUMP) &&
        this.state === PlayerAnimState.JUMP
      ) {
        this.transitionTo(PlayerAnimState.FALL, 0.14);
      } else if (
        event.action === this.actions.get(this.state) &&
        (ATTACK_STATES.has(this.state) || this.state === PlayerAnimState.HIT_REACTION)
      ) {
        const nextState = this._isCurrentlyGrounded
          ? this._desiredGroundedState
          : PlayerAnimState.FALL;
        this.transitionTo(nextState, 0.16);
      }
    });
  }

  _activateSoloAction(action, fadeInDuration) {
    for (const other of this.actions.values()) {
      if (other !== action) {
        other.stop();
      }
    }
    action.enabled = true;
    action.paused = false;
    action.setEffectiveWeight(1.0);
    action.reset();
    if (fadeInDuration > 0) {
      action.fadeIn(fadeInDuration);
    }
    action.play();
  }

  _stopConflictingActions(nextState, prevState) {
    for (const [state, action] of this.actions.entries()) {
      if (state !== nextState && state !== prevState && action.isRunning()) {
        action.stop();
      }
    }
  }

  _stopNonActiveActions() {
    for (const [state, action] of this.actions.entries()) {
      if (state !== this.state && action.isRunning()) {
        action.stop();
      }
    }
  }

  _collectBones() {
    this.modelRoot.traverse((node) => {
      if (node.isBone) {
        this._bones.set(node.name, node);
      }
    });
  }

  _applyNaturalIdleRestPose() {
    this.modelRoot.updateMatrixWorld(true);

    const modelQuat = new THREE.Quaternion();
    this.modelRoot.getWorldQuaternion(modelQuat);

    const charZ = new THREE.Vector3(0, 0, 1).applyQuaternion(modelQuat).normalize();
    const charX = new THREE.Vector3(1, 0, 0).applyQuaternion(modelQuat).normalize();

    const upperArmL = this._bones.get('upperarm_l');
    const upperArmR = this._bones.get('upperarm_r');
    const lowerArmL = this._bones.get('lowerarm_l');
    const lowerArmR = this._bones.get('lowerarm_r');

    rotateBoneWorldAxis(upperArmL, charZ, -1.18);
    rotateBoneWorldAxis(upperArmR, charZ, 1.18);
    rotateBoneWorldAxis(lowerArmL, charX, -0.22);
    rotateBoneWorldAxis(lowerArmR, charX, -0.22);

    for (const [name, bone] of this._bones.entries()) {
      this._restQuats.set(name, bone.quaternion.clone());
    }
  }
}
