import * as THREE from 'three';

export const EnemyAIState = Object.freeze({
  IDLE: 'IDLE',
  CHASE: 'CHASE',
  ATTACK: 'ATTACK',
  DEAD: 'DEAD',
});

/**
 * Finite-state AI driver for basic melee fantasy monsters.
 * Transitions cleanly between IDLE, CHASE, ATTACK, and DEAD states.
 */
export class EnemyAI {
  /**
   * @param {object} [config]
   */
  constructor(config = {}) {
    this.aggroRadius = config.aggroRadius ?? 11.5;
    this.leashRadius = config.leashRadius ?? 26.0;
    this.attackRange = config.attackRange ?? 2.35;
    this.strikeReach = config.strikeReach ?? 2.75;
    this.moveSpeed = config.moveSpeed ?? 3.35;

    this.windupDuration = config.windupDuration ?? 0.42;
    this.recoverDuration = config.recoverDuration ?? 0.88;
    this.attackCooldown = config.attackCooldown ?? 0.45;
    this.attackDamage = config.attackDamage ?? 14;

    this.state = EnemyAIState.IDLE;
    this.attackPhase = 'none'; // 'windup' | 'recover' | 'none'
    this.attackProgress = 0;

    this._phaseTimer = 0;
    this._attackCooldownTimer = 0;
    this._staggerTimer = 0;
    this._hasStruckThisSwing = false;
    this._attackSeq = 0;
    this._slideSign = Math.random() < 0.5 ? 1 : -1;
    this._blockedFrames = 0;
    this._toPlayer = new THREE.Vector3();
    this.lastDistanceToTarget = Infinity;
  }

  /**
   * Reset AI back to initial idle state.
   */
  reset() {
    this.state = EnemyAIState.IDLE;
    this.attackPhase = 'none';
    this.attackProgress = 0;
    this._phaseTimer = 0;
    this._attackCooldownTimer = 0;
    this._staggerTimer = 0;
    this._hasStruckThisSwing = false;
  }

  /**
   * Mark AI as defeated.
   */
  markDead() {
    this.state = EnemyAIState.DEAD;
    this.attackPhase = 'none';
    this.attackProgress = 0;
  }

  /**
   * Trigger a brief flinch when hit (does not interrupt an active windup late in swing).
   */
  triggerHitReaction() {
    if (this.state === EnemyAIState.DEAD) return;
    if (this.state === EnemyAIState.IDLE) {
      this.state = EnemyAIState.CHASE;
    }
    this._staggerTimer = 0.14;
  }

