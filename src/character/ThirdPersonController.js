import * as THREE from 'three';

/**
 * Shortest-angle interpolation between two Y-axis angles in radians.
 */
function lerpAngle(current, target, alpha) {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * alpha;
}

/**
 * Third-person character locomotion and follow camera controller.
 * Drives PlayerAnimation states (IDLE, WALK, RUN, JUMP, FALL, LAND) in sync
 * with WASD movement, Shift sprint, Space jump, ground contact, and collision.
 */
export class ThirdPersonController {
  /**
   * @param {object} options
   * @param {import('./PlayerCharacter.js').PlayerCharacter} options.player
   * @param {THREE.PerspectiveCamera} options.camera
   * @param {HTMLCanvasElement} options.domElement
   * @param {{ getGroundHeight: (x: number, z: number) => number, resolveCollision: (pos: THREE.Vector3, radius: number) => void }} options.world
   */
  constructor({ player, camera, domElement, world }) {
    this.player = player;
    this.camera = camera;
    this.domElement = domElement;
    this.world = world;

    this.enabled = false;

    // Movement tuning (responsive action-RPG speeds synchronized with PlayerAnimation & expanded city)
    this.walkSpeed = 5.6;
    this.runSpeed = 6.8;
    this.sprintSpeed = 8.7;
    this.jumpVelocity = 10.1;
    this.gravity = -24.0;

    // Camera boom tuning (yaw = 0 places camera at +Z looking North -Z over protagonist)
    this.yaw = 0;
    this.pitch = 0.28;
    this.distance = 6.2;
    this.minDistance = 3.2;
    this.maxDistance = 20.0;
    this.lookSensitivity = 0.0028;

    this._colossalFramingTarget = null;
    this._bossFramingDistBoost = 0;
    this._bossFramingLookYOffset = 0;

    this._velocityY = 0;
    this._velocityXZ = new THREE.Vector2(0, 0);
    this._currentSpeed = 0;
    this._jumpBufferTimer = 0;
    this._isRunToggled = false;
    this._isGrounded = true;
    this._airborneTime = 0;
    this._shakeIntensity = 0;
    this._keys = new Set();
    this._isDragging = false;
    this._lastPointer = { x: 0, y: 0 };

    this._cameraPos = new THREE.Vector3();
    this._cameraLookAt = new THREE.Vector3();
    this._desiredCamPos = new THREE.Vector3();
    this._desiredLookAt = new THREE.Vector3();
    this._moveDir = new THREE.Vector3();
    this._camForward = new THREE.Vector3();
    this._camRight = new THREE.Vector3();

    this._bindEvents();
  }

  /**
   * Enable or disable third-person player control and snap camera behind player on activation.
   * @param {boolean} active
   */
  setEnabled(active) {
    if (this.enabled === active) return;
    this.enabled = active;
    this._keys.clear();
    this._isDragging = false;
    this._velocityXZ.set(0, 0);
    this._currentSpeed = 0;
    this._jumpBufferTimer = 0;

    if (active) {
      this._snapCameraToPlayer();
    } else if (document.pointerLockElement === this.domElement) {
      document.exitPointerLock();
    }
  }

  /**
   * Bind an active colossal boss so camera boom & horizon pitch automatically frame both Hero and Giant Boss.
   * Also keeps Hero cleanly outside the giant boss body collider.
   * @param {object | null} boss
   */
  setColossalFramingTarget(boss) {
    this._colossalFramingTarget = boss || null;
  }

  /**
   * Reset motion state and immediately snap camera behind player (used on world transitions).
   * @param {{ yaw?: number, pitch?: number }} [options]
   */
  snapToPlayer({ yaw = this.yaw, pitch = this.pitch } = {}) {
    this.yaw = yaw;
    this.pitch = pitch;
    this._keys.clear();
    this._isDragging = false;
    this._velocityXZ.set(0, 0);
    this._velocityY = 0;
    this._currentSpeed = 0;
    this._jumpBufferTimer = 0;
    this._isGrounded = true;
    this._airborneTime = 0;
    this._shakeIntensity = 0;
    this._snapCameraToPlayer();
  }

