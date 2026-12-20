import * as THREE from 'three';
import { isInsideMagicGateRestrictedZone, MAGIC_GATE_RESTRICTED_ZONE } from '../environment/MagicGateSecurity.js';

export const CivilianState = Object.freeze({
  IDLE: 'IDLE',
  PANIC: 'PANIC',
  EVACUATE: 'EVACUATE',
  SAFE: 'SAFE',
  CELEBRATE: 'CELEBRATE',
});

/**
 * Animated Civilian NPC controller backed by Peasant glTF models and verified
 * 65-bone UE-Mannequin locomotion clips (`IDLE`, `WALK`, `RUN`, `SPRINT`, `HIT_REACTION`).
 * Strictly tagged `isCivilian: true` / `faction: 'civilian'` so enemies, Hero, and companions never target them.
 */
export class CivilianController {
  /**
   * @param {object} options
   * @param {string} options.id
   * @param {string} options.name
   * @param {THREE.Object3D} options.model
   * @param {Record<string, THREE.AnimationClip>} options.clips
   * @param {THREE.Vector3} options.spawnPosition
   * @param {number} [options.initialYaw=0]
   * @param {Array<THREE.Vector3>} options.waypoints
   * @param {THREE.Vector3} options.safePoint
   * @param {number} [options.panicRadius=15.5]
   * @param {number} [options.evacuateSpeed=4.1]
   * @param {THREE.Scene} options.scene
   * @param {{ getGroundHeight: (x: number, z: number) => number, resolveCollision: (pos: THREE.Vector3, radius: number) => void }} options.world
   * @param {(civilian: CivilianController) => void} [options.onStateChange]
   * @param {(civilian: CivilianController) => void} [options.onReachedSafety]
   */
  constructor({
    id,
    name,
    model,
    clips,
    spawnPosition,
    initialYaw = 0,
    waypoints = [],
    safePoint,
    panicRadius = 15.5,
    evacuateSpeed = 4.1,
    scene,
    world,
    onStateChange,
    onReachedSafety,
  }) {
    this.id = id;
    this.name = name;
    this.scene = scene;
    this.world = world;
    this._onStateChange = onStateChange;
    this._onReachedSafety = onReachedSafety;

    // Faction / target-safety flags
    this.isCivilian = true;
    this.isFriendly = true;
    this.isAlly = false;
    this.isHostile = false;
    this.isNonCombatant = true;
    this.faction = 'civilian';

    this.colliderRadius = 0.38;
    this.panicRadius = panicRadius;
    this.evacuateSpeed = evacuateSpeed;
    this.safeRadius = 2.0;

    this.waypoints = [...waypoints.map((w) => w.clone()), safePoint.clone()];
    this._waypointIndex = 0;
    this.safePoint = safePoint.clone();

    this.state = CivilianState.IDLE;
    this._panicTimer = 0;
    this._stuckTimer = 0;
    this._lastPos = spawnPosition.clone();

    this.root = new THREE.Group();
    this.root.name = `Civilian_${id}`;
    this.model = model;
    this._attachStylizedHead(model, name);
    this.root.add(model);

    this._shadowDisc = this._createContactShadow();
    this.root.add(this._shadowDisc);

    this.root.position.copy(spawnPosition);
    this.root.position.y = this.world.getGroundHeight(spawnPosition.x, spawnPosition.z);
    this.root.rotation.y = initialYaw;
    this.scene.add(this.root);

    this.mixer = new THREE.AnimationMixer(model);
    this._actions = new Map();
    this._currentAction = null;
    this._setupClips(clips);

    this._toTarget = new THREE.Vector3();
    this._awayThreat = new THREE.Vector3();
    this._disposed = false;
    this._celebrateTime = 0;
    this._celebrateMode = 'cheer'; // 'cheer' | 'clap' | 'wave'
    this._celebratePhase = 0;
    this._celebrateBaseY = 0;
    this._celebrateBones = this._cacheCelebrationBones(model);
  }

  _cacheCelebrationBones(model) {
    const pick = (...names) => {
      for (const n of names) {
        const obj = model.getObjectByName(n);
        if (obj) return obj;
      }
      return null;
    };
    return {
      upperArmL: pick('upperarm_l', 'LeftArm', 'mixamorigLeftArm'),
      upperArmR: pick('upperarm_r', 'RightArm', 'mixamorigRightArm'),
      lowerArmL: pick('lowerarm_l', 'LeftForeArm', 'mixamorigLeftForeArm'),
      lowerArmR: pick('lowerarm_r', 'RightForeArm', 'mixamorigRightForeArm'),
      spine: pick('spine_02', 'spine_01', 'Spine', 'mixamorigSpine'),
      head: pick('Head', 'head', 'mixamorigHead'),
    };
  }

