import * as THREE from 'three';
import { EnemyAI, EnemyAIState } from './EnemyAI.js';
import { MonsterAnimationController } from './MonsterAnimation.js';

// Shared unit GPU geometries reused across all enemies to avoid duplicate buffer allocation per wave/spawn.
// Never disposed by individual EnemyController instances.
const SHARED_SHADOW_GEO = new THREE.CircleGeometry(1.0, 20);
const SHARED_TELEGRAPH_GEO = new THREE.RingGeometry(0.84, 1.0, 28);
const SHARED_HALO_GEO = new THREE.TorusGeometry(0.95, 0.042, 8, 28);

/**
 * Animated enemy controller backed by EnemyAI, MonsterAnimationController, and DamageSystem.
 * Supports clean wave disposal, hit reactions, death collapse animations, and party target selection.
 */
export class EnemyController {
  /**
   * @param {object} options
   * @param {string} options.id
   * @param {string} options.name
   * @param {number} [options.level=1]
   * @param {string} [options.size='Medium']
   * @param {number} [options.maxHealth=100]
   * @param {number} [options.colliderRadius=0.65]
   * @param {THREE.Vector3} [options.spawnPosition]
   * @param {THREE.Object3D} [options.model]
   * @param {Record<string, THREE.AnimationClip> | null} [options.animationClips]
   * @param {boolean} [options.isRequired=false]
   * @param {boolean} [options.isBoss=false]
   * @param {THREE.Scene} options.scene
   * @param {import('./DamageSystem.js').DamageSystem} options.damageSystem
   * @param {import('./CombatEffects.js').CombatEffects} options.effects
   * @param {{ getGroundHeight: (x: number, z: number) => number, resolveCollision: (pos: THREE.Vector3, radius: number) => void }} options.world
   * @param {object} [options.aiConfig]
   * @param {() => void} [options.onStateChange]
   * @param {(enemy: EnemyController) => void} [options.onDefeated]
   */
  constructor({
    id,
    name,
    level = 1,
    archetype = '',
    size = 'Medium',
    maxHealth = 100,
    colliderRadius = 0.65,
    spawnPosition = new THREE.Vector3(0, 0, 0),
    model = null,
    animationClips = null,
    isRequired = false,
    isBoss = false,
    isEliteGuardian = false,
    materialVariant = null,
    scene,
    damageSystem,
    effects,
    world,
    aiConfig = {},
    onStateChange,
    onDefeated,
  }) {
    if (!id || !name) {
      throw new Error('EnemyController requires explicit id and name.');
    }

    this.scene = scene;
    this.damageSystem = damageSystem;
    this.effects = effects;
    this.world = world;
    this._onStateChange = onStateChange;
    this._onDefeated = onDefeated;

    this.id = id;
    this.name = name;
    this.level = level;
    this.archetype = archetype;
    this.size = size;
    this.maxHealth = maxHealth;
    this.health = maxHealth;
    this.colliderRadius = colliderRadius;
    this.isRequired = Boolean(isRequired);
    this.isBoss = Boolean(isBoss);
    this.isEliteGuardian = Boolean(isEliteGuardian);
    this.materialVariant = materialVariant;
    this.faction = 'hostile';
    this.isHostile = true;

    this.spawnPosition = spawnPosition.clone();
    this.ai = new EnemyAI(aiConfig);

    this.root = new THREE.Group();
    this.root.name = `Enemy_${id}`;
    this.model = model;
    this.animation = null;
    this._guardianHalo = null;
    this._clonedMaterials = [];
    this._flashMaterials = [];
    this._idleAnimAccum = 0;
    this.headBarOffset = this.isEliteGuardian ? 2.85 : 2.05;
    if (model) {
      if (this.materialVariant) {
        this._styleVariant(model, this.materialVariant);
      } else if (this.isEliteGuardian) {
        this._styleArcaneGuardian(model);
      }
      this._cacheFlashMaterials(model);
      this.root.add(model);
      const bounds = new THREE.Box3().setFromObject(model);
      if (!bounds.isEmpty() && Number.isFinite(bounds.max.y)) {
        this.headBarOffset = Math.min(3.8, Math.max(1.55, bounds.max.y + 0.42));
      }
      if (animationClips && Object.keys(animationClips).length > 0) {
        this.animation = new MonsterAnimationController(model, animationClips);
      }
    }

    this._hitFlashTimer = 0;
    this._deathCleanupTimer = -1;
    this._disposed = false;
    this._shadowDisc = this._createContactShadow(colliderRadius);
    this.root.add(this._shadowDisc);
    this._telegraphRing = this._createTelegraphRing(
      this.isEliteGuardian ? Math.max(1.8, colliderRadius * 2.2) : Math.max(1.0, colliderRadius * 1.65),
      this.isEliteGuardian ? 0x38bdf8 : 0xf43f5e
    );
    this.root.add(this._telegraphRing);

    this.root.position.copy(this.spawnPosition);
    this.root.position.y = this.world.getGroundHeight(this.spawnPosition.x, this.spawnPosition.z);
    this.scene.add(this.root);
  }

