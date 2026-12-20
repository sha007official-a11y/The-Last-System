import * as THREE from 'three';
import { PlayerAnimState } from '../player/PlayerAnimation.js';

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Reusable hybrid cutscene orchestrator supporting 3D camera trajectories,
 * character pose/walk tracks, 2D manga overlays, and System directives.
 * Story beats are supplied at runtime once explicitly authored.
 */
export class CutsceneDirector {
  /**
   * @param {object} options
   * @param {THREE.PerspectiveCamera} options.camera
   * @param {import('../character/PlayerCharacter.js').PlayerCharacter} options.player
   * @param {import('./MangaOverlay.js').MangaOverlay} options.overlay
   * @param {Array<object>} [options.beats]
   * @param {(beat: object, rawT: number) => void} [options.onBeatUpdate]
   * @param {(beat: object) => void} [options.onBeatChange]
   * @param {() => void} options.onComplete
   */
  constructor({ camera, player, overlay, beats = [], onBeatUpdate, onBeatChange, onComplete }) {
    this.camera = camera;
    this.player = player;
    this.overlay = overlay;
    this.beats = beats;
    this._onBeatUpdate = onBeatUpdate;
    this._onBeatChange = onBeatChange;
    this._onComplete = onComplete;

    this.active = false;
    this._beatIndex = 0;
    this._beatElapsed = 0;

    this._camPos = new THREE.Vector3();
    this._camLook = new THREE.Vector3();
    this._fromPos = new THREE.Vector3();
    this._toPos = new THREE.Vector3();
    this._fromLook = new THREE.Vector3();
    this._toLook = new THREE.Vector3();
    this._moveFrom = new THREE.Vector3();
    this._moveTo = new THREE.Vector3();
  }

  /**
   * Begin playing a supplied list of story beats.
   * @param {Array<object>} [beats]
   */
  start(beats = this.beats) {
    this.beats = beats || [];
    if (this.beats.length === 0) {
      this._finish();
      return;
    }
    this.active = true;
    this._beatIndex = 0;
    this._beatElapsed = 0;
    this.overlay.setVisible(true);
    this._enterBeat(0);
  }

  /**
   * Skip directly to normal gameplay.
   */
  skip() {
    if (!this.active) return;
    this._finish();
  }

  /**
   * Advance dialogue or proceed to the next story beat when user confirms.
   */
  advance() {
    if (!this.active) return;
    if (this.overlay.completeTypewriterIfActive()) {
      return;
    }

    const nextIndex = this._beatIndex + 1;
    if (nextIndex >= this.beats.length) {
      this._finish();
      return;
    }
    this._enterBeat(nextIndex);
  }

  /**
   * Step camera choreography, character locomotion, and timed beats.
   * @param {number} delta
   * @param {number} _elapsed
   */
  update(delta, _elapsed) {
    if (!this.active) return;

    this._beatElapsed += delta;
    this.overlay.update(delta);

    const beat = this.beats[this._beatIndex];
    if (!beat) {
      this._finish();
      return;
    }

    const duration = beat.duration || 3.5;
    const rawT = THREE.MathUtils.clamp(this._beatElapsed / duration, 0, 1);
    const smoothT = easeInOutCubic(rawT);

    if (beat.camera) {
      this._camPos.lerpVectors(this._fromPos, this._toPos, smoothT);
      this._camLook.lerpVectors(this._fromLook, this._toLook, smoothT);
      this.camera.position.copy(this._camPos);
      this.camera.lookAt(this._camLook);
    }

    if (beat.playerMove) {
      const walkEnd = beat.playerMove.walkUntilProgress ?? 0.78;
      const moveT = THREE.MathUtils.clamp(rawT / walkEnd, 0, 1);
      const easedMove = easeInOutCubic(moveT);
      this.player.root.position.lerpVectors(this._moveFrom, this._moveTo, easedMove);
      this.player.root.rotation.y = beat.playerMove.yaw;

      if (this.player.animation) {
        if (moveT < 0.96) {
          this.player.animation.setMoveSpeed(2.0, 2.2, 5.0, 7.6);
          this.player.animation.transitionTo(PlayerAnimState.WALK, 0.16);
        } else {
          this.player.animation.setMoveSpeed(0, 2.2, 5.0, 7.6);
          this.player.animation.transitionTo(PlayerAnimState.IDLE, 0.22);
        }
      }
    }

    this.player.update(delta, this.player.root.position.y);

    if (this._onBeatUpdate) {
      this._onBeatUpdate(beat, rawT);
    }

    if (beat.autoAdvance && this._beatElapsed >= duration) {
      this.advance();
    }
  }

  _enterBeat(index) {
    this._beatIndex = index;
    this._beatElapsed = 0;

    const beat = this.beats[index];
    this.overlay.renderBeat(beat);
    if (this._onBeatChange) {
      this._onBeatChange(beat);
    }

    if (beat.camera) {
      this._fromPos.set(...beat.camera.fromPos);
      this._toPos.set(...beat.camera.toPos);
      this._fromLook.set(...beat.camera.fromLook);
      this._toLook.set(...beat.camera.toLook);
      this.camera.position.copy(this._fromPos);
      this.camera.lookAt(this._fromLook);
    }

    if (beat.playerPose) {
      this.player.root.position.set(...beat.playerPose.position);
      this.player.root.rotation.y = beat.playerPose.yaw;
      if (this.player.animation) {
        this.player.animation.setMoveSpeed(beat.playerPose.walkSpeed || 0, 2.2, 5.0, 7.6);
        this.player.animation.transitionTo(beat.playerPose.animState || PlayerAnimState.IDLE, 0.16);
      }
    }

    if (beat.playerMove) {
      this._moveFrom.set(...beat.playerMove.from);
      this._moveTo.set(...beat.playerMove.to);
      this.player.root.position.copy(this._moveFrom);
      this.player.root.rotation.y = beat.playerMove.yaw;
      if (this.player.animation) {
        this.player.animation.setMoveSpeed(2.0, 2.2, 5.0, 7.6);
        this.player.animation.transitionTo(PlayerAnimState.WALK, 0.12);
      }
    }
  }

  _finish() {
    this.active = false;
    this.overlay.setVisible(false);
    if (this.player.animation) {
      this.player.animation.setMoveSpeed(0, 2.2, 5.0, 7.6);
      this.player.animation.transitionTo(PlayerAnimState.IDLE, 0.12);
    }
    this._onComplete?.();
  }
}