  /**
   * Add a short damped camera shake impulse (used on strong combat hits).
   * @param {number} intensity
   */
  addCameraShake(intensity) {
    this._shakeIntensity = Math.min(0.45, Math.max(this._shakeIntensity, intensity));
  }

  /**
   * Compute current camera-relative horizontal input vector, or zero vector if idle.
   * @returns {THREE.Vector3}
   */
  getCurrentMoveDirection() {
    const inputZ =
      (this._keys.has('KeyW') || this._keys.has('ArrowUp') ? 1 : 0) -
      (this._keys.has('KeyS') || this._keys.has('ArrowDown') ? 1 : 0);
    const inputX =
      (this._keys.has('KeyD') || this._keys.has('ArrowRight') ? 1 : 0) -
      (this._keys.has('KeyA') || this._keys.has('ArrowLeft') ? 1 : 0);

    if (inputX === 0 && inputZ === 0) {
      return new THREE.Vector3(0, 0, 0);
    }

    this._camForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    this._camRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();

    return new THREE.Vector3()
      .addScaledVector(this._camForward, inputZ)
      .addScaledVector(this._camRight, inputX)
      .normalize();
  }

  /**
   * Current actual horizontal movement speed in world units/sec.
   */
  get currentSpeed() {
    return this._currentSpeed;
  }

  /**
   * True while the player is actively holding Sprint and able to move.
   */
  get isSprinting() {
    if (!this.enabled) return false;
    const animAllowsMove = this.player?.animation?.canMove ? this.player.animation.canMove() : true;
    return animAllowsMove && (this._keys.has('ShiftLeft') || this._keys.has('ShiftRight'));
  }

  /**
   * Reassign active character target cleanly during party switching.
   * @param {object} nextPlayer
   */
  setActiveCharacter(nextPlayer) {
    if (!nextPlayer || nextPlayer === this.player) return;
    this.player = nextPlayer;
    this._velocityXZ.set(0, 0);
    this._velocityY = 0;
    this._currentSpeed = 0;
    this._jumpBufferTimer = 0;
    this._isGrounded = true;
    this._airborneTime = 0;
  }

