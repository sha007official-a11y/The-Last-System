import {
  getMissionPythonChallenge,
  isMissionChallengeConfigured,
} from '../data/pythonChallengesCatalog.js';
import { runChallengeSubmission } from '../python/PythonSandbox.js';

/**
 * Shared Python Coding Challenge Modal used across both:
 *  - Post-boss mission exit gate verification (`open(missionId)`)
 *  - Character Max HP upgrade validation (`openCustomChallenge(challengeSpec)`)
 * Reuses `PythonSandbox.runChallengeSubmission` and existing `.py-*` styles cleanly.
 */
export class PythonChallengeModal {
  /**
   * @param {object} options
   * @param {HTMLElement | null} options.root
   * @param {(key: string, results: object) => void} [options.onPassed]
   * @param {(key: string) => void} [options.onProceedAfterPass]
   * @param {(key: string | null) => void} [options.onCancel]
   */
  constructor({
    root,
    onPassed = null,
    onProceedAfterPass = null,
    onCancel = null,
    onValidateSubmission = null,
  }) {
    this.root = root;
    this._onPassed = onPassed;
    this._onProceedAfterPass = onProceedAfterPass;
    this._onCancel = onCancel;
    this._onValidateSubmission = onValidateSubmission;
    this._isValidatingRemote = false;

    this.isOpen = false;
    this._missionId = null;
    this._customChallenge = null;
    this._draftKey = null;
    this._autoAdvanceOnPass = true;
    this._passBannerSuffix = '';
    this._continueButtonLabel = '';
    this._activeCallbacks = null;
    this._drafts = new Map();
    this._results = null;
    this._showHint = false;
    this._isSolvedTransitioning = false;
    this._transitionTimer = null;
    this._collectedFragments = [];
    this._missingFragments = [];
    this._hasAllFragments = true;
    this._gateBlockedReason = '';
    this._rejectMessage = '';

    this._bindEvents();
  }

  _bindEvents() {
    if (!this.root) return;

    this.root.addEventListener('click', (ev) => {
      const target = ev.target;
      if (!(target instanceof HTMLElement)) return;
      const actionBtn = target.closest('[data-mpy-action]');
      if (!actionBtn) return;
      this._handleAction(actionBtn.getAttribute('data-mpy-action'));
    });

    this.root.addEventListener('keydown', (ev) => {
      const target = ev.target;
      if (
        target instanceof HTMLTextAreaElement &&
        target.id === 'mission-py-code-editor' &&
        ev.key === 'Tab'
      ) {
        ev.preventDefault();
        const start = target.selectionStart;
        const end = target.selectionEnd;
        target.value = `${target.value.slice(0, start)}    ${target.value.slice(end)}`;
        target.selectionStart = target.selectionEnd = start + 4;
      }
    });
  }

  /**
   * Open modal for a post-boss Mission Python Challenge Gate.
   * Shows a clear unavailable state (with portal kept locked) if challenge content is not yet configured.
   */
  open(
    missionId,
    {
      previouslyPassed = false,
      collectedFragments = [],
      missingFragments = [],
      hasAllFragments = true,
    } = {}
  ) {
    if (!this.root) return false;
    const rawChallenge = getMissionPythonChallenge(missionId);
    const isConfigured = isMissionChallengeConfigured(rawChallenge);
    const isFinalMission = missionId === 'mission-05';
    const finalBlockedByFragments = Boolean(
      isFinalMission && rawChallenge?.requiresAllFragments && !hasAllFragments
    );
    const challenge = isConfigured
      ? rawChallenge
      : {
          id: `unconfigured_${missionId || 'mission'}`,
          missionId,
          title: `${String(missionId || 'MISSION').toUpperCase()} // PYTHON CHALLENGE PENDING`,
          challengeType: 'Unavailable · Awaiting Challenge Content',
          description:
            'Official Python challenge description and test cases have not been uploaded for this mission yet. The exit portal remains sealed until configured test cases are provided and passed.',
          starterCode: '# Challenge test cases awaiting upload.\n',
          hint: 'Upload or configure this mission challenge via configureMissionPythonChallenges().',
          displayInput: 'Not configured',
          displayExpected: 'Not configured',
          testCases: [],
          unavailable: true,
        };

    return this._openInternal({
      challenge,
      draftKey: missionId || challenge.id,
      missionId,
      previouslyPassed,
      autoAdvanceOnPass: isConfigured && !finalBlockedByFragments,
      passBannerSuffix: isFinalMission
        ? 'FINAL ASSEMBLY VERIFIED — VICTORY SEAL UNLOCKED'
        : 'EXIT PORTAL & CODE FRAGMENT UNLOCKED',
      continueButtonLabel: isFinalMission ? 'PROCEED TO VICTORY SEAL →' : 'PROCEED TO PORTAL →',
      callbacks: null,
      collectedFragments: Array.isArray(collectedFragments) ? collectedFragments : [],
      missingFragments: Array.isArray(missingFragments) ? missingFragments : [],
      hasAllFragments: Boolean(hasAllFragments),
      gateBlockedReason: finalBlockedByFragments ? 'MISSING_FRAGMENTS' : '',
    });
  }

