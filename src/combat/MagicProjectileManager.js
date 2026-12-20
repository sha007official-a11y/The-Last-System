import * as THREE from 'three';
import { isValidHostileTarget } from '../companions/CompanionCombatAI.js';

/**
 * Computes closest distance squared from a point P to line segment A->B.
 */
function distSqPointToSegment(px, py, pz, ax, ay, az, bx, by, bz) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq <= 1e-8) {
    return (px - ax) ** 2 + (py - ay) ** 2 + (pz - az) ** 2;
  }
  const t = THREE.MathUtils.clamp(
    ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq,
    0,
    1
  );
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  return (px - cx) ** 2 + (py - cy) ** 2 + (pz - cz) ** 2;
}

/**
 * Unified manager for long-range Arcane / Lightning projectiles, Thunder Burst AoE,
 * and temporary Arcane Barrier shield overlays shared by both player-controlled
 * and AI-controlled Mage party members.
 */
export class MagicProjectileManager {
  /**
   * @param {object} options
   * @param {THREE.Scene} options.scene
   * @param {{ getGroundHeight: (x: number, z: number) => number, resolveCollision: (pos: THREE.Vector3, radius: number) => void }} options.world
   * @param {import('./DamageSystem.js').DamageSystem} options.damageSystem
   * @param {import('./CombatEffects.js').CombatEffects} options.effects
   * @param {() => Array<object>} options.getEnemies
   */
  constructor({ scene, world, damageSystem, effects, getEnemies }) {
    this.scene = scene;
    this.world = world;
    this.damageSystem = damageSystem;
    this.effects = effects;
    this.getEnemies = getEnemies;

    this._projectiles = [];
    this._barriers = new Map();
    this._seq = 0;

    // Shared geometries & base materials for low draw-call cost across active projectiles
    this._boltCoreGeo = new THREE.SphereGeometry(0.16, 10, 8);
    this._boltAuraGeo = new THREE.SphereGeometry(0.3, 10, 8);
    this._spearCoreGeo = new THREE.ConeGeometry(0.11, 1.35, 6);
    this._spearCoreGeo.rotateX(Math.PI / 2);
    this._spearAuraGeo = new THREE.ConeGeometry(0.24, 1.65, 6);
    this._spearAuraGeo.rotateX(Math.PI / 2);
    this._barrierGeo = new THREE.IcosahedronGeometry(1.08, 1);

    this._boltCoreMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._boltAuraMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._spearCoreMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._spearAuraMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this._tmpCollisionProbe = new THREE.Vector3();
    this._tmpPrevPos = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
  }

  /**
   * Launch an Arcane Bolt or Lightning Spear projectile from the caster's hands.
   * @param {object} params
   */
  spawnProjectile({
    kind = 'arcane_bolt',
    attackerId = 'player',
    origin,
    direction,
    speed,
    maxRange,
    damage,
    hitRadius = 0.72,
    strongHit = false,
    isCritical = false,
    magicStage = 1,
  }) {
    const dir = this._tmpDir.copy(direction);
    if (dir.lengthSq() < 1e-6) {
      dir.set(0, 0, 1);
    } else {
      dir.normalize();
    }

    const group = new THREE.Group();
    group.position.copy(origin);
    group.lookAt(origin.x + dir.x, origin.y + dir.y, origin.z + dir.z);

    if (kind === 'lightning_spear') {
      group.add(new THREE.Mesh(this._spearCoreGeo, this._spearCoreMat));
      group.add(new THREE.Mesh(this._spearAuraGeo, this._spearAuraMat));
    } else {
      group.add(new THREE.Mesh(this._boltCoreGeo, this._boltCoreMat));
      group.add(new THREE.Mesh(this._boltAuraGeo, this._boltAuraMat));
    }

    const evoScale = 1 + Math.max(0, magicStage - 1) * 0.11;
    group.scale.setScalar(evoScale);

    this.scene.add(group);
    this._seq += 1;

    this.effects?.spawnCastFlash?.({
      position: origin,
      kind,
    });

    this._projectiles.push({
      id: `magic-${kind}-${this._seq}`,
      kind,
      attackerId,
      group,
      position: group.position,
      velocity: dir.clone().multiplyScalar(speed),
      speed,
      traveled: 0,
      maxRange,
      damage,
      hitRadius,
      strongHit,
      isCritical,
      magicStage,
      age: 0,
    });
  }