  /**
   * Step physics, collision, character facing, animation states, and third-person camera.
   * @param {number} delta
   */
  update(delta) {
    const dt = Math.min(delta, 0.05);

    if (!this.enabled) {
      const pos = this.player.root.position;
      const updateFn = this.player.updateDirect || this.player.update;
      updateFn.call(this.player, dt, this.world.getGroundHeight(pos.x, pos.z));
      return;
    }

    const anim = this.player.animation;
    const animAllowsMove = anim?.canMove ? anim.canMove() : true;
    const isAttacking = Boolean(anim?.isAttacking?.());

    const pos = this.player.root.position;
    const isSprinting = animAllowsMove && (this._keys.has('ShiftLeft') || this._keys.has('ShiftRight'));
    const isRunning =
      animAllowsMove &&
      !isSprinting &&
      (this._isRunToggled || this._keys.has('AltLeft') || this._keys.has('AltRight'));

    const inputZ = animAllowsMove
      ? (this._keys.has('KeyW') || this._keys.has('ArrowUp') ? 1 : 0) -
        (this._keys.has('KeyS') || this._keys.has('ArrowDown') ? 1 : 0)
      : 0;
    const inputX = animAllowsMove
      ? (this._keys.has('KeyD') || this._keys.has('ArrowRight') ? 1 : 0) -
        (this._keys.has('KeyA') || this._keys.has('ArrowLeft') ? 1 : 0)
      : 0;

    const hasInput = animAllowsMove && (inputX !== 0 || inputZ !== 0);

    if (hasInput) {
      this._camForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
      this._camRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();

      this._moveDir
        .set(0, 0, 0)
        .addScaledVector(this._camForward, inputZ)
        .addScaledVector(this._camRight, inputX)
        .normalize();

      const attackMoveFactor = isAttacking ? 0.55 : 1.0;
      const targetSpeed =
        (isSprinting ? this.sprintSpeed : isRunning ? this.runSpeed : this.walkSpeed) *
        attackMoveFactor;

      const desiredVx = this._moveDir.x * targetSpeed;
      const desiredVz = this._moveDir.z * targetSpeed;

      const currentSpeed = this._velocityXZ.length();
      const dot =
        currentSpeed > 0.05
          ? (this._velocityXZ.x * this._moveDir.x + this._velocityXZ.y * this._moveDir.z) /
            currentSpeed
          : 1;

      const steerRate = !this._isGrounded
        ? 7.0
        : dot < 0
          ? 21.0
          : targetSpeed > currentSpeed
            ? 15.0
            : 10.5;
      const steerAlpha = 1 - Math.exp(-steerRate * dt);

      this._velocityXZ.x = THREE.MathUtils.lerp(this._velocityXZ.x, desiredVx, steerAlpha);
      this._velocityXZ.y = THREE.MathUtils.lerp(this._velocityXZ.y, desiredVz, steerAlpha);
    } else if (this._isGrounded) {
      const decelAlpha = 1 - Math.exp(-17.5 * dt);
      this._velocityXZ.multiplyScalar(1 - decelAlpha);
      if (this._velocityXZ.lengthSq() < 0.025) {
        this._velocityXZ.set(0, 0);
      }
    } else {
      // Preserve jump momentum smoothly while airborne
      this._velocityXZ.multiplyScalar(Math.max(0, 1 - 0.65 * dt));
    }

    const startX = pos.x;
    const startZ = pos.z;

    if (this._velocityXZ.lengthSq() > 0.0001) {
      // Sub-step horizontal movement against collider radius to prevent corner tunneling when sprinting
      const stepX = this._velocityXZ.x * dt;
      const stepZ = this._velocityXZ.y * dt;
      const radius = this.player.colliderRadius || 0.42;
      const maxStep = Math.max(Math.abs(stepX), Math.abs(stepZ));
      const subSteps = Math.max(1, Math.min(4, Math.ceil(maxStep / (radius * 0.65))));
      const subDx = stepX / subSteps;
      const subDz = stepZ / subSteps;

      for (let s = 0; s < subSteps; s++) {
        const beforeX = pos.x;
        pos.x += subDx;
        this.world.resolveCollision(pos, radius);
        if (Math.abs(subDx) > 1e-4 && Math.abs(pos.x - beforeX) < Math.abs(subDx) * 0.2) {
          this._velocityXZ.x = 0;
        }

        const beforeZ = pos.z;
        pos.z += subDz;
        this.world.resolveCollision(pos, radius);
        if (Math.abs(subDz) > 1e-4 && Math.abs(pos.z - beforeZ) < Math.abs(subDz) * 0.2) {
          this._velocityXZ.y = 0;
        }
      }
    }

    // Keep Hero cleanly outside Colossal Boss body collider so Hero cannot clip inside
    const boss = this._colossalFramingTarget;
    if (boss?.isAlive && boss.position) {
      const radius = this.player.colliderRadius || 0.42;
      const bRad = (boss.colliderRadius || 1.2) + radius;
      const bdx = pos.x - boss.position.x;
      const bdz = pos.z - boss.position.z;
      const bDist = Math.hypot(bdx, bdz);
      if (bDist > 0.001 && bDist < bRad) {
        pos.x = boss.position.x + (bdx / bDist) * bRad;
        pos.z = boss.position.z + (bdz / bDist) * bRad;
        this.world.resolveCollision(pos, radius);
      }
    }

    const movedDx = pos.x - startX;
    const movedDz = pos.z - startZ;
    const movedDist = Math.hypot(movedDx, movedDz);
    const actualMoveSpeed = dt > 0 ? movedDist / dt : this._velocityXZ.length();
    this._currentSpeed = actualMoveSpeed;

    const isMoving = hasInput || actualMoveSpeed > 0.22;

    // Character faces actual direction of travel when steering is unlocked
    if (animAllowsMove && movedDist > 0.002) {
      const travelYaw = Math.atan2(movedDx, movedDz);
      const turnRate = this._isGrounded ? 17.0 : 8.0;
      const turnAlpha = 1 - Math.exp(-turnRate * dt);
      this.player.root.rotation.y = lerpAngle(this.player.root.rotation.y, travelYaw, turnAlpha);
    } else if (animAllowsMove && hasInput) {
      const targetYaw = Math.atan2(this._moveDir.x, this._moveDir.z);
      const turnAlpha = 1 - Math.exp(-17.0 * dt);
      this.player.root.rotation.y = lerpAngle(this.player.root.rotation.y, targetYaw, turnAlpha);
    }

    const wasGrounded = this._isGrounded;

    if (this._jumpBufferTimer > 0) {
      this._jumpBufferTimer = Math.max(0, this._jumpBufferTimer - dt);
    }

    // Jump & gravity (disabled during hit stun, dying, or active sword swings)
    if (animAllowsMove && !isAttacking && (this._keys.has('Space') || this._jumpBufferTimer > 0) && this._isGrounded) {
      this._velocityY = this.jumpVelocity;
      this._isGrounded = false;
      this._airborneTime = 0;
      this._jumpBufferTimer = 0;
    }

    this._velocityY += this.gravity * dt;
    pos.y += this._velocityY * dt;

    const groundY = this.world.getGroundHeight(pos.x, pos.z);
    let justLanded = false;

    if (pos.y <= groundY) {
      pos.y = groundY;
      this._velocityY = 0;
      this._isGrounded = true;
      if (!wasGrounded && this._airborneTime > 0.08) {
        justLanded = true;
      }
      this._airborneTime = 0;
    } else if (wasGrounded && pos.y - groundY <= 0.2 && this._velocityY <= 0) {
      // Stick smoothly to small downward steps/ramps (curbs & stairs) without triggering FALL
      pos.y = groundY;
      this._velocityY = 0;
      this._isGrounded = true;
      this._airborneTime = 0;
    } else {
      this._isGrounded = false;
      this._airborneTime += dt;
    }

    if (this.player.animation) {
      this.player.animation.setMoveSpeed(
        actualMoveSpeed,
        this.walkSpeed,
        this.runSpeed,
        this.sprintSpeed
      );
    }

    const updateFn = this.player.updateDirect || this.player.update;
    updateFn.call(this.player, dt, groundY, {
      isGrounded: this._isGrounded,
      isMoving,
      hasInput,
      isRunning,
      isSprinting,
      velocityY: this._velocityY,
      justLanded,
    });

    this._updateCamera(dt);
  }