  /**
   * Transition civilian into celebratory cheering/clapping/hand-raising facing the Hero.
   * Layered procedurally on top of the existing Peasant IDLE clip so it works cleanly
   * with zero new external animation assets.
   * @param {THREE.Vector3} targetPos
   * @param {'cheer' | 'clap' | 'wave'} [mode='cheer']
   * @param {number} [phaseOffset=0]
   */
  startCelebration(targetPos, mode = 'cheer', phaseOffset = 0) {
    if (this._disposed) return;
    this.state = CivilianState.CELEBRATE;
    this._celebrateMode = mode;
    this._celebratePhase = phaseOffset;
    this._celebrateTime = 0;
    this._celebrateBaseY = this.world.getGroundHeight(this.root.position.x, this.root.position.z);
    this.root.position.y = this._celebrateBaseY;
    if (targetPos) {
      const dx = targetPos.x - this.root.position.x;
      const dz = targetPos.z - this.root.position.z;
      if (dx * dx + dz * dz > 1e-4) {
        this.root.rotation.y = Math.atan2(dx, dz);
      }
    }
    this._playClip('IDLE', { fade: 0.2, timeScale: 1.0 });
    this._onStateChange?.(this);
  }

  _setupClips(clips) {
    if (!clips) return;
    const mapping = [
      ['IDLE', clips.IDLE, true],
      ['WALK', clips.WALK, true],
      ['RUN', clips.RUN || clips.WALK, true],
      ['SPRINT', clips.SPRINT || clips.RUN, true],
      ['PANIC', clips.HIT_REACTION || clips.IDLE, false],
    ];

    for (const [key, clip, loop] of mapping) {
      if (!clip) continue;
      const action = this.mixer.clipAction(clip);
      if (loop) {
        action.setLoop(THREE.LoopRepeat, Infinity);
      } else {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      this._actions.set(key, action);
    }

    const idleAction = this._actions.get('IDLE');
    if (idleAction) {
      idleAction.reset().play();
      this._currentAction = idleAction;
    }
  }

  _playClip(key, { fade = 0.16, timeScale = 1.0, forceRestart = false } = {}) {
    const action = this._actions.get(key) || this._actions.get('IDLE');
    if (!action) return;
    if (this._currentAction === action && !forceRestart) {
      action.setEffectiveTimeScale(timeScale);
      return;
    }

    action.reset();
    action.enabled = true;
    action.setEffectiveTimeScale(timeScale);
    action.setEffectiveWeight(1);
    action.play();

    if (this._currentAction && this._currentAction !== action) {
      this._currentAction.crossFadeTo(action, fade, false);
    }
    this._currentAction = action;
  }

  /**
   * Immediately trigger PANIC -> EVACUATE if an enemy is detected nearby or on wave escalation.
   * @param {THREE.Vector3 | null} [threatPos]
   */
  triggerPanic(threatPos = null) {
    if (this._disposed || this.state !== CivilianState.IDLE) return;
    this.state = CivilianState.PANIC;
    this._panicTimer = 0.55;

    if (threatPos) {
      const dx = threatPos.x - this.root.position.x;
      const dz = threatPos.z - this.root.position.z;
      if (dx * dx + dz * dz > 1e-4) {
        this.root.rotation.y = Math.atan2(dx, dz);
      }
    }

    this._playClip('PANIC', { fade: 0.08, timeScale: 1.15, forceRestart: true });
    this._onStateChange?.(this);
  }

  /**
   * Step civilian panic sensing, flee movement, collision resolution, and safe-zone arrival.
   * @param {number} delta
   * @param {{ enemies: Array<object>, heroPosition: THREE.Vector3 | null }} context
   */
  update(delta, { enemies = [], heroPosition = null } = {}) {
    if (this._disposed) return;

    this.mixer.update(delta);

    if (this.state === CivilianState.SAFE) {
      return;
    }

    if (this.state === CivilianState.CELEBRATE) {
      this._celebrateTime += delta;
      const t = this._celebrateTime + this._celebratePhase;
      const pos = this.root.position;
      if (heroPosition) {
        const dx = heroPosition.x - pos.x;
        const dz = heroPosition.z - pos.z;
        if (dx * dx + dz * dz > 1e-4) {
          const targetYaw = Math.atan2(dx, dz);
          const diff = Math.atan2(
            Math.sin(targetYaw - this.root.rotation.y),
            Math.cos(targetYaw - this.root.rotation.y)
          );
          this.root.rotation.y += diff * (1 - Math.exp(-5 * delta));
        }
      }

      // Layer joyful hop/sway + cheering/clapping/raised-hands bone motion on top of IDLE clip
      const hopAmp = this._celebrateMode === 'clap' ? 0.045 : 0.14;
      const hopFreq = this._celebrateMode === 'clap' ? 4.2 : 5.4;
      pos.y = this._celebrateBaseY + Math.max(0, Math.sin(t * hopFreq)) * hopAmp;

      const b = this._celebrateBones;
      if (b.upperArmL && b.upperArmR) {
        if (this._celebrateMode === 'clap') {
          const clap = Math.sin(t * 9.5) * 0.26;
          b.upperArmL.rotation.z += -0.65;
          b.upperArmL.rotation.x += -0.55;
          b.upperArmR.rotation.z += 0.65;
          b.upperArmR.rotation.x += -0.55;
          if (b.lowerArmL) b.lowerArmL.rotation.y += 0.45 + clap;
          if (b.lowerArmR) b.lowerArmR.rotation.y += -0.45 - clap;
        } else if (this._celebrateMode === 'wave') {
          const wave = Math.sin(t * 7.2) * 0.35;
          b.upperArmR.rotation.z += -2.15 + wave;
          b.upperArmL.rotation.z += 0.35;
          if (b.lowerArmR) b.lowerArmR.rotation.z += wave * 0.5;
        } else {
          // Both hands raised high cheering
          const pump = Math.sin(t * 6.0) * 0.24;
          b.upperArmL.rotation.z += 2.1 + pump;
          b.upperArmR.rotation.z += -2.1 - pump;
        }
      }
      if (b.spine) {
        b.spine.rotation.x += Math.sin(t * 3.0) * 0.08 - 0.06;
      }
      if (b.head) {
        b.head.rotation.x += Math.sin(t * 4.8) * 0.1;
      }
      return;
    }

    let nearestThreat = null;
    let nearestThreatDistSq = Infinity;
    for (const enemy of enemies) {
      if (!enemy || !enemy.isAlive || !enemy.position) continue;
      const dx = enemy.position.x - this.root.position.x;
      const dz = enemy.position.z - this.root.position.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < nearestThreatDistSq) {
        nearestThreatDistSq = dSq;
        nearestThreat = enemy;
      }
    }

    if (this.state === CivilianState.IDLE) {
      const threatTriggered =
        nearestThreat && nearestThreatDistSq <= this.panicRadius * this.panicRadius;
      const heroClose =
        heroPosition &&
        this.root.position.distanceToSquared(heroPosition) <= 4.2 * 4.2 &&
        enemies.some((e) => e.isAlive);

      if (threatTriggered || heroClose) {
        this.triggerPanic(nearestThreat ? nearestThreat.position : null);
      }
      return;
    }

    if (this.state === CivilianState.PANIC) {
      this._panicTimer -= delta;
      if (this._panicTimer <= 0) {
        this.state = CivilianState.EVACUATE;
        this._playClip('SPRINT', { fade: 0.14, timeScale: 0.92, forceRestart: true });
        this._onStateChange?.(this);
      }
      return;
    }

    if (this.state === CivilianState.EVACUATE) {
      const pos = this.root.position;
      const distToSafe = Math.hypot(
        this.safePoint.x - pos.x,
        this.safePoint.z - pos.z
      );

      if (distToSafe <= this.safeRadius) {
        this._enterSafeState();
        return;
      }

      const wp = this.waypoints[this._waypointIndex] || this.safePoint;
      const wpDx = wp.x - pos.x;
      const wpDz = wp.z - pos.z;
      const wpDist = Math.hypot(wpDx, wpDz);

      if (wpDist <= 1.6 && this._waypointIndex < this.waypoints.length - 1) {
        this._waypointIndex += 1;
      }

      const activeWp = this.waypoints[this._waypointIndex] || this.safePoint;
      this._toTarget.set(activeWp.x - pos.x, 0, activeWp.z - pos.z);
      if (this._toTarget.lengthSq() > 1e-4) {
        this._toTarget.normalize();
      }

      // Add gentle avoidance away from any nearby threat blocking the escape route
      if (nearestThreat && nearestThreatDistSq < 6.5 * 6.5 && nearestThreatDistSq > 0.01) {
        this._awayThreat.set(
          pos.x - nearestThreat.position.x,
          0,
          pos.z - nearestThreat.position.z
        ).normalize();
        const threatWeight = 1 - Math.sqrt(nearestThreatDistSq) / 6.5;
        this._toTarget.addScaledVector(this._awayThreat, threatWeight * 0.85).normalize();
      }

      const stepDist = this.evacuateSpeed * delta;
      pos.x += this._toTarget.x * stepDist;
      this.world.resolveCollision(pos, this.colliderRadius);
      pos.z += this._toTarget.z * stepDist;
      this.world.resolveCollision(pos, this.colliderRadius);
      if (isInsideMagicGateRestrictedZone(pos.x, pos.z)) {
        // Keep fleeing civilians outside the Magic Gate lockdown cordon
        pos.x = MAGIC_GATE_RESTRICTED_ZONE.maxX + 0.15;
        this.world.resolveCollision(pos, this.colliderRadius);
      }
      pos.y = this.world.getGroundHeight(pos.x, pos.z);

      // Smoothly face evacuation heading
      if (this._toTarget.lengthSq() > 1e-4) {
        const targetYaw = Math.atan2(this._toTarget.x, this._toTarget.z);
        const diff = Math.atan2(
          Math.sin(targetYaw - this.root.rotation.y),
          Math.cos(targetYaw - this.root.rotation.y)
        );
        this.root.rotation.y += diff * (1 - Math.exp(-10 * delta));
      }

      // Fallback anti-stuck step: advance waypoint toward main avenue or safe zone if blocked
      const moved = pos.distanceTo(this._lastPos);
      this._lastPos.copy(pos);
      if (moved < 0.008 * Math.max(delta * 60, 0.5)) {
        this._stuckTimer += delta;
        if (this._stuckTimer > 1.25 && this._waypointIndex < this.waypoints.length - 1) {
          this._waypointIndex += 1;
          this._stuckTimer = 0;
        }
      } else {
        this._stuckTimer = 0;
      }

      this._playClip('SPRINT', { fade: 0.14, timeScale: 0.92 });
    }
  }