  /**
   * Advance AI state machine and movement for one frame.
   *
   * @param {number} delta
   * @param {object} context
   * @param {THREE.Vector3} context.enemyPos
   * @param {number} context.enemyYaw
   * @param {(nextYaw: number) => void} context.setYaw
   * @param {THREE.Vector3} context.spawnPos
   * @param {THREE.Vector3} context.playerPos
   * @param {boolean} context.playerAlive
   * @param {number} context.colliderRadius
   * @param {{ getGroundHeight: (x: number, z: number) => number, resolveCollision: (pos: THREE.Vector3, radius: number) => void }} context.world
   * @param {(payload: { attackId: string, damage: number, hitPosition: THREE.Vector3 }) => void} context.onStrike
   */
  update(delta, context) {
    if (this.state === EnemyAIState.DEAD) return;

    const {
      enemyPos,
      enemyYaw,
      setYaw,
      spawnPos,
      playerPos,
      playerAlive,
      colliderRadius,
      world,
      onStrike,
    } = context;

    if (this._staggerTimer > 0) {
      this._staggerTimer = Math.max(0, this._staggerTimer - delta);
    }
    if (this._attackCooldownTimer > 0 && this.state !== EnemyAIState.ATTACK) {
      this._attackCooldownTimer = Math.max(0, this._attackCooldownTimer - delta);
    }

    this._toPlayer.subVectors(playerPos, enemyPos);
    const flatDx = this._toPlayer.x;
    const flatDz = this._toPlayer.z;
    const distToPlayer = Math.hypot(flatDx, flatDz);
    this.lastDistanceToTarget = distToPlayer;

    // Lazy, per-frame memoized line-of-sight check so distant IDLE enemies never pay LOS cost
    let losCached = null;
    const getHasLos = () => {
      if (losCached === null) {
        losCached = !world.hasLineOfSight || world.hasLineOfSight(enemyPos, playerPos);
      }
      return losCached;
    };

    if (!playerAlive) {
      this.state = EnemyAIState.IDLE;
      this.attackPhase = 'none';
      this.attackProgress = 0;
      return;
    }

    if (this.state === EnemyAIState.IDLE) {
      if (distToPlayer <= this.aggroRadius && (distToPlayer <= 2.8 || getHasLos())) {
        this.state = EnemyAIState.CHASE;
      }
      return;
    }

    if (this.state === EnemyAIState.CHASE) {
      const distFromSpawn = Math.hypot(enemyPos.x - spawnPos.x, enemyPos.z - spawnPos.z);
      if (distFromSpawn > this.leashRadius && distToPlayer > this.aggroRadius) {
        this.state = EnemyAIState.IDLE;
        return;
      }

      if (distToPlayer > 0.001) {
        const targetYaw = Math.atan2(flatDx, flatDz);
        const turnAlpha = 1 - Math.exp(-8 * delta);
        const diff = Math.atan2(Math.sin(targetYaw - enemyYaw), Math.cos(targetYaw - enemyYaw));
        setYaw(enemyYaw + diff * turnAlpha);
      }

      const canSwing =
        this._attackCooldownTimer <= 0 && (!context.canBeginAttack || context.canBeginAttack());
      if (distToPlayer <= this.attackRange && canSwing && getHasLos()) {
        this._beginAttack();
        return;
      }

      const minApproach = getHasLos() ? this.attackRange * 0.75 : 0.45;
      if (this._staggerTimer <= 0 && distToPlayer > minApproach) {
        const inv = 1 / distToPlayer;
        const dirX = flatDx * inv;
        const dirZ = flatDz * inv;
        const step = Math.min(this.moveSpeed * delta, Math.max(0, distToPlayer - minApproach));
        if (step > 0) {
          const prevX = enemyPos.x;
          const prevZ = enemyPos.z;
          enemyPos.x += dirX * step;
          world.resolveCollision(enemyPos, colliderRadius);
          enemyPos.z += dirZ * step;
          world.resolveCollision(enemyPos, colliderRadius);

          // Corridor/pillar slide steer if wall blocks straight-line pursuit
          const moved = Math.hypot(enemyPos.x - prevX, enemyPos.z - prevZ);
          if (moved < step * 0.28) {
            this._blockedFrames += 1;
            if (this._blockedFrames > 18) {
              this._slideSign *= -1;
              this._blockedFrames = 0;
            }
            const sideStep = step * 0.85 * this._slideSign;
            enemyPos.x += -dirZ * sideStep;
            enemyPos.z += dirX * sideStep;
            world.resolveCollision(enemyPos, colliderRadius);
          } else {
            this._blockedFrames = 0;
          }
        }
      }

      enemyPos.y = world.getGroundHeight(enemyPos.x, enemyPos.z);
      return;
    }

    if (this.state === EnemyAIState.ATTACK) {
      if (distToPlayer > 0.001 && this.attackPhase === 'windup') {
        const targetYaw = Math.atan2(flatDx, flatDz);
        const diff = Math.atan2(Math.sin(targetYaw - enemyYaw), Math.cos(targetYaw - enemyYaw));
        setYaw(enemyYaw + diff * (1 - Math.exp(-10 * delta)));
      }

      this._phaseTimer += delta;

      if (this.attackPhase === 'windup') {
        this.attackProgress = Math.min(1, this._phaseTimer / this.windupDuration);
        if (this._phaseTimer >= this.windupDuration) {
          if (!this._hasStruckThisSwing) {
            this._hasStruckThisSwing = true;
            if (distToPlayer <= this.strikeReach && getHasLos()) {
              this._attackSeq += 1;
              onStrike({
                attackId: `enemy-strike-${this._attackSeq}`,
                damage: this.attackDamage,
                hitPosition: playerPos.clone(),
              });
            }
          }
          this.attackPhase = 'recover';
          this._phaseTimer = 0;
        }
      } else if (this.attackPhase === 'recover') {
        this.attackProgress = 1 - Math.min(1, this._phaseTimer / this.recoverDuration);
        if (this._phaseTimer >= this.recoverDuration) {
          this._attackCooldownTimer = this.attackCooldown;
          const canContinue =
            this._attackCooldownTimer <= 0 && (!context.canBeginAttack || context.canBeginAttack());
          if (distToPlayer <= this.attackRange && canContinue && getHasLos()) {
            this._beginAttack();
          } else {
            this.state = EnemyAIState.CHASE;
            this.attackPhase = 'none';
            this.attackProgress = 0;
          }
        }
      }
    }
  }

  _beginAttack() {
    this.state = EnemyAIState.ATTACK;
    this.attackPhase = 'windup';
    this.attackProgress = 0;
    this._phaseTimer = 0;
    this._hasStruckThisSwing = false;
  }
}