  get isAlive() {
    return !this._disposed && this.health > 0 && this.ai.state !== EnemyAIState.DEAD;
  }

  get isFinishedCleanup() {
    return this._disposed || (this.ai.state === EnemyAIState.DEAD && this._deathCleanupTimer === 0);
  }

  get position() {
    return this.root.position;
  }

  /**
   * Apply damage to the enemy and handle hit reaction or defeat + corpse collapse cleanup.
   * @param {number} amount
   * @returns {{ applied: number, defeated: boolean }}
   */
  takeDamage(amount) {
    if (!this.isAlive) return { applied: 0, defeated: false };

    const applied = Math.min(this.health, Math.max(0, Math.round(amount)));
    this.health = Math.max(0, this.health - applied);
    this._hitFlashTimer = 0.14;
    this._setHitFlash(true);

    if (this.health <= 0) {
      this.ai.markDead();
      this._setHitFlash(false);
      this.effects.spawnDefeatEffect(this.root.position);
      if (this.animation) {
        this.animation.playDeath();
        this._deathCleanupTimer = Math.min(1.85, Math.max(0.8, this.animation.getDeathDuration()));
      } else {
        this.root.visible = false;
        this._deathCleanupTimer = 0;
      }
      this._notify();
      if (this._onDefeated) {
        this._onDefeated(this);
      }
      return { applied, defeated: true };
    }

    this.ai.triggerHitReaction();
    this.animation?.playHitReaction();
    this._notify();
    return { applied, defeated: false };
  }

  /**
   * Respawn enemy at its anchor with full health.
   */
  respawn() {
    if (this._disposed) return;
    this.health = this.maxHealth;
    this._hitFlashTimer = 0;
    this._deathCleanupTimer = -1;
    this._idleAnimAccum = 0;
    this._setHitFlash(false);
    this.root.position.copy(this.spawnPosition);
    this.root.position.y = this.world.getGroundHeight(this.spawnPosition.x, this.spawnPosition.z);
    this.root.visible = true;
    this.ai.reset();
    this.animation?.resetToIdle();
    this._notify();
  }

  /**
   * Advance AI state machine, skeletal clips, hit flash, and post-death cleanup timer.
   * Accepts single target or candidate list (selecting nearest combatant party member, never civilians).
   */
  update(delta, playerTarget) {
    if (this._disposed) return;

    if (this._hitFlashTimer > 0) {
      this._hitFlashTimer = Math.max(0, this._hitFlashTimer - delta);
      if (this._hitFlashTimer <= 0) {
        this._setHitFlash(false);
      }
    }

    if (this.ai.state === EnemyAIState.DEAD) {
      if (this.animation && this._deathCleanupTimer > 0) {
        this.animation.update(delta, EnemyAIState.DEAD);
        this._deathCleanupTimer = Math.max(0, this._deathCleanupTimer - delta);
        if (this._deathCleanupTimer === 0) {
          this.root.visible = false;
        }
      }
      return;
    }

    if (this._guardianHalo) {
      this._guardianHalo.rotation.y += delta * 1.4;
      this._guardianHalo.rotation.x += delta * 0.85;
    }

    const chosenTarget = this._pickTarget(playerTarget);
    const prevState = this.ai.state;

    this.ai.update(delta, {
      enemyPos: this.root.position,
      enemyYaw: this.root.rotation.y,
      setYaw: (yaw) => {
        this.root.rotation.y = yaw;
      },
      spawnPos: this.spawnPosition,
      playerPos: chosenTarget.position,
      playerAlive: chosenTarget.isAlive,
      colliderRadius: this.colliderRadius,
      world: this.world,
      canBeginAttack: playerTarget?.canEnemyAttack ? () => playerTarget.canEnemyAttack(this) : null,
      onStrike: ({ attackId, damage, hitPosition }) => {
        this.effects.spawnSlashArc({
          position: this.root.position,
          yaw: this.root.rotation.y,
          comboStep: this.isEliteGuardian ? 3 : 2,
          swordStage: this.isEliteGuardian ? 4 : 1,
        });
        if (this.isEliteGuardian) {
          this.effects.spawnHitParticles(
            {
              x: this.root.position.x,
              y: this.root.position.y + 1.1,
              z: this.root.position.z,
            },
            0x38bdf8,
            18
          );
        }
        this.damageSystem.applyDamage({
          attackId,
          attackerId: this.id,
          targetId: chosenTarget.targetId || 'player',
          amount: damage,
          isStrongHit: this.isEliteGuardian,
          hitPosition,
          target: chosenTarget.targetInterface,
        });
      },
    });

    if (this._telegraphRing) {
      const showTelegraph =
        this.isAlive &&
        this.ai.state === EnemyAIState.ATTACK &&
        this.ai.attackPhase === 'windup';
      if (this._telegraphRing.visible !== showTelegraph) {
        this._telegraphRing.visible = showTelegraph;
      }
      if (showTelegraph) {
        const s = this._telegraphBaseRadius * (0.25 + this.ai.attackProgress * 0.85);
        this._telegraphRing.scale.setScalar(s);
        this._telegraphRing.material.opacity = 0.35 + this.ai.attackProgress * 0.55;
      }
    }

    const distanceToTarget = this.ai.lastDistanceToTarget;
    if (this.animation) {
      const isDistantIdle =
        this.ai.state === EnemyAIState.IDLE && distanceToTarget > this.ai.aggroRadius * 2.2;
      if (isDistantIdle) {
        // Throttle idle animation mixer updates (~15Hz) for far-away out-of-combat enemies
        this._idleAnimAccum += delta;
        if (this._idleAnimAccum >= 0.066) {
          this.animation.update(this._idleAnimAccum, this.ai.state, { distanceToTarget });
          this._idleAnimAccum = 0;
        }
      } else {
        const step = this._idleAnimAccum > 0 ? delta + this._idleAnimAccum : delta;
        this._idleAnimAccum = 0;
        this.animation.update(step, this.ai.state, { distanceToTarget });
      }
    }

    if (this.ai.state !== prevState) {
      this._notify();
    }
  }