  /**
   * Execute Thunder Burst AoE at target position: damages all valid hostile targets
   * inside radius (never allies/civilians) and renders jagged lightning + shockwave VFX.
   */
  triggerThunderBurst({ attackerId = 'player', center, radius, damage, castOrigin, magicStage = 1 }) {
    const attackId = `thunder-burst-${++this._seq}`;

    if (castOrigin) {
      this.effects?.spawnCastFlash?.({ position: castOrigin, kind: 'lightning_spear' });
    }
    this.effects?.spawnThunderBurst?.({ position: center, radius, magicStage });

    const enemies = this.getEnemies();
    let hitCount = 0;
    for (const enemy of enemies) {
      if (!isValidHostileTarget(enemy)) continue;
      const dx = enemy.position.x - center.x;
      const dz = enemy.position.z - center.z;
      const enemyRadius = enemy.colliderRadius || 0.55;
      if (Math.hypot(dx, dz) <= radius + enemyRadius) {
        if (
          typeof this.world?.hasLineOfSight === 'function' &&
          !this.world.hasLineOfSight(center, enemy.position)
        ) {
          continue;
        }
        hitCount += 1;
        this.damageSystem.applyDamage({
          attackId,
          attackerId,
          targetId: enemy.id,
          amount: damage,
          isCritical: true,
          isStrongHit: true,
          hitPosition: {
            x: enemy.position.x,
            y: enemy.position.y + 1.15,
            z: enemy.position.z,
          },
          target: enemy,
        });
      }
    }
    return hitCount;
  }

