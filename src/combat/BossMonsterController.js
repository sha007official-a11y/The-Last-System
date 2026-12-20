import * as THREE from 'three';
import { INVASION_LEADER_CONFIG } from '../data/bossCatalog.js';
import {
  enhanceForestBossMaterials,
  MonsterAnimState,
  MonsterAnimationController,
} from './MonsterAnimation.js';
import { bossAudio } from './BossAudioEffects.js';

export const BossState = Object.freeze({
  INTRO: 'INTRO',
  CHASE: 'CHASE',
  TELEGRAPH: 'TELEGRAPH',
  ACTIVE: 'ACTIVE',
  RECOVER: 'RECOVER',
  DEAD: 'DEAD',
});

/**
 * Dedicated Invasion Leader Boss Controller with:
 * - Short dramatic entrance (non-blocking)
 * - 4 telegraphed attacks (Heavy Strike, Ground Slam, Charge Attack, Special Energy Nova)
 * - Phase 1 (Normal) -> Phase 2 (Enraged at <= 50% HP) with visual aura & speed/pattern escalation
 * - Post-attack vulnerable recovery windows (1.35x bonus damage for Rusher punish hits)
 * - Single-trigger death & clean disposal
 */
export class BossMonsterController {
  /**
   * @param {object} options
   */
  constructor({
    id = INVASION_LEADER_CONFIG.id,
    model,
    animationClips = {},
    spawnPosition,
    scene,
    damageSystem,
    effects,
    world,
    cameraShake,
    onStateChange,
    onPhaseChange,
    onDefeated,
    config = INVASION_LEADER_CONFIG,
  }) {
    this.config = config;
    this.id = id;
    this.name = config.name;
    this.subtitle = config.subtitle;
    this.archetype = config.archetype;
    this.level = config.level;
    this.size = config.size;
    this.isBoss = true;
    this.isRequired = false; // Tracked separately via bossRequired / bossDefeated
    this.faction = 'hostile';
    this.isHostile = true;

    this.maxHealth = config.maxHealth;
    this.health = config.maxHealth;
    this.colliderRadius = config.colliderRadius;
    this.headBarOffset = config.healthBarHeight || 3.4;
    this.punishDamageMult = config.punishDamageMult;

    this.scene = scene;
    this.damageSystem = damageSystem;
    this.effects = effects;
    this.world = world;
    this.cameraShake = cameraShake;
    this._onStateChange = onStateChange;
    this._onPhaseChange = onPhaseChange;
    this._onDefeated = onDefeated;

    this.spawnPosition = spawnPosition.clone();
    this.root = new THREE.Group();
    this.root.name = `Boss_${id}`;
    this.root.position.copy(this.spawnPosition);
    this.root.position.y = this.world.getGroundHeight(this.spawnPosition.x, this.spawnPosition.z);

    this.model = model;
    this.animation = null;
    if (model) {
      this._styleBossMaterials(model);
      this.root.add(model);
      if (animationClips && Object.keys(animationClips).length > 0) {
        this.animation = new MonsterAnimationController(model, animationClips);
      }
    }

    this._bossRing = null;
    this._enrageHalo = null;
    this._auraLight = null;
    this._rimLight = null;
    this._chargeSphere = null;
    this._createBossAuras();

    this.state = BossState.INTRO;
    this.phase = 1;
    this.isEnraged = false;
    this.currentAttackId = null;
    this.currentAttackLabel = '';

    this._stateTimer = config.introDuration;
    this._phaseDuration = config.introDuration;
    this._attackCooldowns = {
      heavyStrike: 0.4,
      groundSlam: 2.2,
      chargeAttack: 3.0,
      energyNova: 4.2,
    };
    this._attackSeq = 0;
    this._hitTargetIds = new Set();
    this._hasStruck = false;
    this._chargeDir = new THREE.Vector3(0, 0, 1);

    this._hitFlashTimer = 0;
    this._deathCleanupTimer = -1;
    this._defeatHandled = false;
    this._disposed = false;
    this._footstepTimer = 0;
    this._footstepSide = 1;

    // Active procedural ground telegraphs, expanding shockwaves, & boss orbs
    this._telegraphGroup = null;
    this._telegraphFill = null;
    this._activeShockwaves = [];
    this._activeOrbs = [];

    this._tmpDir = new THREE.Vector3();
    this._tmpProbe = new THREE.Vector3();
    this._orbGeo = new THREE.SphereGeometry(0.32, 10, 8);
    this._orbMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._orbAuraMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.scene.add(this.root);

    // Dramatic entrance roar & shockwave
    this.animation?.playState?.(MonsterAnimState.BOSS_ROAR, {
      fadeDuration: 0.08,
      timeScale: 0.85,
      forceRestart: true,
    });
    this.effects?.spawnHitParticles?.(
      { x: this.root.position.x, y: this.root.position.y + 1.6, z: this.root.position.z },
      0xa855f7,
      36
    );
    this._spawnVisualRing(this.root.position, 6.2, 0xc084fc, 0.55);
    bossAudio.playEntrance();
    this.cameraShake?.(0.32);
  }

  get isAlive() {
    return !this._disposed && this.health > 0 && this.state !== BossState.DEAD;
  }

  get isFinishedCleanup() {
    return this._disposed || (this.state === BossState.DEAD && this._deathCleanupTimer === 0);
  }

  get position() {
    return this.root.position;
  }

  /**
   * True when the boss is in a post-attack recovery window (vulnerable to Hero punish hits).
   */
  isVulnerableWindow() {
    return this.isAlive && this.state === BossState.RECOVER;
  }