  /**
   * Open modal for a custom configurable Python challenge (e.g. Character HP Upgrade).
   */
  openCustomChallenge(
    challenge,
    {
      draftKey = challenge?.id || 'custom',
      autoAdvanceOnPass = false,
      passBannerSuffix = 'READY TO CONFIRM UPGRADE',
      continueButtonLabel = 'PROCEED TO CONFIRM UPGRADE →',
      onValidateSubmission = null,
      onPassed = null,
      onProceedAfterPass = null,
      onCancel = null,
    } = {}
  ) {
    if (!this.root || !challenge) return false;
    return this._openInternal({
      challenge,
      draftKey,
      missionId: null,
      previouslyPassed: false,
      autoAdvanceOnPass,
      passBannerSuffix,
      continueButtonLabel,
      callbacks: { onValidateSubmission, onPassed, onProceedAfterPass, onCancel },
    });
  }

  _openInternal({
    challenge,
    draftKey,
    missionId,
    previouslyPassed,
    autoAdvanceOnPass,
    passBannerSuffix,
    continueButtonLabel,
    callbacks,
    collectedFragments = [],
    missingFragments = [],
    hasAllFragments = true,
    gateBlockedReason = '',
  }) {
    this._clearTransitionTimer();
    this._missionId = missionId;
    this._customChallenge = missionId ? null : challenge;
    this._draftKey = draftKey;
    this._autoAdvanceOnPass = Boolean(autoAdvanceOnPass);
    this._passBannerSuffix = passBannerSuffix;
    this._continueButtonLabel = continueButtonLabel;
    this._activeCallbacks = callbacks;
    this._collectedFragments = collectedFragments;
    this._missingFragments = missingFragments;
    this._hasAllFragments = hasAllFragments;
    this._gateBlockedReason = gateBlockedReason;
    this._rejectMessage = '';

    if (!this._drafts.has(draftKey)) {
      this._drafts.set(draftKey, challenge.starterCode || '');
    }
    this._results = null;
    this._showHint = false;
    this._isSolvedTransitioning = false;
    this._previouslyPassed = Boolean(previouslyPassed);

    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }

    this.isOpen = true;
    this.root.hidden = false;
    this.root.setAttribute('aria-hidden', 'false');
    this.render();
    this.root.querySelector('#mission-py-code-editor')?.focus();
    return true;
  }

  _getCurrentChallenge() {
    if (this._customChallenge) return this._customChallenge;
    return this._missionId ? getMissionPythonChallenge(this._missionId) : null;
  }

  close({ resetDraftResult = false } = {}) {
    if (!this.root) return;
    this._clearTransitionTimer();
    this.isOpen = false;
    this._isSolvedTransitioning = false;
    if (resetDraftResult) {
      this._results = null;
    }
    this.root.hidden = true;
    this.root.setAttribute('aria-hidden', 'true');
  }

  cancel() {
    if (!this.isOpen) return;
    if (this._isSolvedTransitioning) {
      this._finishSolvedTransition();
      return;
    }
    const key = this._missionId || this._draftKey;
    const cancelCb = this._activeCallbacks?.onCancel || this._onCancel;
    this.close();
    cancelCb?.(key);
  }

  _clearTransitionTimer() {
    if (this._transitionTimer) {
      window.clearTimeout(this._transitionTimer);
      this._transitionTimer = null;
    }
  }

  _finishSolvedTransition() {
    this._clearTransitionTimer();
    if (!this.isOpen) return;
    const key = this._missionId || this._draftKey;
    const proceedCb = this._activeCallbacks?.onProceedAfterPass || this._onProceedAfterPass;
    this.close();
    proceedCb?.(key);
  }

  async _handleAction(action) {
    const challenge = this._getCurrentChallenge();
    if (!challenge) return;

    if (action === 'close') {
      this.cancel();
      return;
    }

    if (action === 'proceed-portal') {
      if (this._results?.allPassed) {
        this._finishSolvedTransition();
      }
      return;
    }

    if (this._isSolvedTransitioning || this._isValidatingRemote) return;

    if (action === 'toggle-hint') {
      const editor = this.root.querySelector('#mission-py-code-editor');
      if (editor) this._drafts.set(this._draftKey, editor.value);
      this._showHint = !this._showHint;
      this.render();
      return;
    }

    if (action === 'reset-code') {
      this._drafts.set(this._draftKey, challenge.starterCode || '');
      this._results = null;
      this.render();
      return;
    }

    if (action === 'run-python') {
      if (!isMissionChallengeConfigured(challenge) || this._gateBlockedReason) {
        return;
      }
      const editor = this.root.querySelector('#mission-py-code-editor');
      const code = editor ? editor.value : '';
      this._drafts.set(this._draftKey, code);
      this._rejectMessage = '';

      let res = null;
      const customValidator = this._activeCallbacks?.onValidateSubmission;
      const validator = this._missionId ? this._onValidateSubmission : customValidator;
      if (typeof validator === 'function') {
        this._isValidatingRemote = true;
        this.render();
        try {
          res = await validator(this._missionId || this._draftKey, code, challenge);
        } catch (err) {
          this._rejectMessage = err?.message || 'Server validation failed. Please try again.';
          this._isValidatingRemote = false;
          this.render();
          return;
        } finally {
          this._isValidatingRemote = false;
        }
      }

      if (!res) {
        res = runChallengeSubmission(challenge, code);
      }
      this._results = res;

      if (res.allPassed) {
        const passCb = this._activeCallbacks?.onPassed || this._onPassed;
        const key = this._missionId || this._draftKey;
        const passOutcome = passCb?.(key, res);
        if (passOutcome && typeof passOutcome === 'object' && passOutcome.ok === false) {
          this._rejectMessage = `VALIDATION REJECTED (${passOutcome.reason || 'UNTRUSTED_RESULT'}). NO UNLOCK OR FRAGMENT AWARDED.`;
          this.render();
          return;
        }
        this._isSolvedTransitioning = true;
        this.render();
        if (this._autoAdvanceOnPass) {
          this._transitionTimer = window.setTimeout(() => {
            this._finishSolvedTransition();
          }, 650);
        }
        return;
      }

      this.render();
    }
  }

  render() {
    if (!this.root || !this.isOpen) return;
    const card = this.root.querySelector('.py-modal__card');
    const challenge = this._getCurrentChallenge();
    if (!card || !challenge) return;

    const draft = this._drafts.get(this._draftKey) ?? challenge.starterCode ?? '';
    const isConfigured = isMissionChallengeConfigured(challenge);
    const isBlockedByMissingFragments = this._gateBlockedReason === 'MISSING_FRAGMENTS';
    const editorLocked =
      this._isSolvedTransitioning ||
      this._isValidatingRemote ||
      !isConfigured ||
      isBlockedByMissingFragments;
    const res = this._results;

    const unavailableBanner = !isConfigured
      ? `
        <div id="mission-py-results" class="py-results" role="status" aria-live="polite">
          <div class="py-results__banner is-fail">
            CHALLENGE NOT CONFIGURED — PORTAL REMAINS LOCKED UNTIL OFFICIAL TEST CASES ARE PROVIDED AND PASSED.
          </div>
        </div>
      `
      : isBlockedByMissingFragments
        ? `
          <div id="mission-py-results" class="py-results" role="status" aria-live="polite">
            <div class="py-results__banner is-fail">
              FINAL CHALLENGE LOCKED — COLLECT ALL FOUR CODE FRAGMENTS FIRST. MISSING: ${this._escapeHtml(
                this._missingFragments.map((f) => `${f.name} (${f.missionId})`).join(', ') || 'Unknown'
              )}
            </div>
          </div>
        `
        : '';

    const rejectBanner = this._rejectMessage
      ? `
        <div class="py-results__banner is-fail">${this._escapeHtml(this._rejectMessage)}</div>
      `
      : '';

    const finalFragmentsHtml =
      challenge.isFinalAssemblyChallenge && this._hasAllFragments && this._collectedFragments.length === 4
        ? `
          <div id="final-fragments-reference" class="py-fragments-ref" aria-label="Collected Code Fragments">
            <div class="py-fragments-ref__title">COLLECTED CODE FRAGMENTS (ORIGINAL REFERENCE · UNMODIFIED ORDER 1 → 4)</div>
            <div class="py-fragments-ref__grid">
              ${this._collectedFragments
                .map(
                  (frag) => `
                <article class="py-frag-card">
                  <div class="py-frag-card__head">
                    <strong>${this._escapeHtml(frag.name)}</strong>
                    <span>${this._escapeHtml(frag.missionId.toUpperCase())}</span>
                  </div>
                  <pre class="py-frag-card__code"><code>${this._escapeHtml(frag.code)}</code></pre>
                </article>
              `
                )
                .join('')}
            </div>
          </div>
        `
        : '';

    const rewardPreviewHtml =
      !challenge.isFinalAssemblyChallenge && challenge.rewardFragmentName
        ? `<div class="py-reward-note"><strong>FRAGMENT REWARD:</strong> ${this._escapeHtml(challenge.rewardFragmentName)} (awarded only after all test cases pass)</div>`
        : '';

    const engineNoteHtml = challenge.engineNote
      ? `<div class="py-engine-note">${this._escapeHtml(challenge.engineNote)}</div>`
      : '';

    const resultsHtml = res
      ? `
        <div id="mission-py-results" class="py-results" role="status" aria-live="polite">
          ${rejectBanner}
          <div class="py-results__banner ${res.allPassed && !this._rejectMessage ? 'is-pass' : 'is-fail'}">
            ${
              res.allPassed && !this._rejectMessage
                ? `ALL TEST CASES PASSED! (${res.passedCount}/${res.totalCount}) — ${this._escapeHtml(this._passBannerSuffix)}`
                : `TESTS FAILED (${res.passedCount}/${res.totalCount}) — FIX ERRORS AND RETRY (NO RESOURCES/UNLOCKS APPLIED)`
            }
          </div>
          ${res.results
            .map(
              (r) => `
            <div class="py-case ${r.passed ? 'is-pass' : 'is-fail'}">
              <div class="py-case__head">
                <strong>${this._escapeHtml(r.label)}</strong>
                <span>${r.passed ? 'PASS' : 'FAIL'}</span>
              </div>
              <div class="py-case__io">
                <span>Expected: <code>${this._escapeHtml(r.expectedOutput)}</code></span>
                <span>Actual: <code>${this._escapeHtml(r.actualOutput)}</code></span>
              </div>
              ${r.error ? `<div class="py-case__err">${this._escapeHtml(r.error)}</div>` : ''}
            </div>
          `
            )
            .join('')}
        </div>
      `
      : '';

    const replayNote = this._previouslyPassed
      ? '<span class="py-type-badge py-type-badge--replay">REPLAY VERIFICATION</span>'
      : '';

    card.innerHTML = `
      <header class="py-head">
        <div>
          <span class="py-type-badge">${this._escapeHtml(challenge.challengeType)}</span>
          ${replayNote}
          <h2 id="mission-py-chal-title" class="py-title">${this._escapeHtml(challenge.title)}</h2>
        </div>
        <button id="mission-py-close-btn" type="button" class="inv-btn inv-btn--ghost" data-mpy-action="close">
          CLOSE [ESC]
        </button>
      </header>

      <p class="py-desc">${this._escapeHtml(challenge.description)}</p>
      ${rewardPreviewHtml}
      ${engineNoteHtml}
      <div class="py-example">
        <span>Sample Input: <code>${this._escapeHtml(challenge.displayInput)}</code></span>
        <span>Expected Output: <code>${this._escapeHtml(challenge.displayExpected)}</code></span>
      </div>

      ${finalFragmentsHtml}

      ${this._showHint ? `<div class="py-hint"><strong>HINT:</strong> ${this._escapeHtml(challenge.hint)}</div>` : ''}

      <label for="mission-py-code-editor" class="py-editor-label">
        ${
          challenge.isFinalAssemblyChallenge
            ? 'FINAL ASSEMBLY DEBUG EDITOR (4 Assembled Fragments · Fix the Errors & Run Tests)'
            : 'PYTHON DEBUG EDITOR (Fix the Errors in the Supplied Program & Run Tests)'
        }
      </label>
      <textarea
        id="mission-py-code-editor"
        class="py-editor"
        spellcheck="false"
        ${editorLocked ? 'readonly' : ''}
      >${this._escapeHtml(draft)}</textarea>

      <div class="py-actions">
        <button
          id="mission-py-run-btn"
          type="button"
          class="inv-btn inv-btn--primary"
          data-mpy-action="run-python"
          ${editorLocked ? 'disabled' : ''}
        >RUN CODE</button>
        <button
          id="mission-py-hint-btn"
          type="button"
          class="inv-btn inv-btn--ghost"
          data-mpy-action="toggle-hint"
          ${editorLocked ? 'disabled' : ''}
        >HINT</button>
        <button
          id="mission-py-reset-btn"
          type="button"
          class="inv-btn inv-btn--ghost"
          data-mpy-action="reset-code"
          ${editorLocked ? 'disabled' : ''}
        >RESET CODE</button>
        ${
          res?.allPassed && !this._rejectMessage
            ? `<button id="mission-py-continue-btn" type="button" class="inv-btn inv-btn--confirm" data-mpy-action="proceed-portal">${this._escapeHtml(this._continueButtonLabel)}</button>`
            : ''
        }
      </div>

      ${unavailableBanner || resultsHtml}
    `;
  }

  _escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}