  /**
   * Ensure translucent cyan-violet Arcane Barrier visual is synced with member.combatState.barrierTimer.
   * @param {object} member
   */
  syncBarrierVisual(member) {
    if (!member?.root) return;
    const active = Boolean(member.combatState?.barrierTimer > 0 && member.isAlive?.());
    let entry = this._barriers.get(member);

    if (active && !entry) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const outer = new THREE.Mesh(this._barrierGeo, mat);
      outer.position.y = 0.96;
      const inner = new THREE.Mesh(this._barrierGeo, innerMat);
      inner.position.y = 0.96;
      inner.scale.setScalar(0.95);
      member.root.add(outer, inner);
      entry = { outer, inner, mat, innerMat };
      this._barriers.set(member, entry);
    } else if (!active && entry) {
      member.root.remove(entry.outer, entry.inner);
      entry.mat.dispose();
      entry.innerMat.dispose();
      this._barriers.delete(member);
    }
  }

  /**
   * Step projectile flight, obstacle/enemy collision checks, and barrier visual pulses.
   * @param {number} delta
   * @param {number} [elapsed]
   * @param {Array<object>} [partyMembers]
   */
  update(delta, elapsed = 0, partyMembers = []) {
    const dt = Math.min(delta, 0.05);
    const enemies = this.getEnemies();

    for (let i = this._projectiles.length - 1; i >= 0; i--) {
      const proj = this._projectiles[i];
      proj.age += dt;
      this._tmpPrevPos.copy(proj.position);

      const stepLen = proj.speed * dt;
      proj.position.addScaledVector(proj.velocity, dt);
      proj.traveled += stepLen;
      proj.group.rotation.z += dt * (proj.kind === 'lightning_spear' ? 18 : 10);

      let hitEnemy = null;
      let closestDistSq = Infinity;

      for (const enemy of enemies) {
        if (!isValidHostileTarget(enemy)) continue;
        const targetY = enemy.position.y + 0.95;
        const effRadius = proj.hitRadius + (enemy.colliderRadius || 0.55);
        const dSq = distSqPointToSegment(
          enemy.position.x,
          targetY,
          enemy.position.z,
          this._tmpPrevPos.x,
          this._tmpPrevPos.y,
          this._tmpPrevPos.z,
          proj.position.x,
          proj.position.y,
          proj.position.z
        );
        if (dSq <= effRadius * effRadius && dSq < closestDistSq) {
          if (
            typeof this.world?.hasLineOfSight === 'function' &&
            !this.world.hasLineOfSight(this._tmpPrevPos, enemy.position)
          ) {
            continue;
          }
          closestDistSq = dSq;
          hitEnemy = enemy;
        }
      }

      if (hitEnemy) {
        this.damageSystem.applyDamage({
          attackId: proj.id,
          attackerId: proj.attackerId,
          targetId: hitEnemy.id,
          amount: proj.damage,
          isCritical: proj.isCritical,
          isStrongHit: proj.strongHit,
          hitPosition: {
            x: hitEnemy.position.x,
            y: hitEnemy.position.y + 1.05,
            z: hitEnemy.position.z,
          },
          target: hitEnemy,
        });

        this.effects?.spawnHitParticles?.(
          proj.position,
          proj.kind === 'lightning_spear' ? 0x38bdf8 : 0xc084fc,
          proj.kind === 'lightning_spear' ? 24 : 14
        );
        this._removeProjectile(i);
        continue;
      }

      // Solid obstacle collision (buildings/cars/barriers stop bolts cleanly) or ground impact
      this._tmpCollisionProbe.copy(proj.position);
      const beforeX = this._tmpCollisionProbe.x;
      const beforeZ = this._tmpCollisionProbe.z;
      this.world.resolveCollision(this._tmpCollisionProbe, 0.16);
      const hitWall =
        Math.hypot(this._tmpCollisionProbe.x - beforeX, this._tmpCollisionProbe.z - beforeZ) > 0.04;
      const groundY = this.world.getGroundHeight(proj.position.x, proj.position.z);

      const blockedByLos =
        typeof this.world?.hasLineOfSight === 'function' &&
        !this.world.hasLineOfSight(this._tmpPrevPos, proj.position);

      if (hitWall || blockedByLos || proj.position.y <= groundY + 0.08 || proj.traveled >= proj.maxRange) {
        if (hitWall || blockedByLos || proj.position.y <= groundY + 0.08) {
          this.effects?.spawnHitParticles?.(
            proj.position,
            proj.kind === 'lightning_spear' ? 0x7dd3fc : 0xa855f7,
            10
          );
        }
        this._removeProjectile(i);
      }
    }

    for (const member of partyMembers) {
      this.syncBarrierVisual(member);
      const entry = this._barriers.get(member);
      if (entry) {
        entry.outer.rotation.y = elapsed * 0.9;
        entry.outer.rotation.x = Math.sin(elapsed * 1.4) * 0.18;
        entry.mat.opacity = 0.34 + Math.sin(elapsed * 5.0) * 0.12;
      }
    }
  }

  _removeProjectile(index) {
    const proj = this._projectiles[index];
    if (!proj) return;
    this.scene.remove(proj.group);
    this._projectiles.splice(index, 1);
  }

  clearAll() {
    for (let i = this._projectiles.length - 1; i >= 0; i--) {
      this._removeProjectile(i);
    }
    for (const [member, entry] of this._barriers.entries()) {
      member?.root?.remove(entry.outer, entry.inner);
      entry.mat.dispose();
      entry.innerMat.dispose();
    }
    this._barriers.clear();
  }

  dispose() {
    this.clearAll();
    this._boltCoreGeo.dispose();
    this._boltAuraGeo.dispose();
    this._spearCoreGeo.dispose();
    this._spearAuraGeo.dispose();
    this._barrierGeo.dispose();
    this._boltCoreMat.dispose();
    this._boltAuraMat.dispose();
    this._spearCoreMat.dispose();
    this._spearAuraMat.dispose();
  }
}
