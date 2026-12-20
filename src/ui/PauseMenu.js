/**
 * Dark-fantasy Pause Menu overlay toggled via Escape during active gameplay.
 * Provides Resume, Restart Mission, and Main Menu actions without triggering
 * mission failure or discarding persisted campaign completion.
 */
export class PauseMenu {
  /**
   * @param {object} options
   * @param {HTMLElement | null} options.root
   * @param {() => void} [options.onResume]
   * @param {() => void | Promise<void>} [options.onRestart]
   * @param {() => void} [options.onMainMenu]
   */
  constructor({ root, onResume = null, onRestart = null, onMainMenu = null, onEndSession = null }) {
    this.root = root;
    this._missionTagEl = root?.querySelector('#pause-menu-mission-tag') || null;
    this._resumeBtn = root?.querySelector('#pause-resume-btn') || null;
    this._restartBtn = root?.querySelector('#pause-restart-btn') || null;
    this._menuBtn = root?.querySelector('#pause-menu-btn') || null;
    this._endSessionBtn = root?.querySelector('#pause-end-session-btn') || null;

    this._onResume = onResume;
    this._onRestart = onRestart;
    this._onMainMenu = onMainMenu;
    this._onEndSession = onEndSession;
    this.isOpen = false;
    this._busy = false;

    this._resumeBtn?.addEventListener('click', () => {
      if (this._busy || !this.isOpen) return;
      this.close();
      this._onResume?.();
    });

    this._restartBtn?.addEventListener('click', async () => {
      if (this._busy || !this.isOpen) return;
      this._busy = true;
      this.close();
      try {
        await this._onRestart?.();
      } finally {
        this._busy = false;
      }
    });

    this._menuBtn?.addEventListener('click', () => {
      if (this._busy || !this.isOpen) return;
      this.close();
      this._onMainMenu?.();
    });

    this._endSessionBtn?.addEventListener('click', async () => {
      if (this._busy || !this.isOpen) return;
      this._busy = true;
      this.close();
      try {
        await this._onEndSession?.();
      } finally {
        this._busy = false;
      }
    });
  }

  /**
   * Open Pause Menu and display current mission context.
   * @param {{ missionLabel?: string, missionTitle?: string, hasActiveMission?: boolean }} [context]
   */
  open({ missionLabel = '', missionTitle = '', hasActiveMission = true } = {}) {
    if (!this.root) return;
    this.isOpen = true;
    this._busy = false;

    if (this._missionTagEl) {
      if (missionLabel && missionTitle) {
        this._missionTagEl.textContent = `${missionLabel} // ${missionTitle}`;
      } else {
        this._missionTagEl.textContent = missionTitle || 'ACTIVE SESSION';
      }
    }

    if (this._restartBtn) {
      this._restartBtn.textContent = hasActiveMission ? 'RESTART MISSION' : 'RESET ENCOUNTER';
    }

    this.root.hidden = false;
    this.root.classList.add('is-visible');
    this.root.setAttribute('aria-hidden', 'false');
    this._resumeBtn?.focus();
  }

  close() {
    if (!this.root || !this.isOpen) {
      this.isOpen = false;
      if (this.root) {
        this.root.hidden = true;
        this.root.classList.remove('is-visible');
        this.root.setAttribute('aria-hidden', 'true');
      }
      return;
    }
    this.isOpen = false;
    this.root.hidden = true;
    this.root.classList.remove('is-visible');
    this.root.setAttribute('aria-hidden', 'true');
  }
}
