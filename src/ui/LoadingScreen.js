/**
 * Dedicated full-screen Mission Transition & World Loading overlay for THE LAST SYSTEM.
 * Displays brand title, rotating spinner, real loading step progress (never fake 100%),
 * destination mission name, and a clear RETRY / RETURN TO MENU error state on load failure.
 */
export class LoadingScreen {
  /**
   * @param {HTMLElement | null} root
   */
  constructor(root) {
    this.root = root;
    this._statusEl = root?.querySelector('#loading-status-text') || null;
    this._titleEl = root?.querySelector('#loading-mission-title') || null;
    this._detailEl = root?.querySelector('#loading-step-detail') || null;
    this._spinnerWrapEl = root?.querySelector('#loading-spinner-wrap') || null;
    this._progressTrackEl = root?.querySelector('#loading-progress-track') || null;
    this._progressFillEl = root?.querySelector('#loading-progress-fill') || null;
    this._errorBoxEl = root?.querySelector('#loading-error-box') || null;
    this._errorMsgEl = root?.querySelector('#loading-error-message') || null;
    this._retryBtn = root?.querySelector('#loading-retry-btn') || null;
    this._menuBtn = root?.querySelector('#loading-menu-btn') || null;

    this._onRetry = null;
    this._onReturnToMenu = null;
    this._visible = false;
    this._hasError = false;

    this._retryBtn?.addEventListener('click', () => {
      if (this._retryBtn.disabled) return;
      this._onRetry?.();
    });

    this._menuBtn?.addEventListener('click', () => {
      if (this._menuBtn.disabled) return;
      this._onReturnToMenu?.();
    });
  }

  get isVisible() {
    return this._visible;
  }

  get hasError() {
    return this._hasError;
  }

  /**
   * Show the loading screen for a mission launch or portal transition.
   * @param {{
   *   missionLabel?: string,
   *   missionTitle?: string,
   *   statusText?: string,
   *   detailText?: string,
   *   progress?: number | null,
   * }} [options]
   */
  show({
    missionLabel = '',
    missionTitle = '',
    statusText = 'LOADING NEXT MISSION...',
    detailText = 'Preparing world assets...',
    progress = null,
  } = {}) {
    if (!this.root) return;

    this._visible = true;
    this._hasError = false;
    this._onRetry = null;
    this._onReturnToMenu = null;

    const fullTitle =
      missionLabel && missionTitle
        ? `${missionLabel} – ${missionTitle}`
        : missionTitle || missionLabel || 'PREPARING SECTOR';

    if (this._statusEl) this._statusEl.textContent = statusText;
    if (this._titleEl) this._titleEl.textContent = fullTitle;
    if (this._detailEl) {
      this._detailEl.textContent = detailText;
      this._detailEl.hidden = false;
    }
    if (this._spinnerWrapEl) this._spinnerWrapEl.hidden = false;
    if (this._errorBoxEl) this._errorBoxEl.hidden = true;
    if (this._errorMsgEl) this._errorMsgEl.textContent = '';

    this.setProgress(progress, detailText);

    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }

    this.root.classList.remove('is-error');
    this.root.classList.add('is-visible');
    this.root.setAttribute('aria-hidden', 'false');
  }

  /**
   * Update loading stage detail and optional real milestone fraction (0..1) or indeterminate (null).
   * Never reports 100% prematurely.
   * @param {number | null} fraction
   * @param {string} [detailText]
   */
  setProgress(fraction, detailText = '') {
    if (detailText && this._detailEl) {
      this._detailEl.textContent = detailText;
    }
    if (!this._progressTrackEl || !this._progressFillEl) return;

    if (typeof fraction === 'number' && Number.isFinite(fraction)) {
      const clamped = Math.max(0.05, Math.min(1, fraction));
      this._progressTrackEl.classList.remove('is-indeterminate');
      this._progressFillEl.style.width = `${Math.round(clamped * 100)}%`;
    } else {
      this._progressTrackEl.classList.add('is-indeterminate');
      this._progressFillEl.style.width = '';
    }
  }

  /**
   * Switch loading screen into a clear recoverable error state with RETRY and RETURN TO MENU.
   * @param {string} message
   * @param {{ onRetry?: () => void, onReturnToMenu?: () => void }} [actions]
   */
  showError(message, { onRetry = null, onReturnToMenu = null } = {}) {
    if (!this.root) return;
    this._visible = true;
    this._hasError = true;
    this._onRetry = onRetry;
    this._onReturnToMenu = onReturnToMenu;

    if (this._statusEl) this._statusEl.textContent = 'MISSION TRANSITION FAILED';
    if (this._detailEl) this._detailEl.hidden = true;
    if (this._spinnerWrapEl) this._spinnerWrapEl.hidden = true;
    if (this._errorMsgEl) {
      this._errorMsgEl.textContent =
        message || 'Failed to load the destination mission environment. You can retry or return to the menu.';
    }
    if (this._errorBoxEl) this._errorBoxEl.hidden = false;
    if (this._retryBtn) {
      this._retryBtn.hidden = typeof onRetry !== 'function';
      this._retryBtn.disabled = typeof onRetry !== 'function';
    }
    if (this._menuBtn) {
      this._menuBtn.hidden = typeof onReturnToMenu !== 'function';
      this._menuBtn.disabled = typeof onReturnToMenu !== 'function';
    }

    this.root.classList.add('is-visible', 'is-error');
    this.root.setAttribute('aria-hidden', 'false');
  }

  /**
   * Hide the loading screen once the destination scene & party are fully ready.
   */
  hide() {
    if (!this.root) return;
    this._visible = false;
    this._hasError = false;
    this._onRetry = null;
    this._onReturnToMenu = null;
    this.root.classList.remove('is-visible', 'is-error');
    this.root.setAttribute('aria-hidden', 'true');
  }
}