  _enterSafeState() {
    this.state = CivilianState.SAFE;
    // Turn back toward central crossroads inside the Sanctuary safe zone
    const dx = -this.root.position.x;
    const dz = -this.root.position.z;
    if (dx * dx + dz * dz > 1e-4) {
      this.root.rotation.y = Math.atan2(dx, dz);
    }
    this._playClip('IDLE', { fade: 0.22, timeScale: 1.0 });
    this._onStateChange?.(this);
    this._onReachedSafety?.(this);
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.mixer.stopAllAction();
    this._shadowDisc.geometry?.dispose();
    this._shadowDisc.material?.dispose();
    if (this.root.parent) {
      this.root.parent.remove(this.root);
    }
  }

  /**
   * Attach proportioned head, neck, and dark hair cap meshes onto `Head` & `neck_01` bones
   * because Quaternius Peasant outfit GLTFs ship body/arms/legs/feet without a modular head mesh.
   */
  _attachStylizedHead(modelRoot, label = '') {
    const headBone = modelRoot.getObjectByName('Head');
    const neckBone = modelRoot.getObjectByName('neck_01');
    if (!headBone || headBone.getObjectByName('CivilianHeadFill')) return;

    const isFemale = /resident|merchant|female|plaza citizen/i.test(label) && !/worker|bystander|district/i.test(label);
    const scaleFactor = isFemale ? 0.92 : 1.0;

    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xdab092,
      roughness: 0.72,
      metalness: 0.04,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: isFemale ? 0x261c2e : 0x1b1926,
      roughness: 0.65,
      metalness: 0.08,
    });

    const headGroup = new THREE.Group();
    headGroup.name = 'CivilianHeadFill';

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skinMat);
    cranium.position.set(0, 0.068 * scaleFactor, -0.01 * scaleFactor);
    cranium.scale.set(0.084 * scaleFactor, 0.098 * scaleFactor, 0.09 * scaleFactor);
    cranium.castShadow = true;
    headGroup.add(cranium);

    const jaw = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), skinMat);
    jaw.position.set(0, -0.004 * scaleFactor, -0.006 * scaleFactor);
    jaw.scale.set(0.068 * scaleFactor, 0.06 * scaleFactor, 0.072 * scaleFactor);
    jaw.castShadow = true;
    headGroup.add(jaw);

    const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), hairMat);
    hairCrown.position.set(0, 0.088 * scaleFactor, -0.024 * scaleFactor);
    hairCrown.scale.set(0.09 * scaleFactor, 0.092 * scaleFactor, 0.096 * scaleFactor);
    hairCrown.castShadow = true;
    headGroup.add(hairCrown);

    if (isFemale) {
      const hairBack = new THREE.Mesh(new THREE.CylinderGeometry(0.072 * scaleFactor, 0.056 * scaleFactor, 0.14 * scaleFactor, 12), hairMat);
      hairBack.position.set(0, 0.018 * scaleFactor, -0.065 * scaleFactor);
      hairBack.rotation.x = 0.18;
      hairBack.castShadow = true;
      headGroup.add(hairBack);
    }

    headBone.add(headGroup);

    if (neckBone && !neckBone.getObjectByName('CivilianNeckFill')) {
      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.046 * scaleFactor, 0.054 * scaleFactor, 0.115 * scaleFactor, 14),
        skinMat
      );
      neck.name = 'CivilianNeckFill';
      neck.position.set(0, 0.045 * scaleFactor, -0.004 * scaleFactor);
      neck.castShadow = true;
      neckBone.add(neck);
    }
  }

  _createContactShadow() {
    const geo = new THREE.CircleGeometry(0.38, 16);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x03050d,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.02;
    return mesh;
  }
}