  _snapCameraToPlayer() {
    this._computeDesiredCamera(this._cameraPos, this._cameraLookAt);
    this.camera.position.copy(this._cameraPos);
    this.camera.lookAt(this._cameraLookAt);
  }

  _updateCamera(delta) {
    let wantDistBoost = 0;
    let wantLookYOffset = 0;
    const boss = this._colossalFramingTarget;
    if (boss?.isAlive && boss.position) {
      const d = Math.hypot(
        boss.position.x - this.player.root.position.x,
        boss.position.z - this.player.root.position.z
      );
      if (d <= 38.0) {
        wantDistBoost = 4.4;
        wantLookYOffset = 0.85;
      }
    }
    const frameAlpha = 1 - Math.exp(-3.5 * delta);
    this._bossFramingDistBoost = THREE.MathUtils.lerp(this._bossFramingDistBoost, wantDistBoost, frameAlpha);
    this._bossFramingLookYOffset = THREE.MathUtils.lerp(
      this._bossFramingLookYOffset,
      wantLookYOffset,
      frameAlpha
    );

    this._computeDesiredCamera(this._desiredCamPos, this._desiredLookAt);

    const followAlphaXZ = 1 - Math.exp(-15.5 * delta);
    const followAlphaY = 1 - Math.exp(-11.5 * delta);

    this._cameraPos.x = THREE.MathUtils.lerp(this._cameraPos.x, this._desiredCamPos.x, followAlphaXZ);
    this._cameraPos.z = THREE.MathUtils.lerp(this._cameraPos.z, this._desiredCamPos.z, followAlphaXZ);
    this._cameraPos.y = THREE.MathUtils.lerp(this._cameraPos.y, this._desiredCamPos.y, followAlphaY);

    this._cameraLookAt.x = THREE.MathUtils.lerp(this._cameraLookAt.x, this._desiredLookAt.x, followAlphaXZ);
    this._cameraLookAt.z = THREE.MathUtils.lerp(this._cameraLookAt.z, this._desiredLookAt.z, followAlphaXZ);
    this._cameraLookAt.y = THREE.MathUtils.lerp(this._cameraLookAt.y, this._desiredLookAt.y, followAlphaY);

    this.camera.position.copy(this._cameraPos);
    if (this._shakeIntensity > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this._shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this._shakeIntensity * 0.7;
      this.camera.position.z += (Math.random() - 0.5) * this._shakeIntensity;
      this._shakeIntensity = Math.max(0, this._shakeIntensity - delta * 1.8);
    }
    this.camera.lookAt(this._cameraLookAt);
  }