  _styleBossMaterials(model) {
    const isDungeonBoss = this.config?.materialVariant === 'dungeonBoss';
    const isForestBoss = this.config?.materialVariant === 'forestBoss';
    const isTempleBoss = this.config?.materialVariant === 'templeBoss';
    const isFortressKing = this.config?.materialVariant === 'fortressKing';
    model.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      node.castShadow = true;
      node.receiveShadow = true;

      const cloned = Array.isArray(node.material)
        ? node.material.map((m) => m.clone())
        : node.material.clone();
      node.material = cloned;

      const list = Array.isArray(cloned) ? cloned : [cloned];
      for (const m of list) {
        if (!m) continue;
        if (m.name?.startsWith('King')) {
          m.userData._origColor = m.color?.clone();
          m.userData._origEmissive = m.emissive?.clone();
          m.userData._origEmissiveInt = m.emissiveIntensity;
          continue;
        }
        // Preserve original baseColor/normal/ORM PBR textures cleanly without blackening the mesh
        if (m.vertexColors) {
          m.vertexColors = false;
        }
        if (m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
          m.map.colorSpace = THREE.SRGBColorSpace;
          m.map.needsUpdate = true;
        }
        if (m.emissiveMap && m.emissiveMap.colorSpace !== THREE.SRGBColorSpace) {
          m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
          m.emissiveMap.needsUpdate = true;
        }
        if (m.normalScale) {
          m.normalScale.set(1.22, 1.22);
        }
        if (m.color) {
          m.color.setHex(
            isFortressKing
              ? 0xffffff
              : isDungeonBoss
                ? 0xd8c6cf
                : isTempleBoss
                  ? 0xd2d8eb
                  : 0xffffff
          );
          m.userData._origColor = m.color.clone();
        }
        if (m.emissive) {
          if (isFortressKing) {
            m.emissive.setHex(m.emissiveMap ? 0xff7a2e : 0x3b170e);
            m.emissiveIntensity = m.emissiveMap ? 1.15 : 0.35;
          } else if (isForestBoss) {
            m.emissive.setHex(0xb45309);
            m.emissiveIntensity = 0.18;
          } else if (isTempleBoss) {
            m.emissive.setHex(0x6366f1);
            m.emissiveIntensity = 0.28;
          } else {
            m.emissive.setHex(isDungeonBoss ? 0xf43f5e : 0xc084fc);
            m.emissiveIntensity = isDungeonBoss ? 1.9 : 1.65;
          }
          m.userData._origEmissive = m.emissive.clone();
          m.userData._origEmissiveInt = m.emissiveIntensity;
        }
        if (isForestBoss) {
          m.roughness = 0.88;
          m.metalness = 0.14;
        } else {
          m.roughness = Math.min(1, Math.max(0.45, (m.roughness ?? 0.72) * (isDungeonBoss ? 0.86 : 0.92)));
          m.metalness = Math.min(0.45, Math.max(0.18, (m.metalness ?? 0.2)));
        }
        m.envMapIntensity = Math.max(m.envMapIntensity ?? 1.0, isForestBoss ? 1.25 : 1.5);
        m.transparent = false;
        m.opacity = 1;
        m.needsUpdate = true;
      }
    });

    if (isForestBoss) {
      enhanceForestBossMaterials(model);
    }
  }

  _createBossAuras() {
    const isForestBoss = this.config?.materialVariant === 'forestBoss';
    const isDungeonBoss = this.config?.materialVariant === 'dungeonBoss';
    const isTempleBoss = this.config?.materialVariant === 'templeBoss';
    const isFortressKing = this.config?.materialVariant === 'fortressKing';
    const isColossal = Boolean(this.config?.isColossal);
    const ringGeo = isColossal
      ? new THREE.RingGeometry(2.45, 3.05, 44)
      : new THREE.RingGeometry(1.15, 1.42, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: isFortressKing
        ? 0xa855f7
        : isForestBoss
          ? 0xd97706
          : isTempleBoss
            ? 0x60a5fa
            : 0xa855f7,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isColossal ? 0.68 : 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._bossRing = new THREE.Mesh(ringGeo, ringMat);
    this._bossRing.rotation.x = -Math.PI / 2;
    this._bossRing.position.y = 0.05;
    this.root.add(this._bossRing);

    const haloGeo = isColossal
      ? new THREE.TorusGeometry(2.25, 0.09, 10, 40)
      : new THREE.TorusGeometry(1.25, 0.055, 8, 36);
    const haloMat = new THREE.MeshBasicMaterial({
      color: isTempleBoss ? 0x818cf8 : isColossal ? 0xc084fc : 0xf43f5e,
      transparent: true,
      opacity: isTempleBoss || isColossal ? 0.58 : 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._enrageHalo = new THREE.Mesh(haloGeo, haloMat);
    this._enrageHalo.position.y = isColossal ? 5.35 : isTempleBoss ? 2.55 : 1.65;
    this._enrageHalo.visible = isTempleBoss || isColossal;
    this.root.add(this._enrageHalo);

    this._auraLight = new THREE.PointLight(
      isForestBoss ? 0xf59e0b : isDungeonBoss ? 0xe9d5ff : isTempleBoss ? 0x93c5fd : 0xc084fc,
      isColossal ? 24 : isForestBoss ? 15 : isDungeonBoss ? 22 : 18,
      isColossal ? 30 : 18,
      1.3
    );
    this._auraLight.position.set(0, isColossal ? 5.4 : 3.3, isColossal ? 3.8 : 2.5);
    this.root.add(this._auraLight);

    this._rimLight = new THREE.PointLight(
      isForestBoss ? 0xea580c : isDungeonBoss ? 0xf43f5e : isTempleBoss ? 0x7c3aed : 0xf43f5e,
      isColossal ? 16 : isForestBoss ? 8 : 11,
      isColossal ? 24 : 14,
      1.4
    );
    this._rimLight.position.set(0, isColossal ? 4.8 : 2.9, isColossal ? -3.4 : -2.1);
    this.root.add(this._rimLight);

    const sphereGeo = new THREE.SphereGeometry(isColossal ? 0.85 : 0.45, 12, 10);
    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._chargeSphere = new THREE.Mesh(sphereGeo, sphereMat);
    this._chargeSphere.position.set(0, isColossal ? 3.85 : 2.15, isColossal ? 2.2 : 1.15);
    this._chargeSphere.visible = false;
    this.root.add(this._chargeSphere);
  }

  /**
   * Apply incoming damage cleanly with hit flash, Phase 2 transition at 50% HP, and single defeat event.
   */
  takeDamage(amount) {
    if (!this.isAlive) return { applied: 0, defeated: false };

    const applied = Math.min(this.health, Math.max(0, Math.round(amount)));
    this.health = Math.max(0, this.health - applied);
    this._hitFlashTimer = 0.14;
    this._setHitFlash(true);

    // Trigger Phase 2 Enraged cleanly at <= 50% HP
    if (!this.isEnraged && this.health > 0 && this.health <= this.maxHealth * this.config.enrageThreshold) {
      this._enterEnragedPhase();
    }

    if (this.health <= 0) {
      this._handleDeath();
      return { applied, defeated: true };
    }

    if (
      this.state === BossState.CHASE ||
      (this.state === BossState.RECOVER && (this.animation?._actionHoldTimer ?? 0) <= 0)
    ) {
      this.animation?.playHitReaction?.();
    }
    this._notify();
    return { applied, defeated: false };
  }

  _enterEnragedPhase() {
    this.isEnraged = true;
    this.phase = 2;

    // Update eye emissive & aura lighting into crimson-violet enraged look while keeping skin visible
    if (this.model?.userData?._kingRuneMat) {
      const rm = this.model.userData._kingRuneMat;
      rm.color.setHex(0xfda4af);
      rm.emissive.setHex(0xe11d48);
      rm.emissiveIntensity = 2.6;
      rm.userData._origColor = rm.color.clone();
      rm.userData._origEmissive = rm.emissive.clone();
      rm.userData._origEmissiveInt = rm.emissiveIntensity;
    }
    if (this.model) {
      this.model.traverse((node) => {
        if (!node.isMesh || !node.material) return;
        const list = Array.isArray(node.material) ? node.material : [node.material];
        for (const m of list) {
          if (!m || m.name?.startsWith('King')) continue;
          if (m.color) {
            m.color.setHex(0xffecee);
            m.userData._origColor = m.color.clone();
          }
          if (m.emissive) {
            m.emissive.setHex(0xf43f5e);
            m.emissiveIntensity =
              this.config?.materialVariant === 'forestBoss' ||
              this.config?.materialVariant === 'templeBoss' ||
              this.config?.materialVariant === 'fortressKing'
                ? 1.1
                : 2.0;
            m.userData._origEmissive = m.emissive.clone();
            m.userData._origEmissiveInt = m.emissiveIntensity;
          }
        }
      });
    }

    if (this._bossRing?.material) {
      this._bossRing.material.color.setHex(0xf43f5e);
      this._bossRing.material.opacity = 0.78;
    }
    if (this._enrageHalo) {
      this._enrageHalo.visible = true;
      this._enrageHalo.material.color.setHex(0xf43f5e);
      this._enrageHalo.material.opacity = 0.85;
    }
    if (this._auraLight) {
      this._auraLight.color.setHex(0xfb7185);
      this._auraLight.intensity = 24;
    }

    this.effects?.spawnHitParticles?.(
      { x: this.root.position.x, y: this.root.position.y + 1.8, z: this.root.position.z },
      0xf43f5e,
      44
    );
    this._spawnVisualRing(this.root.position, 8.5, 0xf43f5e, 0.55);
    bossAudio.playEnrage();
    this.cameraShake?.(0.35);
    if (this.state === BossState.CHASE || this.state === BossState.RECOVER) {
      this.animation?.playState?.(MonsterAnimState.BOSS_ROAR, {
        fadeDuration: 0.1,
        timeScale: 1.15,
        forceRestart: true,
        holdDuration: 0.65,
      });
    }
    this._onPhaseChange?.(2, this);
    this._notify();
  }

  _handleDeath() {
    if (this._defeatHandled) return;
    this._defeatHandled = true;
    this.state = BossState.DEAD;
    this.currentAttackId = null;
    this.currentAttackLabel = '';
    this._hitFlashTimer = 0;
    this._setHitFlash(false);
    this._clearTelegraph();
    if (this._chargeSphere) this._chargeSphere.visible = false;
    for (const orb of this._activeOrbs) {
      this.scene.remove(orb.group);
    }
    this._activeOrbs.length = 0;
    if (this._bossRing) this._bossRing.visible = false;
    if (this._enrageHalo) this._enrageHalo.visible = false;

    this.effects?.spawnDefeatEffect?.(this.root.position);
    this.effects?.spawnHitParticles?.(
      { x: this.root.position.x, y: this.root.position.y + 1.4, z: this.root.position.z },
      0x9333ea,
      40
    );
    this._spawnVisualRing(this.root.position, 9.5, 0xc084fc, 0.65);
    bossAudio.playDefeat();
    this.cameraShake?.(0.4);

    if (this.animation) {
      this.animation.playDeath();
      this._deathCleanupTimer = Math.min(2.2, Math.max(1.3, this.animation.getDeathDuration()));
    } else {
      this.root.visible = false;
      this._deathCleanupTimer = 0;
    }

    this._notify();
    this._onDefeated?.(this);
  }

  /**
   * Main per-frame update: handles intro, chase, 4 telegraphed attacks, shockwaves, orbs, and death.
   */
  update(delta, playerTarget) {
    if (this._disposed) return;
    const dt = Math.min(delta, 0.05);

    if (this._hitFlashTimer > 0) {
      this._hitFlashTimer = Math.max(0, this._hitFlashTimer - dt);
      if (this._hitFlashTimer <= 0) {
        this._setHitFlash(false);
      }
    }

    if (this._bossRing) {
      this._bossRing.rotation.z += dt * (this.isEnraged ? 1.8 : 0.75);
    }
    if (this._enrageHalo?.visible) {
      this._enrageHalo.rotation.x += dt * 1.9;
      this._enrageHalo.rotation.y += dt * 2.4;
    }

    this._updateShockwaves(dt, playerTarget);
    this._updateOrbs(dt, playerTarget);

    if (this.state === BossState.DEAD) {
      if (this.animation && this._deathCleanupTimer > 0) {
        this.animation.update(dt, MonsterAnimState.DEAD);
        this._deathCleanupTimer = Math.max(0, this._deathCleanupTimer - dt);
        if (this._deathCleanupTimer === 0) {
          this.effects?.spawnHitParticles?.(
            { x: this.root.position.x, y: this.root.position.y + 1.2, z: this.root.position.z },
            0xf43f5e,
            32
          );
          this.root.visible = false;
        }
      }
      return;
    }

    for (const key of Object.keys(this._attackCooldowns)) {
      if (this._attackCooldowns[key] > 0) {
        this._attackCooldowns[key] = Math.max(0, this._attackCooldowns[key] - dt);
      }
    }

    const chosenTarget = this._pickTarget(playerTarget);
    const playerPos = chosenTarget?.position || this.root.position;
    const playerAlive = Boolean(chosenTarget?.isAlive);
    const dx = playerPos.x - this.root.position.x;
    const dz = playerPos.z - this.root.position.z;
    const dist = Math.hypot(dx, dz);

    // Phase state machine
    if (this.state === BossState.INTRO) {
      if (dist > 0.05) {
        this._turnToward(Math.atan2(dx, dz), dt, 6.0);
      }
      this.animation?.mixer?.update(dt);
      this._stateTimer -= dt;
      if (this._stateTimer <= 0) {
        this.state = BossState.CHASE;
        this._notify();
      }
      return;
    }

    if (this.state === BossState.CHASE) {
      if (!playerAlive) {
        this.animation?.update(dt, MonsterAnimState.IDLE);
        return;
      }

      if (dist > 0.05) {
        this._turnToward(Math.atan2(dx, dz), dt, 8.5);
      }

      // Evaluate whether any of the 4 attacks should trigger
      const nextAtk = this._chooseNextAttack(dist);
      if (nextAtk) {
        this._beginTelegraph(nextAtk, chosenTarget);
        return;
      }

      const speedMult = this.isEnraged ? this.config.phase2SpeedMult : 1.0;
      const moveSpeed = this.config.moveSpeed * speedMult;
      const stopDist = this.config.attacks.heavyStrike.triggerRange * 0.72;
      let isAdvancing = false;
      if (dist > stopDist && dist > 0.05) {
        const inv = 1 / dist;
        const step = Math.min(moveSpeed * dt, dist - stopDist);
        if (step > 0) {
          isAdvancing = true;
          this.root.position.x += dx * inv * step;
          this.world.resolveCollision(this.root.position, this.colliderRadius);
          this.root.position.z += dz * inv * step;
          this.world.resolveCollision(this.root.position, this.colliderRadius);
        }
      }
      this.root.position.y = this.world.getGroundHeight(this.root.position.x, this.root.position.z);

      // Heavy ground-impact footsteps for colossal giant movement
      if (this.config?.isColossal && isAdvancing) {
        this._footstepTimer -= dt;
        if (this._footstepTimer <= 0) {
          this._footstepTimer = (this.config.footstepInterval || 0.62) * (this.isEnraged ? 0.82 : 1.0);
          this._footstepSide *= -1;
          const sideX = Math.cos(this.root.rotation.y) * this._footstepSide * 1.1;
          const sideZ = -Math.sin(this.root.rotation.y) * this._footstepSide * 1.1;
          const fx = this.root.position.x + sideX;
          const fz = this.root.position.z + sideZ;
          const fy = this.world.getGroundHeight(fx, fz);
          this.effects?.spawnHitParticles?.({ x: fx, y: fy + 0.25, z: fz }, 0xa855f7, 10);
          this._spawnVisualRing(
            new THREE.Vector3(fx, fy, fz),
            2.8,
            this.isEnraged ? 0xf43f5e : 0x9333ea,
            0.34
          );
          bossAudio.playFootstep?.();
          this.cameraShake?.(0.11);
        }
      }

      const useForestWalk =
        this.config?.materialVariant === 'forestBoss' &&
        this.animation?.actions?.has(MonsterAnimState.WALK) &&
        !this.isEnraged &&
        dist <= 9.5;
      this.animation?.update(dt, MonsterAnimState.CHASE, {
        useWalk: useForestWalk,
        timeScale: this.config?.isColossal ? (this.isEnraged ? 0.94 : 0.78) : 1.05,
      });
      return;
    }

    if (this.state === BossState.TELEGRAPH) {
      this._stateTimer -= dt;
      const progress = Math.min(1, 1 - this._stateTimer / Math.max(0.05, this._phaseDuration));

      // Heavy strike & energy nova track slightly during early windup; Charge & Slam lock direction
      if (
        (this.currentAttackId === 'heavyStrike' || this.currentAttackId === 'energyNova') &&
        progress < 0.75 &&
        dist > 0.05
      ) {
        this._turnToward(Math.atan2(dx, dz), dt, 7.5);
      }

      this._updateTelegraphVisual(progress);
      this.animation?.mixer?.update(dt);

      if (this._stateTimer <= 0) {
        this._executeAttack(playerTarget);
      }
      return;
    }

    if (this.state === BossState.ACTIVE) {
      this._stepActiveAttack(dt, playerTarget);
      this.animation?.mixer?.update(dt);
      return;
    }

    if (this.state === BossState.RECOVER) {
      this._stateTimer -= dt;
      this.animation?.update(dt, MonsterAnimState.IDLE);
      if (this._stateTimer <= 0) {
        this.state = BossState.CHASE;
        this.currentAttackId = null;
        this.currentAttackLabel = '';
        this._notify();
      }
    }
  }

  _chooseNextAttack(dist) {
    const atk = this.config.attacks;
    if (this._attackCooldowns.groundSlam <= 0 && dist <= atk.groundSlam.triggerRange) {
      return atk.groundSlam;
    }
    if (
      this._attackCooldowns.chargeAttack <= 0 &&
      dist >= atk.chargeAttack.minRange &&
      dist <= atk.chargeAttack.maxRange
    ) {
      return atk.chargeAttack;
    }
    if (
      this._attackCooldowns.energyNova <= 0 &&
      dist >= atk.energyNova.minRange &&
      dist <= atk.energyNova.maxRange
    ) {
      return atk.energyNova;
    }
    if (this._attackCooldowns.heavyStrike <= 0 && dist <= atk.heavyStrike.triggerRange) {
      return atk.heavyStrike;
    }
    return null;
  }

  _beginTelegraph(atkSpec, target) {
    this.state = BossState.TELEGRAPH;
    this.currentAttackId = atkSpec.id;
    this.currentAttackLabel = atkSpec.label;
    this._phaseDuration = atkSpec.windupDuration * (this.isEnraged ? 0.88 : 1.0);
    this._stateTimer = this._phaseDuration;
    this._hitTargetIds.clear();
    this._hasStruck = false;

    const targetPos = target?.position || this.root.position;
    const dx = targetPos.x - this.root.position.x;
    const dz = targetPos.z - this.root.position.z;
    if (Math.hypot(dx, dz) > 0.05) {
      const yaw = Math.atan2(dx, dz);
      this.root.rotation.y = yaw;
      this._chargeDir.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
    }

    if (atkSpec.id === 'heavyStrike') {
      this._meleeSwingCount = (this._meleeSwingCount || 0) + 1;
      const useBasicMelee =
        this.config?.materialVariant === 'forestBoss' &&
        this.animation?.actions?.has(MonsterAnimState.ATTACK) &&
        this._meleeSwingCount % 2 === 1;
      if (useBasicMelee) {
        this.animation?.playState?.(MonsterAnimState.ATTACK, {
          fadeDuration: 0.1,
          timeScale: 0.95,
          forceRestart: true,
          holdDuration: 0.28,
        });
      } else {
        this.animation?.playState?.(MonsterAnimState.BOSS_HEAVY, {
          fadeDuration: 0.1,
          timeScale: this.config?.materialVariant === 'forestBoss' ? 1.15 : 0.72,
          forceRestart: true,
          holdDuration: this.config?.materialVariant === 'forestBoss' ? 0.42 : 0,
        });
      }
      this._createSectorTelegraph(atkSpec.strikeReach, Math.PI * 0.65, 0xf43f5e);
    } else if (atkSpec.id === 'groundSlam') {
      this.animation?.playState?.(MonsterAnimState.BOSS_SLAM, {
        fadeDuration: 0.1,
        timeScale: this.config?.materialVariant === 'forestBoss' ? 0.85 : 0.58,
        forceRestart: true,
        holdDuration: this.config?.materialVariant === 'forestBoss' ? 0.45 : 0,
      });
      const r = this.isEnraged ? atkSpec.phase2MaxRadius : atkSpec.maxRadius;
      this._createCircleTelegraph(r, 0xf43f5e);
    } else if (atkSpec.id === 'chargeAttack') {
      this.animation?.playState?.(MonsterAnimState.BOSS_ROAR, {
        fadeDuration: 0.1,
        timeScale: 1.0,
        forceRestart: true,
      });
      const spd = this.isEnraged ? atkSpec.phase2ChargeSpeed : atkSpec.chargeSpeed;
      this._createLaneTelegraph(atkSpec.hitRadius * 2.1, spd * atkSpec.chargeDuration, 0xf97316);
    } else if (atkSpec.id === 'energyNova') {
      const useCastTelegraph =
        this.config?.materialVariant === 'forestBoss' &&
        this.animation?.actions?.has(MonsterAnimState.BOSS_CAST);
      this.animation?.playState?.(
        useCastTelegraph ? MonsterAnimState.BOSS_CAST : MonsterAnimState.BOSS_ROAR,
        {
          fadeDuration: 0.1,
          timeScale: useCastTelegraph ? 0.78 : 0.9,
          forceRestart: true,
          holdDuration: useCastTelegraph ? 0.35 : 0,
        }
      );
      if (this._chargeSphere) {
        this._chargeSphere.visible = true;
        this._chargeSphere.scale.setScalar(0.4);
      }
      this._createCircleTelegraph(3.2, 0xc084fc);
    }

    this._notify();
  }

  _executeAttack(playerTarget) {
    this._clearTelegraph();
    if (this._chargeSphere) this._chargeSphere.visible = false;

    const atkSpec = this.config.attacks[this.currentAttackId];
    if (!atkSpec) {
      this.state = BossState.CHASE;
      return;
    }

    this._attackSeq += 1;
    const cd = this.isEnraged ? atkSpec.phase2Cooldown : atkSpec.cooldown;
    this._attackCooldowns[atkSpec.id] = cd;

    if (atkSpec.id === 'heavyStrike') {
      bossAudio.playHeavyStrike();
      this.effects?.spawnSlashArc?.({
        position: this.root.position,
        yaw: this.root.rotation.y,
        comboStep: 3,
        swordStage: this.isEnraged ? 5 : 4,
      });
      if (this.config?.isColossal) {
        const fx = Math.sin(this.root.rotation.y);
        const fz = Math.cos(this.root.rotation.y);
        const impactPos = new THREE.Vector3(
          this.root.position.x + fx * 3.6,
          this.root.position.y,
          this.root.position.z + fz * 3.6
        );
        this._spawnVisualRing(impactPos, 5.2, this.isEnraged ? 0xf43f5e : 0xc084fc, 0.42);
        this.effects?.spawnHitParticles?.(
          { x: impactPos.x, y: impactPos.y + 0.5, z: impactPos.z },
          this.isEnraged ? 0xf43f5e : 0xa855f7,
          24
        );
        this.cameraShake?.(0.28);
      }
      this._applyMeleeArcDamage(atkSpec, playerTarget);
      this._enterRecover(atkSpec.recoverDuration);
      return;
    }

    if (atkSpec.id === 'groundSlam') {
      bossAudio.playGroundSlam();
      this.cameraShake?.(this.config?.isColossal ? 0.55 : 0.36);
      const maxRadius = this.isEnraged ? atkSpec.phase2MaxRadius : atkSpec.maxRadius;
      const dmg = this.isEnraged ? atkSpec.phase2Damage : atkSpec.damage;
      this.effects?.spawnHitParticles?.(
        { x: this.root.position.x, y: this.root.position.y + 0.5, z: this.root.position.z },
        this.isEnraged ? 0xf43f5e : 0xa855f7,
        34
      );
      this._spawnExpandingShockwave({
        origin: this.root.position.clone(),
        maxRadius,
        speed: atkSpec.ringSpeed,
        jumpSafeHeight: atkSpec.jumpSafeHeight,
        damage: dmg,
        attackId: `boss-slam-${this._attackSeq}`,
      });
      this._enterRecover(atkSpec.recoverDuration);
      return;
    }

    if (atkSpec.id === 'chargeAttack') {
      bossAudio.playCharge();
      this.state = BossState.ACTIVE;
      this._stateTimer = atkSpec.chargeDuration;
      this._phaseDuration = atkSpec.chargeDuration;
      this.animation?.playState?.(MonsterAnimState.BOSS_CHARGE, {
        fadeDuration: 0.08,
        timeScale: 1.3,
        forceRestart: true,
      });
      this._notify();
      return;
    }

    if (atkSpec.id === 'energyNova') {
      bossAudio.playEnergyNova();
      if (this.config?.materialVariant !== 'forestBoss') {
        this.animation?.playState?.(MonsterAnimState.BOSS_CAST, {
          fadeDuration: 0.08,
          timeScale: 1.15,
          forceRestart: true,
        });
      }
      this._fireEnergyNovaFan(atkSpec);
      this._enterRecover(atkSpec.recoverDuration);
    }
  }

  _stepActiveAttack(dt, playerTarget) {
    if (this.currentAttackId !== 'chargeAttack') {
      this._enterRecover(0.9);
      return;
    }

    const atkSpec = this.config.attacks.chargeAttack;
    const speed = this.isEnraged ? atkSpec.phase2ChargeSpeed : atkSpec.chargeSpeed;
    const prevX = this.root.position.x;
    const prevZ = this.root.position.z;

    this.root.position.x += this._chargeDir.x * speed * dt;
    this.world.resolveCollision(this.root.position, this.colliderRadius);
    this.root.position.z += this._chargeDir.z * speed * dt;
    this.world.resolveCollision(this.root.position, this.colliderRadius);
    this.root.position.y = this.world.getGroundHeight(this.root.position.x, this.root.position.z);

    // Check collision against living party targets once per charge
    const dmg = this.isEnraged ? atkSpec.phase2Damage : atkSpec.damage;
    const targets = this._getValidPartyTargets(playerTarget);
    for (const target of targets) {
      if (this._hitTargetIds.has(target.targetId)) continue;
      const dist = Math.hypot(
        target.position.x - this.root.position.x,
        target.position.z - this.root.position.z
      );
      if (dist <= atkSpec.hitRadius) {
        this._hitTargetIds.add(target.targetId);
        const res = this.damageSystem.applyDamage({
          attackId: `boss-charge-${this._attackSeq}`,
          attackerId: this.id,
          targetId: target.targetId,
          amount: dmg,
          isStrongHit: true,
          hitPosition: {
            x: target.position.x,
            y: target.position.y + 1.0,
            z: target.position.z,
          },
          target: target.targetInterface,
        });
        if (res.applied > 0 && target.targetId === 'player') {
          this.cameraShake?.(0.32);
        }
      }
    }

    // Stop early if blocked solidly by an obstacle/wall
    const moved = Math.hypot(this.root.position.x - prevX, this.root.position.z - prevZ);
    this._stateTimer -= dt;
    if (this._stateTimer <= 0 || moved < speed * dt * 0.15) {
      if (moved < speed * dt * 0.15) {
        this.cameraShake?.(0.22);
        this.effects?.spawnHitParticles?.(
          { x: this.root.position.x, y: this.root.position.y + 1.2, z: this.root.position.z },
          0xf97316,
          18
        );
      }
      this._enterRecover(atkSpec.recoverDuration);
    }
  }

  _enterRecover(duration) {
    this.state = BossState.RECOVER;
    this._stateTimer = duration * (this.isEnraged ? 0.88 : 1.0);
    this._phaseDuration = this._stateTimer;
    this._notify();
  }

  _applyMeleeArcDamage(atkSpec, playerTarget) {
    const dmg = this.isEnraged ? atkSpec.phase2Damage : atkSpec.damage;
    const fx = Math.sin(this.root.rotation.y);
    const fz = Math.cos(this.root.rotation.y);

    for (const target of this._getValidPartyTargets(playerTarget)) {
      if (this._hitTargetIds.has(target.targetId)) continue;
      const dx = target.position.x - this.root.position.x;
      const dz = target.position.z - this.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > atkSpec.strikeReach) continue;

      const inCone = dist <= 1.65 || ((dx / dist) * fx + (dz / dist) * fz >= atkSpec.coneMinDot);
      if (!inCone) continue;

      if (
        typeof this.world?.hasLineOfSight === 'function' &&
        !this.world.hasLineOfSight(this.root.position, target.position)
      ) {
        continue;
      }

      this._hitTargetIds.add(target.targetId);
      this.damageSystem.applyDamage({
        attackId: `boss-heavy-${this._attackSeq}`,
        attackerId: this.id,
        targetId: target.targetId,
        amount: dmg,
        isStrongHit: true,
        hitPosition: {
          x: target.position.x,
          y: target.position.y + 1.0,
          z: target.position.z,
        },
        target: target.targetInterface,
      });
    }
  }

  _fireEnergyNovaFan(atkSpec) {
    const count = this.isEnraged ? atkSpec.phase2OrbCount : atkSpec.orbCount;
    const spread = this.isEnraged ? atkSpec.phase2SpreadRadians : atkSpec.spreadRadians;
    const speed = this.isEnraged ? atkSpec.phase2OrbSpeed : atkSpec.orbSpeed;
    const dmg = this.isEnraged ? atkSpec.phase2Damage : atkSpec.damage;
    const baseYaw = this.root.rotation.y;

    for (let i = 0; i < count; i++) {
      const frac = count > 1 ? i / (count - 1) - 0.5 : 0;
      const angle = baseYaw + frac * spread;
      const dir = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)).normalize();
      const origin = new THREE.Vector3(
        this.root.position.x + dir.x * 1.4,
        this.root.position.y + 1.45,
        this.root.position.z + dir.z * 1.4
      );

      const group = new THREE.Group();
      group.position.copy(origin);
      const core = new THREE.Mesh(this._orbGeo, this._orbMat);
      const aura = new THREE.Mesh(this._orbGeo, this._orbAuraMat);
      aura.scale.setScalar(1.75);
      group.add(core, aura);
      this.scene.add(group);

      this._activeOrbs.push({
        id: `boss-orb-${this._attackSeq}-${i}`,
        group,
        dir,
        speed,
        traveled: 0,
        maxRange: atkSpec.orbMaxRange,
        hitRadius: atkSpec.orbHitRadius,
        damage: dmg,
      });
    }
  }

  _spawnExpandingShockwave({ origin, maxRadius, speed, jumpSafeHeight, damage, attackId }) {
    const ringGeo = new THREE.RingGeometry(0.65, 1.05, 42);
    const ringMat = new THREE.MeshBasicMaterial({
      color: this.isEnraged ? 0xf43f5e : 0xc084fc,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(ringGeo, ringMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(origin.x, origin.y + 0.14, origin.z);
    this.scene.add(mesh);

    this._activeShockwaves.push({
      mesh,
      geometry: ringGeo,
      material: ringMat,
      origin: origin.clone(),
      radius: 1.0,
      maxRadius,
      speed,
      jumpSafeHeight,
      damage,
      attackId,
      hitIds: new Set(),
    });
  }

  _updateShockwaves(dt, playerTarget) {
    const targets = this._getValidPartyTargets(playerTarget);
    for (let i = this._activeShockwaves.length - 1; i >= 0; i--) {
      const sw = this._activeShockwaves[i];
      const prevRadius = sw.radius;
      sw.radius += sw.speed * dt;
      sw.mesh.scale.setScalar(sw.radius);
      const life = Math.min(1, sw.radius / sw.maxRadius);
      sw.material.opacity = Math.max(0, 0.92 * (1 - life));

      // Check shockwave band [prevRadius - 0.9, sw.radius + 0.5] so player can jump or dodge cleanly
      for (const target of targets) {
        if (sw.hitIds.has(target.targetId)) continue;
        const dx = target.position.x - sw.origin.x;
        const dz = target.position.z - sw.origin.z;
        const dist = Math.hypot(dx, dz);
        if (dist >= prevRadius - 0.9 && dist <= sw.radius + 0.5) {
          const groundY = this.world.getGroundHeight(target.position.x, target.position.z);
          if (target.position.y - groundY >= sw.jumpSafeHeight) {
            continue; // Jumped cleanly over the ground shockwave!
          }
          sw.hitIds.add(target.targetId);
          this.damageSystem.applyDamage({
            attackId: sw.attackId,
            attackerId: this.id,
            targetId: target.targetId,
            amount: sw.damage,
            isStrongHit: true,
            hitPosition: {
              x: target.position.x,
              y: target.position.y + 0.85,
              z: target.position.z,
            },
            target: target.targetInterface,
          });
        }
      }

      if (sw.radius >= sw.maxRadius) {
        this.scene.remove(sw.mesh);
        sw.geometry.dispose();
        sw.material.dispose();
        this._activeShockwaves.splice(i, 1);
      }
    }
  }

  _updateOrbs(dt, playerTarget) {
    const targets = this._getValidPartyTargets(playerTarget);
    for (let i = this._activeOrbs.length - 1; i >= 0; i--) {
      const orb = this._activeOrbs[i];
      const step = orb.speed * dt;
      orb.group.position.addScaledVector(orb.dir, step);
      orb.traveled += step;

      // Check obstacle impact
      this._tmpProbe.copy(orb.group.position);
      this._tmpProbe.y = this.world.getGroundHeight(this._tmpProbe.x, this._tmpProbe.z) + 0.4;
      const beforeX = this._tmpProbe.x;
      const beforeZ = this._tmpProbe.z;
      this.world.resolveCollision(this._tmpProbe, 0.25);
      const hitWall = Math.hypot(this._tmpProbe.x - beforeX, this._tmpProbe.z - beforeZ) > 0.08;

      let hitTarget = null;
      if (!hitWall) {
        for (const target of targets) {
          const dist = Math.hypot(
            target.position.x - orb.group.position.x,
            target.position.z - orb.group.position.z
          );
          if (dist <= orb.hitRadius + 0.42) {
            hitTarget = target;
            break;
          }
        }
      }

      if (hitTarget) {
        this.damageSystem.applyDamage({
          attackId: orb.id,
          attackerId: this.id,
          targetId: hitTarget.targetId,
          amount: orb.damage,
          isStrongHit: false,
          hitPosition: {
            x: orb.group.position.x,
            y: orb.group.position.y,
            z: orb.group.position.z,
          },
          target: hitTarget.targetInterface,
        });
      }

      if (hitTarget || hitWall || orb.traveled >= orb.maxRange) {
        this.effects?.spawnHitParticles?.(orb.group.position, 0xf43f5e, 10);
        this.scene.remove(orb.group);
        this._activeOrbs.splice(i, 1);
      }
    }
  }

  _spawnVisualRing(origin, maxRadius, colorHex, duration = 0.5) {
    const geo = new THREE.RingGeometry(0.45, 0.85, 36);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(origin.x, origin.y + 0.12, origin.z);
    this.scene.add(mesh);

    this._activeShockwaves.push({
      mesh,
      geometry: geo,
      material: mat,
      origin: origin.clone(),
      radius: 0.8,
      maxRadius,
      speed: maxRadius / duration,
      jumpSafeHeight: 99, // Visual only
      damage: 0,
      attackId: '',
      hitIds: new Set(['player']),
    });
  }

  _createCircleTelegraph(radius, colorHex) {
    this._clearTelegraph();
    const g = new THREE.Group();
    g.position.set(this.root.position.x, this.root.position.y + 0.08, this.root.position.z);

    const border = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(0.2, radius - 0.16), radius, 40),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      })
    );
    border.rotation.x = -Math.PI / 2;

    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 36),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );
    fill.rotation.x = -Math.PI / 2;
    fill.scale.setScalar(0.05);

    g.add(border, fill);
    this.scene.add(g);
    this._telegraphGroup = g;
    this._telegraphFill = fill;
  }

  _createSectorTelegraph(radius, angleWidth, colorHex) {
    this._clearTelegraph();
    const g = new THREE.Group();
    g.position.set(this.root.position.x, this.root.position.y + 0.08, this.root.position.z);
    g.rotation.y = this.root.rotation.y;

    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 24, -Math.PI / 2 - angleWidth / 2, angleWidth),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      })
    );
    fill.rotation.x = -Math.PI / 2;
    fill.scale.setScalar(0.15);

    g.add(fill);
    this.scene.add(g);
    this._telegraphGroup = g;
    this._telegraphFill = fill;
  }

  _createLaneTelegraph(width, length, colorHex) {
    this._clearTelegraph();
    const g = new THREE.Group();
    g.position.set(this.root.position.x, this.root.position.y + 0.08, this.root.position.z);
    g.rotation.y = this.root.rotation.y;

    const lane = new THREE.Mesh(
      new THREE.PlaneGeometry(width, length),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      })
    );
    lane.rotation.x = -Math.PI / 2;
    lane.position.z = length * 0.5;

    g.add(lane);
    this.scene.add(g);
    this._telegraphGroup = g;
    this._telegraphFill = lane;
  }

  _updateTelegraphVisual(progress) {
    if (!this._telegraphGroup) return;
    this._telegraphGroup.position.set(
      this.root.position.x,
      this.root.position.y + 0.08,
      this.root.position.z
    );
    if (this.currentAttackId === 'heavyStrike') {
      this._telegraphGroup.rotation.y = this.root.rotation.y;
    }
    if (this._telegraphFill && this.currentAttackId !== 'chargeAttack') {
      this._telegraphFill.scale.setScalar(0.1 + progress * 0.9);
    } else if (this._telegraphFill && this.currentAttackId === 'chargeAttack') {
      this._telegraphFill.material.opacity = 0.16 + progress * 0.34;
    }
    if (this._chargeSphere?.visible) {
      this._chargeSphere.scale.setScalar(0.4 + progress * 1.15);
    }
  }

  _clearTelegraph() {
    if (!this._telegraphGroup) return;
    this.scene.remove(this._telegraphGroup);
    this._telegraphGroup.traverse((n) => {
      if (n.isMesh) {
        n.geometry?.dispose?.();
        n.material?.dispose?.();
      }
    });
    this._telegraphGroup = null;
    this._telegraphFill = null;
  }

  _getValidPartyTargets(playerTarget) {
    const candidates = playerTarget?.partyTargets;
    if (Array.isArray(candidates) && candidates.length > 0) {
      return candidates.filter(
        (c) => c && c.isAlive && c.isCivilian !== true && c.faction !== 'civilian'
      );
    }
    return playerTarget?.isAlive ? [playerTarget] : [];
  }

  _pickTarget(playerTarget) {
    const targets = this._getValidPartyTargets(playerTarget);
    if (targets.length === 0) return playerTarget;

    let best = targets[0];
    let bestSq = Infinity;
    for (const candidate of targets) {
      const dx = candidate.position.x - this.root.position.x;
      const dz = candidate.position.z - this.root.position.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) {
        bestSq = dSq;
        best = candidate;
      }
    }
    return best;
  }

  _turnToward(targetYaw, dt, rate) {
    const diff = Math.atan2(
      Math.sin(targetYaw - this.root.rotation.y),
      Math.cos(targetYaw - this.root.rotation.y)
    );
    this.root.rotation.y += diff * (1 - Math.exp(-rate * dt));
  }

  _setHitFlash(active) {
    if (!this.model) return;
    if (!this._flashMaterials) {
      const seen = new Set();
      const list = [];
      this.model.traverse((node) => {
        if (!node.isMesh || !node.material) return;
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const m of mats) {
          if (m && !seen.has(m)) {
            seen.add(m);
            list.push(m);
          }
        }
      });
      this._flashMaterials = list;
    }
    for (let i = 0; i < this._flashMaterials.length; i++) {
      const m = this._flashMaterials[i];
      if (active) {
        if (m.color && !m.userData._origColor) {
          m.userData._origColor = m.color.clone();
        }
        if (m.emissive && !m.userData._origEmissive) {
          m.userData._origEmissive = m.emissive.clone();
          m.userData._origEmissiveInt = m.emissiveIntensity ?? 1;
        }
        if (m.color) {
          m.color.setRGB(1.45, 1.32, 1.55);
        }
        if (m.emissive) {
          m.emissive.setHex(0xffffff);
          m.emissiveIntensity = 2.2;
        }
      } else {
        if (m.color && m.userData._origColor) {
          m.color.copy(m.userData._origColor);
        }
        if (m.emissive && m.userData._origEmissive) {
          m.emissive.copy(m.userData._origEmissive);
          m.emissiveIntensity = m.userData._origEmissiveInt;
        }
      }
    }
  }

  getHudSnapshot() {
    return {
      active: true,
      isBoss: true,
      name: this.name,
      subtitle: this.subtitle,
      level: this.level,
      health: this.health,
      maxHealth: this.maxHealth,
      phase: this.phase,
      isEnraged: this.isEnraged,
      attackLabel: this.currentAttackLabel,
      state: this.state,
      alive: this.isAlive,
      worldPosition: {
        x: this.root.position.x,
        y: this.root.position.y + (this.config?.healthBarHeight || 3.4),
        z: this.root.position.z,
      },
    };
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._clearTelegraph();
    for (const sw of this._activeShockwaves) {
      this.scene.remove(sw.mesh);
      sw.geometry?.dispose?.();
      sw.material?.dispose?.();
    }
    this._activeShockwaves.length = 0;
    for (const orb of this._activeOrbs) {
      this.scene.remove(orb.group);
    }
    this._activeOrbs.length = 0;
    this._orbGeo?.dispose?.();
    this._orbMat?.dispose?.();
    this._orbAuraMat?.dispose?.();
    this.animation?.dispose?.();
    const extraDisposables = this.model?.userData?._kingExtraDisposables;
    if (Array.isArray(extraDisposables)) {
      for (const item of extraDisposables) {
        item?.dispose?.();
      }
    }
    if (this.root.parent) {
      this.root.parent.remove(this.root);
    }
  }

  _notify() {
    this._onStateChange?.(this);
  }
}
