/**
 * Lightweight procedural Web Audio synthesizer for Boss cues (zero external audio files).
 * Safely no-ops if Web Audio API is unavailable or blocked before user gesture.
 */
class BossAudioSynth {
  constructor() {
    this._ctx = null;
  }

  _ensureCtx() {
    if (this._ctx) {
      if (this._ctx.state === 'suspended') {
        this._ctx.resume().catch(() => {});
      }
      return this._ctx;
    }
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      this._ctx = new AudioCtx();
      return this._ctx;
    } catch {
      return null;
    }
  }

  _tone({ startFreq, endFreq, duration, type = 'sawtooth', gain = 0.08, delay = 0 }) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(24, startFreq), now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + duration);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gain, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Audio playback non-critical
    }
  }

  playEntrance() {
    this._tone({ startFreq: 130, endFreq: 42, duration: 0.78, type: 'sawtooth', gain: 0.09 });
    this._tone({ startFreq: 210, endFreq: 68, duration: 0.6, type: 'triangle', gain: 0.07, delay: 0.08 });
  }

  playHeavyStrike() {
    this._tone({ startFreq: 190, endFreq: 55, duration: 0.28, type: 'sawtooth', gain: 0.07 });
  }

  playGroundSlam() {
    this._tone({ startFreq: 120, endFreq: 32, duration: 0.55, type: 'sine', gain: 0.12 });
    this._tone({ startFreq: 95, endFreq: 38, duration: 0.4, type: 'triangle', gain: 0.08 });
  }

  playFootstep() {
    this._tone({ startFreq: 68, endFreq: 28, duration: 0.24, type: 'sine', gain: 0.075 });
  }

  playCharge() {
    this._tone({ startFreq: 160, endFreq: 310, duration: 0.35, type: 'sawtooth', gain: 0.065 });
  }

  playEnergyNova() {
    this._tone({ startFreq: 420, endFreq: 190, duration: 0.42, type: 'sine', gain: 0.07 });
    this._tone({ startFreq: 640, endFreq: 280, duration: 0.35, type: 'triangle', gain: 0.05, delay: 0.05 });
  }

  playEnrage() {
    this._tone({ startFreq: 110, endFreq: 290, duration: 0.65, type: 'sawtooth', gain: 0.09 });
    this._tone({ startFreq: 220, endFreq: 52, duration: 0.75, type: 'triangle', gain: 0.08, delay: 0.18 });
  }

  playDefeat() {
    this._tone({ startFreq: 240, endFreq: 36, duration: 0.95, type: 'sawtooth', gain: 0.09 });
    this._tone({ startFreq: 380, endFreq: 75, duration: 0.7, type: 'sine', gain: 0.06, delay: 0.1 });
  }
}

export const bossAudio = new BossAudioSynth();