  _computeDesiredCamera(outPos, outLookAt) {
    const pos = this.player.root.position;
    outLookAt.set(pos.x, pos.y + 1.45 + this._bossFramingLookYOffset, pos.z);

    const effDistance = THREE.MathUtils.clamp(
      this.distance + this._bossFramingDistBoost,
      this.minDistance,
      this.maxDistance
    );
    const cosPitch = Math.cos(this.pitch);
    const offsetX = Math.sin(this.yaw) * cosPitch * effDistance;
    const offsetY = Math.sin(this.pitch) * effDistance;
    const offsetZ = Math.cos(this.yaw) * cosPitch * effDistance;

    outPos.set(
      outLookAt.x + offsetX,
      outLookAt.y + offsetY,
      outLookAt.z + offsetZ
    );

    const groundBelowCam = this.world.getGroundHeight(outPos.x, outPos.z);
    if (outPos.y < groundBelowCam + 0.45) {
      outPos.y = groundBelowCam + 0.45;
    }

    if (typeof this.world.clampCameraPosition === 'function') {
      this.world.clampCameraPosition(outLookAt, outPos);
    }
  }

  _bindEvents() {
    window.addEventListener('keydown', (event) => {
      if (!this.enabled) return;
      this._keys.add(event.code);
      if (event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat) {
          this._jumpBufferTimer = 0.12;
        }
      } else if (event.code === 'AltLeft' || event.code === 'AltRight') {
        event.preventDefault();
      }
      if (event.code === 'KeyC' && !event.repeat) {
        this._isRunToggled = !this._isRunToggled;
      }
    });

    window.addEventListener('keyup', (event) => {
      this._keys.delete(event.code);
    });

    window.addEventListener('blur', () => {
      this._keys.clear();
      this._isDragging = false;
      this._velocityXZ.set(0, 0);
      this._currentSpeed = 0;
      this._jumpBufferTimer = 0;
    });

    this.domElement.addEventListener('contextmenu', (event) => {
      event.preventDefault();
    });

    this.domElement.addEventListener('mousedown', (event) => {
      if (!this.enabled) return;
      if (event.button === 0 || event.button === 2) {
        this._isDragging = true;
        this._lastPointer.x = event.clientX;
        this._lastPointer.y = event.clientY;
      }

      if (
        event.button === 0 &&
        document.pointerLockElement !== this.domElement &&
        this.domElement.requestPointerLock
      ) {
        try {
          const maybePromise = this.domElement.requestPointerLock();
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        } catch {
          // Fallback drag rotation remains active
        }
      }
    });

    window.addEventListener('mouseup', () => {
      this._isDragging = false;
    });

    window.addEventListener('mousemove', (event) => {
      if (!this.enabled) return;

      let dx = 0;
      let dy = 0;
      if (document.pointerLockElement === this.domElement) {
        dx = event.movementX;
        dy = event.movementY;
      } else if (this._isDragging) {
        dx = event.clientX - this._lastPointer.x;
        dy = event.clientY - this._lastPointer.y;
        this._lastPointer.x = event.clientX;
        this._lastPointer.y = event.clientY;
      } else {
        return;
      }

      this.yaw -= dx * this.lookSensitivity;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + dy * this.lookSensitivity,
        -0.25,
        1.05
      );
    });

    this.domElement.addEventListener(
      'wheel',
      (event) => {
        if (!this.enabled) return;
        event.preventDefault();
        this.distance = THREE.MathUtils.clamp(
          this.distance + event.deltaY * 0.004,
          this.minDistance,
          this.maxDistance
        );
      },
      { passive: false }
    );
  }
}
