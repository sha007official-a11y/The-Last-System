/**
 * Final Campaign Ending & Credits Screen displayed when the Hero restores
 * THE LAST SYSTEM by clearing Mission 05, passing its final Python challenge,
 * and activating the glowing Victory Seal in the Royal Fortress Throne Sanctum.
 */
export class FinalEndingScreen {
  /**
   * @param {object} options
   * @param {HTMLElement | null} options.root
   * @param {() => void} [options.onReturnToMissions]
   * @param {() => void} [options.onReturnToTitle]
   * @param {() => void} [options.onCreditsComplete]
   * @param {number} [options.creditsDurationMs=7000]
   */
  constructor({
    root,
    onReturnToMissions = null,
    onReturnToTitle = null,
    onCreditsComplete = null,
    creditsDurationMs = 7000,
  }) {
    this.root = root;
    this._missionsBtn = root?.querySelector('#final-ending-missions-btn') || null;
    this._titleBtn = root?.querySelector('#final-ending-title-btn') || null;
    this._creditsProgressFill = root?.querySelector('#final-ending-credits-fill') || null;

    this._onReturnToMissions = onReturnToMissions;
    this._onReturnToTitle = onReturnToTitle;
    this._onCreditsComplete = onCreditsComplete;
    this._creditsDurationMs = Math.max(1500, creditsDurationMs);
    this._creditsTimer = null;
    this._creditsDispatched = false;
    this.isOpen = false;

    this._missionsBtn?.addEventListener('click', () => {
      if (!this.isOpen) return;
      this.close();
      this._onReturnToMissions?.();
    });

    this._titleBtn?.addEventListener('click', () => {
      if (!this.isOpen) return;
      this.close();
      this._onReturnToTitle?.();
    });
  }

  _clearCreditsTimer() {
    if (this._creditsTimer) {
      window.clearTimeout(this._creditsTimer);
      this._creditsTimer = null;
    }
    if (this._creditsProgressFill) {
      this._creditsProgressFill.style.transition = 'none';
      this._creditsProgressFill.style.width = '0%';
    }
  }

  open({ triggerPostCredits = true } = {}) {
    if (!this.root) return;
    this._clearCreditsTimer();
    this._creditsDispatched = false;
    this.isOpen = true;
    this.root.hidden = false;
    this.root.classList.add('is-visible');
    this.root.setAttribute('aria-hidden', 'false');
    this._missionsBtn?.focus();

    if (triggerPostCredits && this._onCreditsComplete) {
      if (this._creditsProgressFill) {
        this._creditsProgressFill.style.transition = 'none';
        this._creditsProgressFill.style.width = '0%';
        // Force reflow so the CSS transition plays from 0% to 100% smoothly
        void this._creditsProgressFill.offsetWidth;
        this._creditsProgressFill.style.transition = `width ${this._creditsDurationMs}ms linear`;
        this._creditsProgressFill.style.width = '100%';
      }
      this._creditsTimer = window.setTimeout(() => {
        if (!this.isOpen || this._creditsDispatched) return;
        this._creditsDispatched = true;
        this._creditsTimer = null;
        this.close();
        this._onCreditsComplete?.();
      }, this._creditsDurationMs);
    }
  }

  close() {
    this._clearCreditsTimer();
    this.isOpen = false;
    if (!this.root) return;
    this.root.hidden = true;
    this.root.classList.remove('is-visible');
    this.root.setAttribute('aria-hidden', 'true');
  }
}