  _pickTarget(playerTarget) {
    const candidates = playerTarget?.partyTargets;
    if (!Array.isArray(candidates) || candidates.length === 0) {
      return playerTarget;
    }

    let best = null;
    let bestDistSq = Infinity;
    for (const candidate of candidates) {
      if (!candidate || !candidate.isAlive) continue;
      if (candidate.isCivilian === true || candidate.faction === 'civilian') continue;
      const dx = candidate.position.x - this.root.position.x;
      const dz = candidate.position.z - this.root.position.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = candidate;
      }
    }
    return best || playerTarget;
  }

  _styleVariant(model, variant) {
    if (variant === 'fortressEnemy' || variant === 'fortressElite') {
      this._styleFortressEnemy(model, variant === 'fortressElite');
      return;
    }
    const presets = {
      forestStalker: { color: 0xa4ad7e, emissive: 0xd97706, emissiveInt: 0.9, halo: false },
      forestFiend: { color: 0xa8b590, emissive: 0xea580c, emissiveInt: 0.95, halo: false },
      briarWarden: { color: 0xc2ccb0, emissive: 0xf59e0b, emissiveInt: 1.25, halo: 0xd97706 },
      templeStalker: { color: 0x9aa2b4, emissive: 0x3b82f6, emissiveInt: 0.95, halo: false },
      templeAcolyte: { color: 0xb6becf, emissive: 0x6366f1, emissiveInt: 1.1, halo: false },
      templeWarden: { color: 0xd0c6b4, emissive: 0x818cf8, emissiveInt: 1.35, halo: 0x818cf8 },
    };
    const cfg = presets[variant];
    if (!cfg) {
      if (this.isEliteGuardian) this._styleArcaneGuardian(model);
      return;
    }
    this._applyStyledAppearance(model, cfg.color, cfg.emissive, cfg.emissiveInt, cfg.halo);
  }

  _styleFortressEnemy(model, isElite = false) {
    model.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      const cloned = Array.isArray(node.material)
        ? node.material.map((m) => m.clone())
        : node.material.clone();
      node.material = cloned;

      const list = Array.isArray(cloned) ? cloned : [cloned];
      for (const m of list) {
        if (!m) continue;
        this._clonedMaterials.push(m);
        if (m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
          m.map.colorSpace = THREE.SRGBColorSpace;
          m.map.needsUpdate = true;
        }
        if (m.emissiveMap && m.emissiveMap.colorSpace !== THREE.SRGBColorSpace) {
          m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
          m.emissiveMap.needsUpdate = true;
        }
        if (m.color) {
          m.userData._origColor = m.color.clone();
        }
        if (m.emissive) {
          m.userData._origEmissive = m.emissive.clone();
          m.userData._origEmissiveInt = m.emissiveIntensity ?? 1.0;
        }
        m.envMapIntensity = Math.max(m.envMapIntensity ?? 1.0, 1.35);
      }
    });

    if (isElite) {
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xdc2626,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this._guardianHalo = new THREE.Mesh(SHARED_HALO_GEO, haloMat);
      this._guardianHalo.scale.setScalar(0.97);
      this._guardianHalo.position.set(0, 1.25, 0);
      this.root.add(this._guardianHalo);
    }
  }

  _styleArcaneGuardian(model) {
    this._applyStyledAppearance(model, 0xd8dce8, 0x38bdf8, 1.45, 0x38bdf8);
  }

  _applyStyledAppearance(model, colorHex, emissiveHex, emissiveInt, haloColorHex = false) {
    model.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      const cloned = Array.isArray(node.material)
        ? node.material.map((m) => m.clone())
        : node.material.clone();
      node.material = cloned;

      const list = Array.isArray(cloned) ? cloned : [cloned];
      for (const m of list) {
        if (!m) continue;
        this._clonedMaterials.push(m);
        if (m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
          m.map.colorSpace = THREE.SRGBColorSpace;
          m.map.needsUpdate = true;
        }
        if (m.emissiveMap && m.emissiveMap.colorSpace !== THREE.SRGBColorSpace) {
          m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
          m.emissiveMap.needsUpdate = true;
        }
        if (m.color) {
          m.color.setHex(colorHex);
          m.userData._origColor = m.color.clone();
        }
        if (m.emissive) {
          m.emissive.setHex(emissiveHex);
          m.emissiveIntensity = emissiveInt;
          m.userData._origEmissive = m.emissive.clone();
          m.userData._origEmissiveInt = m.emissiveIntensity;
        }
        m.envMapIntensity = Math.max(m.envMapIntensity ?? 1.0, 1.35);
      }
    });

    if (haloColorHex) {
      const haloMat = new THREE.MeshBasicMaterial({
        color: haloColorHex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this._guardianHalo = new THREE.Mesh(SHARED_HALO_GEO, haloMat);
      this._guardianHalo.position.set(0, 1.35, 0);
      this.root.add(this._guardianHalo);
    }
  }

  _cacheFlashMaterials(model) {
    const seen = new Set();
    const list = [];
    model.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (m && m.emissive && !seen.has(m)) {
          seen.add(m);
          list.push(m);
        }
      }
    });
    this._flashMaterials = list;
  }

  _setHitFlash(active) {
    if (this._flashMaterials.length === 0) return;
    for (let i = 0; i < this._flashMaterials.length; i++) {
      const m = this._flashMaterials[i];
      if (active) {
        if (!m.userData._origEmissive) {
          m.userData._origEmissive = m.emissive.clone();
          m.userData._origEmissiveInt = m.emissiveIntensity ?? 1;
        }
        m.emissive.setHex(0xc084fc);
        m.emissiveIntensity = 0.85;
      } else if (m.userData._origEmissive) {
        m.emissive.copy(m.userData._origEmissive);
        m.emissiveIntensity = m.userData._origEmissiveInt;
      }
    }
  }

  getHudSnapshot() {
    return {
      active: true,
      name: this.name,
      level: this.level,
      health: this.health,
      maxHealth: this.maxHealth,
      state: this.ai.state,
      alive: this.isAlive,
      worldPosition: {
        x: this.root.position.x,
        y: this.root.position.y + this.headBarOffset,
        z: this.root.position.z,
      },
    };
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.animation?.dispose();
    for (const mat of this._clonedMaterials) {
      mat?.dispose?.();
    }
    this._clonedMaterials.length = 0;
    this._flashMaterials.length = 0;
    // Only dispose per-instance materials; shadow/telegraph/halo geometries are shared across all enemies.
    this._shadowDisc?.material?.dispose();
    this._telegraphRing?.material?.dispose();
    this._guardianHalo?.material?.dispose();
    if (this.root.parent) {
      this.root.parent.remove(this.root);
    }
  }

  _notify() {
    if (this._onStateChange) this._onStateChange();
  }

  _createContactShadow(radius = 0.65) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x03040a,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(SHARED_SHADOW_GEO, mat);
    mesh.scale.setScalar(Math.max(0.45, radius * 0.95));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.02;
    return mesh;
  }

  _createTelegraphRing(radius, colorHex) {
    this._telegraphBaseRadius = radius;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(SHARED_TELEGRAPH_GEO, mat);
    mesh.scale.setScalar(radius);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.05;
    mesh.visible = false;
    return mesh;
  }
}
