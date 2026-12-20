import { TeamApiClient } from '../team/TeamApiClient.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function formatTimestamp(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

export function formatDuration(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return 'Unknown (interrupted)';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function buildTeamProgressSummaryHtml(teamSummary, previousSession = null) {
  const prev = previousSession ?? teamSummary?.previousSession ?? null;
  const prevStatus = !prev
    ? 'No previous session recorded'
    : prev.status === 'ended' && prev.endedAt
      ? `Ended (${formatDuration(prev.durationMs)})`
      : 'Interrupted / unconfirmed';

  return `
    <div class="team-summary-grid">
      <div><span class="ts-k">Team Name</span><strong class="ts-v">${esc(teamSummary?.teamName || '—')}</strong></div>
      <div><span class="ts-k">Current Mission</span><strong class="ts-v">${esc(teamSummary?.currentLevelLabel || 'Mission 1')}</strong></div>
      <div><span class="ts-k">Completed Missions</span><strong class="ts-v">${esc(`${teamSummary?.completedCount ?? 0} / ${teamSummary?.totalMissions ?? 5}`)}</strong></div>
      <div><span class="ts-k">Fragments Collected</span><strong class="ts-v">${esc(teamSummary?.fragmentsLabel || '0/4')}</strong></div>
      <div><span class="ts-k">Campaign Status</span><strong class="ts-v">${teamSummary?.campaignCompleted ? 'Completed' : 'In Progress'}</strong></div>
      <div><span class="ts-k">Most Recent Activity</span><strong class="ts-v">${esc(formatTimestamp(teamSummary?.lastActivityAt))}</strong></div>
    </div>
    <div class="team-session-box">
      <div class="team-session-box__title">PREVIOUS SESSION</div>
      ${
        prev
          ? `
            <div class="team-session-row"><span>Started</span><strong>${esc(formatTimestamp(prev.startedAt))}</strong></div>
            <div class="team-session-row"><span>Ended</span><strong>${prev.endedAt ? esc(formatTimestamp(prev.endedAt)) : 'Not recorded (interrupted)'}</strong></div>
            <div class="team-session-row"><span>Duration / Status</span><strong>${esc(prevStatus)}</strong></div>
          `
          : `<p class="team-login-help">No previous session recorded for this team yet.</p>`
      }
    </div>
  `;
}

/**
 * Simple Team-Name-Only Entry Screen matching THE LAST SYSTEM aesthetic.
 * Requires no password, access code, or admin system.
 * When an existing team resumes, displays ONLY that team's own saved progress before entering.
 */
export class TeamLoginScreen {
  /**
   * @param {object} options
   * @param {HTMLElement} options.root
   * @param {(payload: { team: object, missionProgress: object, session: object, previousSession: object | null, isNewTeam: boolean }) => void} options.onAuthenticated
   */
  constructor({ root, onAuthenticated }) {
    this.root = root;
    this._onAuthenticated = onAuthenticated;
    this._entryView = root.querySelector('#team-entry-view');
    this._resumeView = root.querySelector('#team-resume-view');
    this._resumeBody = root.querySelector('#team-resume-body');
    this._resumeContinueBtn = root.querySelector('#team-resume-continue-btn');
    this._resumeSwitchBtn = root.querySelector('#team-resume-switch-btn');

    this._form = root.querySelector('#team-login-form');
    this._nameInput = root.querySelector('#team-name-input');
    this._submitBtn = root.querySelector('#team-login-submit-btn');
    this._errorEl = root.querySelector('#team-login-error');
    this._isSubmitting = false;
    this._pendingPayload = null;
    this.isVisible = true;

    this._form?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      this._handleSubmit();
    });

    this._resumeContinueBtn?.addEventListener('click', () => {
      if (!this._pendingPayload) return;
      const payload = this._pendingPayload;
      this._pendingPayload = null;
      this.setVisible(false);
      this._onAuthenticated?.(payload);
    });

    this._resumeSwitchBtn?.addEventListener('click', async () => {
      this._pendingPayload = null;
      await TeamApiClient.endSession().catch(() => {});
      this._showEntryForm();
    });
  }

  _showEntryForm() {
    if (this._entryView) this._entryView.hidden = false;
    if (this._resumeView) this._resumeView.hidden = true;
    this._clearError();
    this._setBusy(false);
    window.setTimeout(() => this._nameInput?.focus(), 60);
  }

  _showResumeSummary(data) {
    this._pendingPayload = data;
    if (this._entryView) this._entryView.hidden = true;
    if (this._resumeView) this._resumeView.hidden = false;
    if (this._resumeBody) {
      this._resumeBody.innerHTML = buildTeamProgressSummaryHtml(data.team, data.previousSession);
    }
    this._resumeContinueBtn?.focus();
  }

  setVisible(visible) {
    this.isVisible = Boolean(visible);
    this.root.hidden = !this.isVisible;
    this.root.classList.toggle('is-hidden', !this.isVisible);
    this.root.setAttribute('aria-hidden', String(!this.isVisible));
    if (this.isVisible) {
      this._pendingPayload = null;
      this._showEntryForm();
    }
  }

  showError(message) {
    if (!this._errorEl) return;
    this._errorEl.textContent = message;
    this._errorEl.hidden = false;
  }

  _clearError() {
    if (!this._errorEl) return;
    this._errorEl.textContent = '';
    this._errorEl.hidden = true;
  }

  _setBusy(busy) {
    this._isSubmitting = busy;
    if (this._submitBtn) {
      this._submitBtn.disabled = busy;
      this._submitBtn.textContent = busy ? 'STARTING...' : 'START GAME';
    }
    if (this._nameInput) this._nameInput.disabled = busy;
  }

  _validateClient(teamName) {
    const cleaned = teamName.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 2 || cleaned.length > 32) {
      return 'Team name must be between 2 and 32 characters.';
    }
    if (!/^[A-Za-z0-9 _\-'.]+$/.test(cleaned)) {
      return 'Team name may only use letters, numbers, spaces, -, _, \', or .';
    }
    return null;
  }

  async _handleSubmit() {
    if (this._isSubmitting) return;
    this._clearError();

    const teamName = this._nameInput?.value || '';
    const err = this._validateClient(teamName);
    if (err) {
      this.showError(err);
      return;
    }

    this._setBusy(true);
    try {
      const data = await TeamApiClient.enterTeam(teamName);
      if (data.isNewTeam) {
        this.setVisible(false);
        this._onAuthenticated?.(data);
      } else {
        this._showResumeSummary(data);
      }
    } catch (e) {
      if (e?.name === 'TypeError' || e?.status === 502 || e?.status === 503 || e?.status === 504) {
        this.showError(
          'Unable to reach the game server (/api). Start it with `npm run server` and try again.'
        );
      } else {
        this.showError(e?.message || 'Unable to start team session. Please try again.');
      }
    } finally {
      this._setBusy(false);
    }
  }
}
