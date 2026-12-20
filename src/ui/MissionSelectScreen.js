import { CAMPAIGN_MISSIONS, MissionStatus } from '../data/missionsCatalog.js';

const PLACEHOLDER_SVGS = Object.freeze({
  'magic-gate': `
    <svg viewBox="0 0 320 200" class="mission-art-svg" aria-hidden="true">
      <defs>
        <radialGradient id="mgGlow" cx="50%" cy="54%" r="48%">
          <stop offset="0%" stop-color="#c084fc" stop-opacity="0.92"/>
          <stop offset="52%" stop-color="#7c3aed" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="#090b12" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="320" height="200" fill="url(#mgGlow)"/>
      <path d="M92 190 V88 C92 40 228 40 228 88 V190" fill="none" stroke="#9333ea" stroke-width="5" stroke-opacity="0.72"/>
      <path d="M110 190 V94 C110 58 210 58 210 94 V190" fill="none" stroke="#60a5fa" stroke-width="1.5" stroke-dasharray="6 6" stroke-opacity="0.7"/>
      <ellipse cx="160" cy="112" rx="34" ry="52" fill="#a855f7" fill-opacity="0.22" stroke="#c084fc" stroke-width="1.5"/>
    </svg>
  `,
  'abyss-ruins': `
    <svg viewBox="0 0 320 200" class="mission-art-svg" aria-hidden="true">
      <path d="M40 190 L76 36 H98 L108 190 Z" fill="#171928"/>
      <path d="M280 190 L244 36 H222 L212 190 Z" fill="#171928"/>
      <polygon points="160,34 188,100 160,166 132,100" fill="none" stroke="#a855f7" stroke-width="2" stroke-opacity="0.7"/>
      <polygon points="160,54 176,100 160,146 144,100" fill="#7c3aed" fill-opacity="0.28" stroke="#60a5fa" stroke-width="1.2"/>
      <line x1="20" y1="184" x2="300" y2="184" stroke="#60a5fa" stroke-opacity="0.35" stroke-width="1"/>
    </svg>
  `,
  'system-cipher': `
    <svg viewBox="0 0 320 200" class="mission-art-svg" aria-hidden="true">
      <circle cx="160" cy="100" r="64" fill="none" stroke="#60a5fa" stroke-opacity="0.48" stroke-width="1.5" stroke-dasharray="8 6"/>
      <circle cx="160" cy="100" r="46" fill="none" stroke="#c084fc" stroke-opacity="0.72" stroke-width="1.5"/>
      <rect x="132" y="72" width="56" height="56" transform="rotate(45 160 100)" fill="#3b82f6" fill-opacity="0.14" stroke="#93c5fd" stroke-width="1.4"/>
      <circle cx="160" cy="100" r="10" fill="#c084fc" fill-opacity="0.8"/>
    </svg>
  `,
  'violet-eclipse': `
    <svg viewBox="0 0 320 200" class="mission-art-svg" aria-hidden="true">
      <defs>
        <radialGradient id="ecGlow" cx="50%" cy="48%" r="48%">
          <stop offset="0%" stop-color="#e879f9" stop-opacity="0.65"/>
          <stop offset="60%" stop-color="#581c87" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="#07080d" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="320" height="200" fill="url(#ecGlow)"/>
      <circle cx="160" cy="96" r="44" fill="#07080d" stroke="#c084fc" stroke-width="2.4"/>
      <path d="M96 96 Q160 66 224 96 Q160 126 96 96 Z" fill="none" stroke="#f97316" stroke-opacity="0.62" stroke-width="1.4"/>
    </svg>
  `,
});

/**
 * Controls the dedicated Mission Selection and Mission Briefing UI overlay,
 * cleanly separated from Three.js world and combat logic.
 */
export class MissionSelectScreen {
  /**
   * @param {object} options
   * @param {HTMLElement} options.root
   * @param {HTMLElement | null} [options.transitionOverlay]
   * @param {() => void} options.onBackToHome
   * @param {(missionId: string) => void} [options.onStartMission]
   * @param {(missionId: string) => string} [options.getMissionStatus]
   */
  constructor({
    root,
    transitionOverlay = null,
    onBackToHome,
    onStartMission = null,
    getMissionStatus = null,
    onOpenEvolution = null,
    onOpenInventory = null,
  }) {
    this.root = root;
    this.transitionOverlay = transitionOverlay;
    this._onBackToHome = onBackToHome;
    this._onStartMission = onStartMission;
    this._getMissionStatus = getMissionStatus;
    this._onOpenEvolution = onOpenEvolution;
    this._onOpenInventory = onOpenInventory;

    this._viewMode = 'select'; // 'select' | 'briefing'
    this._selectedMissionId = CAMPAIGN_MISSIONS[0].id;
    this._briefingMissionId = null;

    this._selectViewEl = root.querySelector('#mission-select-view');
    this._briefingViewEl = root.querySelector('#mission-briefing-view');
    this._cardsGridEl = root.querySelector('#missions-cards-grid');
    this._ambientParticlesEl = root.querySelector('#mission-ambient-particles');
    this._lockedNoticeEl = root.querySelector('#mission-locked-notice');
    this._lockedNoticeTextEl = root.querySelector('#mission-locked-notice-text');
    this._inventoryBtn = root.querySelector('#missions-inventory-btn');
    this._evolutionBtn = root.querySelector('#missions-evolution-btn');
    this._backHomeBtn = root.querySelector('#missions-back-home-btn');

    // Briefing elements
    this._briefingNumberEl = root.querySelector('#briefing-mission-number');
    this._briefingTitleEl = root.querySelector('#briefing-mission-title');
    this._briefingImageEl = root.querySelector('#briefing-poster-img');
    this._briefingStoryEl = root.querySelector('#briefing-story-text');
    this._briefingObjectivesSectionEl = root.querySelector('#briefing-objectives-section');
    this._briefingObjectivesEl = root.querySelector('#briefing-objectives-list');
    this._backMissionsBtn = root.querySelector('#briefing-back-missions-btn');
    this._startMissionBtn = root.querySelector('#briefing-start-mission-btn');
    this._briefingNoticeEl = root.querySelector('#briefing-status-notice');

    this._cardButtons = new Map();
    this._noticeTimer = null;
    this._isLaunching = false;
    this._reducedMotionQuery =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    this._initAmbientParticles();
    this._renderMissionCards();
    this._bindEvents();
    this._updateCardSelectionUI();
    this._syncSubView();
  }

  _initAmbientParticles() {
    if (!this._ambientParticlesEl || this._ambientParticlesEl.childElementCount > 0) return;

    // Lightweight CSS-animated violet/blue energy motes behind the cards (paused when hidden)
    const motes = [
      { left: 6, top: 76, size: 3, dur: 11.5, delay: -2.1, drift: 22, hue: 'violet' },
      { left: 13, top: 54, size: 2, dur: 13.8, delay: -7.4, drift: -18, hue: 'blue' },
      { left: 19, top: 84, size: 4, dur: 10.6, delay: -4.8, drift: 16, hue: 'violet' },
      { left: 26, top: 68, size: 2, dur: 14.2, delay: -9.3, drift: -24, hue: 'violet' },
      { left: 32, top: 44, size: 3, dur: 12.4, delay: -1.5, drift: 20, hue: 'blue' },
      { left: 39, top: 81, size: 2, dur: 11.1, delay: -6.2, drift: -14, hue: 'violet' },
      { left: 46, top: 58, size: 4, dur: 15.0, delay: -10.4, drift: 24, hue: 'violet' },
      { left: 52, top: 74, size: 2, dur: 10.9, delay: -3.7, drift: -20, hue: 'blue' },
      { left: 58, top: 49, size: 3, dur: 13.3, delay: -8.1, drift: 18, hue: 'violet' },
      { left: 65, top: 86, size: 3, dur: 12.0, delay: -5.5, drift: -22, hue: 'violet' },
      { left: 71, top: 62, size: 2, dur: 14.6, delay: -11.2, drift: 16, hue: 'blue' },
      { left: 77, top: 78, size: 4, dur: 11.4, delay: -2.9, drift: -18, hue: 'violet' },
      { left: 84, top: 52, size: 2, dur: 13.0, delay: -6.8, drift: 22, hue: 'blue' },
      { left: 89, top: 82, size: 3, dur: 10.4, delay: -4.1, drift: -16, hue: 'violet' },
      { left: 94, top: 64, size: 2, dur: 14.8, delay: -9.9, drift: 14, hue: 'violet' },
      { left: 49, top: 36, size: 3, dur: 12.8, delay: -7.0, drift: -12, hue: 'blue' },
    ];

    const frag = document.createDocumentFragment();
    for (const mote of motes) {
      const el = document.createElement('span');
      el.className = `mission-mote mission-mote--${mote.hue}`;
      el.style.left = `${mote.left}%`;
      el.style.top = `${mote.top}%`;
      el.style.width = `${mote.size}px`;
      el.style.height = `${mote.size}px`;
      el.style.setProperty('--mote-dur', `${mote.dur}s`);
      el.style.setProperty('--mote-delay', `${mote.delay}s`);
      el.style.setProperty('--mote-drift', `${mote.drift}px`);
      frag.appendChild(el);
    }
    this._ambientParticlesEl.appendChild(frag);
  }

  /**
   * Show or hide the entire Mission Selection / Briefing overlay cleanly.
   * @param {boolean} visible
   */
  setVisible(visible) {
    const wasVisible = this.root.classList.contains('is-visible');
    this.root.classList.toggle('is-visible', visible);
    this.root.setAttribute('aria-hidden', String(!visible));
    if (visible && !wasVisible) {
      this._isLaunching = false;
      this._clearLockedNotice();
      this._clearBriefingNotice();
      this.refreshStatuses();
      const previewId =
        typeof window !== 'undefined' && !this._consumedPreviewQuery
          ? new URLSearchParams(window.location.search).get('previewBriefing')
          : null;
      if (previewId && this.previewBriefing(previewId)) {
        this._consumedPreviewQuery = true;
        return;
      }
      this._viewMode = 'select';
      this._briefingMissionId = null;
      this._syncSubView();
      this.root.scrollTop = 0;
    }
  }

  /**
   * Toggle loading/launching state on the Start Mission button and show real launch errors if any.
   * @param {boolean} launching
   * @param {string} [errorMessage='']
   */
  setLaunching(launching, errorMessage = '') {
    this._isLaunching = Boolean(launching);
    if (this._startMissionBtn) {
      this._startMissionBtn.disabled = this._isLaunching;
      if (this._isLaunching) {
        this._startMissionBtn.textContent = 'LOADING WORLD...';
      } else {
        const activeMission = CAMPAIGN_MISSIONS.find((m) => m.id === this._briefingMissionId);
        const liveStatus = activeMission ? this._resolveMissionStatus(activeMission) : MissionStatus.AVAILABLE;
        this._startMissionBtn.textContent =
          liveStatus === MissionStatus.LOCKED
            ? 'SECTOR LOCKED'
            : liveStatus === MissionStatus.COMPLETED
              ? 'REPLAY MISSION'
              : 'START MISSION';
      }
    }
    if (errorMessage && this._briefingNoticeEl) {
      this._briefingNoticeEl.textContent = errorMessage;
      this._briefingNoticeEl.classList.add('is-visible');
    }
  }

  /**
   * Play a brief cinematic violet-energy portal fade around UI phase switches.
   * @param {() => (void | Promise<void>)} midpointCallback
   */
  async playVioletTransition(midpointCallback) {
    const fx = this.transitionOverlay;
    if (!fx) {
      await midpointCallback();
      return;
    }
    fx.classList.add('is-active');
    try {
      await new Promise((r) => window.setTimeout(r, 240));
      await midpointCallback();
      await new Promise((r) => window.setTimeout(r, 260));
    } finally {
      fx.classList.remove('is-active');
    }
  }

  /**
   * Current UI view snapshot for verification & state inspection.
   */
  getSnapshot() {
    return {
      visible: this.root.classList.contains('is-visible'),
      viewMode: this._viewMode,
      selectedMissionId: this._selectedMissionId,
      briefingMissionId: this._briefingMissionId,
      cardCount: this._cardButtons.size,
      lockedNoticeVisible: Boolean(this._lockedNoticeEl?.classList.contains('is-visible')),
      briefingNoticeText: this._briefingNoticeEl?.textContent?.trim() || '',
    };
  }

  /**
   * Re-render mission card statuses & currently open briefing badge from persisted progression.
   */
  refreshStatuses() {
    this._renderMissionCards();
    this._updateCardSelectionUI();
    if (this._viewMode === 'briefing' && this._briefingMissionId) {
      const m = CAMPAIGN_MISSIONS.find((item) => item.id === this._briefingMissionId);
      if (m) this._openMissionBriefing(m);
    }
  }

  _resolveMissionStatus(mission) {
    if (typeof this._getMissionStatus === 'function') {
      return this._getMissionStatus(mission.id) || mission.status;
    }
    return mission.status;
  }

  updateProgressionBadge(progSnap) {
    if (!this._evolutionBtn || !progSnap) return;
    const lv = String(progSnap.level).padStart(2, '0');
    const pts = progSnap.upgradePoints || 0;
    this._evolutionBtn.textContent =
      pts > 0 ? `EVOLUTION · LV. ${lv} (+${pts} PT)` : `EVOLUTION · LV. ${lv}`;
  }

  _renderMissionCards() {
    if (!this._cardsGridEl) return;
    this._cardsGridEl.innerHTML = '';
    this._cardButtons.clear();

    for (const mission of CAMPAIGN_MISSIONS) {
      const liveStatus = this._resolveMissionStatus(mission);
      const isCompleted = liveStatus === MissionStatus.COMPLETED;
      const isAvailable = liveStatus === MissionStatus.AVAILABLE;
      const isPlayable = isAvailable || isCompleted;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `mission-card ${isCompleted ? 'is-completed is-available' : isAvailable ? 'is-available' : 'is-locked'}`;
      card.dataset.missionId = mission.id;
      card.dataset.status = liveStatus;

      const objectPos = mission.imagePosition || '50% 42%';
      const mediaHtml = mission.posterImage
        ? `<img src="${mission.posterImage}" alt="${mission.title} artwork" class="mission-card__img" style="object-position: ${objectPos};" loading="eager" />`
        : `<div class="mission-card__placeholder mission-card__placeholder--${mission.artVariant}">${PLACEHOLDER_SVGS[mission.artVariant] || ''}</div>`;

      const unlockedLabel = mission.id === 'mission-01' ? 'AVAILABLE' : 'UNLOCKED';
      const statusBadge = isCompleted
        ? '<span class="mission-badge mission-badge--completed">COMPLETED</span>'
        : isAvailable
          ? `<span class="mission-badge mission-badge--available">${unlockedLabel}</span>`
          : '<span class="mission-badge mission-badge--locked">LOCKED</span>';

      const lockSeal = isPlayable
        ? ''
        : `
          <div class="mission-card__lock-overlay" aria-hidden="true">
            <span class="mission-lock-glyph">&#128274;</span>
            <span class="mission-lock-tag">LOCKED</span>
          </div>
        `;

      const ctaText = isCompleted
        ? 'REPLAY BRIEFING →'
        : isAvailable
          ? 'OPEN BRIEFING →'
          : 'SECTOR LOCKED';

      card.innerHTML = `
        <div class="mission-card__media">
          ${mediaHtml}
          <div class="mission-card__media-scrim"></div>
        </div>
        <div class="mission-card__sheen" aria-hidden="true"></div>
        <div class="mission-card__topbar">
          <span class="mission-card__num">${mission.label}</span>
          ${statusBadge}
        </div>
        ${lockSeal}
        <div class="mission-card__bottom">
          <div class="mission-card__body">
            <h2 class="mission-card__title">${mission.title}</h2>
            <p class="mission-card__desc">${mission.description}</p>
          </div>
          <div class="mission-card__footer">
            <span class="mission-card__fragment">${mission.fragmentLabel || 'FINAL ASSEMBLY'}</span>
            <span class="mission-card__cta">${ctaText}</span>
          </div>
        </div>
      `;

      // 3D subtle tilt & holographic aura tracking on pointer hover
      card.addEventListener('pointermove', (event) => {
        if (this._reducedMotionQuery?.matches) return;
        const rect = card.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const px = ((event.clientX - rect.left) / rect.width) * 100;
        const py = ((event.clientY - rect.top) / rect.height) * 100;
        const nx = px / 100 - 0.5;
        const ny = py / 100 - 0.5;
        card.style.setProperty('--tilt-y', `${(nx * 7.5).toFixed(2)}deg`);
        card.style.setProperty('--tilt-x', `${(-ny * 5.5).toFixed(2)}deg`);
        card.style.setProperty('--glow-x', `${px.toFixed(1)}%`);
        card.style.setProperty('--glow-y', `${py.toFixed(1)}%`);
      });

      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--tilt-y', '0deg');
        card.style.setProperty('--tilt-x', '0deg');
        card.style.setProperty('--glow-x', '50%');
        card.style.setProperty('--glow-y', '40%');
      });

      card.addEventListener('keydown', (event) => this._handleCardKeydown(event, mission.id));
      card.addEventListener('click', () => this._handleMissionCardClick(mission));

      this._cardsGridEl.appendChild(card);
      this._cardButtons.set(mission.id, card);
    }
  }

  _bindEvents() {
    this._inventoryBtn?.addEventListener('click', () => {
      this._onOpenInventory?.();
    });

    this._evolutionBtn?.addEventListener('click', () => {
      this._onOpenEvolution?.();
    });

    this._backHomeBtn?.addEventListener('click', () => {
      this._clearLockedNotice();
      this.playVioletTransition(() => {
        this._onBackToHome();
      });
    });

    this._backMissionsBtn?.addEventListener('click', () => {
      if (this._isLaunching) return;
      this._clearBriefingNotice();
      this._viewMode = 'select';
      this._briefingMissionId = null;
      this._syncSubView();
      this.root.scrollTop = 0;
    });

    this._startMissionBtn?.addEventListener('click', () => {
      if (this._isLaunching) return;
      const activeMission = CAMPAIGN_MISSIONS.find((m) => m.id === this._briefingMissionId);
      const liveStatus = activeMission ? this._resolveMissionStatus(activeMission) : MissionStatus.LOCKED;

      if (!activeMission || liveStatus === MissionStatus.LOCKED) {
        if (this._briefingNoticeEl) {
          this._briefingNoticeEl.textContent =
            'SYSTEM LOCK // Complete previous missions to unlock this sector.';
          this._briefingNoticeEl.classList.add('is-visible');
        }
        return;
      }

      if (typeof this._onStartMission === 'function') {
        this._clearBriefingNotice();
        this._onStartMission(activeMission.id);
        return;
      }

      if (this._briefingNoticeEl) {
        this._briefingNoticeEl.textContent =
          'SYSTEM NOTICE // Gameplay integration coming next phase.';
        this._briefingNoticeEl.classList.add('is-visible');
      }
    });

    window.addEventListener('keydown', (event) => {
      if (!this.root.classList.contains('is-visible')) return;
      if (event.key === 'Escape') {
        if (this._isLaunching) return;
        event.preventDefault();
        if (this._viewMode === 'briefing') {
          this._clearBriefingNotice();
          this._viewMode = 'select';
          this._briefingMissionId = null;
          this._syncSubView();
        } else {
          this._clearLockedNotice();
          this.playVioletTransition(() => {
            this._onBackToHome();
          });
        }
      }
    });
  }

  _handleCardKeydown(event, missionId) {
    const cards = Array.from(this._cardButtons.values());
    const idx = cards.findIndex((el) => el.dataset.missionId === missionId);
    if (idx === -1 || cards.length === 0) return;

    let nextIdx = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIdx = (idx + 1) % cards.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIdx = (idx - 1 + cards.length) % cards.length;
    } else if (event.key === 'Home') {
      nextIdx = 0;
    } else if (event.key === 'End') {
      nextIdx = cards.length - 1;
    }

    if (nextIdx !== -1) {
      event.preventDefault();
      cards[nextIdx]?.focus();
    }
  }

  _handleMissionCardClick(mission) {
    this._selectedMissionId = mission.id;
    this._updateCardSelectionUI();

    const liveStatus = this._resolveMissionStatus(mission);
    if (liveStatus === MissionStatus.LOCKED) {
      this._showLockedNotice(
        `${mission.label} (${mission.title}) is locked. Defeat the previous mission's boss and pass its Python challenge to unlock this sector.`
      );
      return;
    }

    this._clearLockedNotice();
    this._openMissionBriefing(mission);
  }

  /**
   * Programmatically display any mission's dynamic full-bleed briefing layout for UI verification.
   * Does not modify mission unlock state or progression rules.
   * @param {string} missionId
   * @returns {boolean}
   */
  previewBriefing(missionId) {
    const mission = CAMPAIGN_MISSIONS.find((m) => m.id === missionId);
    if (!mission) return false;
    this._selectedMissionId = mission.id;
    this._updateCardSelectionUI();
    this._openMissionBriefing(mission);
    return true;
  }

  _openMissionBriefing(mission) {
    if (!mission) return;
    this._briefingMissionId = mission.id;
    this._viewMode = 'briefing';
    this._clearBriefingNotice();

    const liveStatus = this._resolveMissionStatus(mission);
    const isLocked = liveStatus === MissionStatus.LOCKED;
    const isCompleted = liveStatus === MissionStatus.COMPLETED;

    if (this._briefingNumberEl) {
      this._briefingNumberEl.textContent = `${mission.label} // ${liveStatus}`;
      this._briefingNumberEl.classList.toggle('briefing-badge--locked', isLocked);
      this._briefingNumberEl.classList.toggle('briefing-badge--completed', isCompleted);
    }
    if (this._briefingTitleEl) {
      this._briefingTitleEl.textContent = mission.title;
    }
    const briefingArt = mission.briefingImage || mission.posterImage;
    if (this._briefingImageEl && briefingArt) {
      this._briefingImageEl.src = briefingArt;
      this._briefingImageEl.alt = `${mission.title} briefing artwork`;
      this._briefingImageEl.style.objectPosition =
        mission.briefingPosition || mission.imagePosition || '50% 34%';
    }
    if (this._briefingStoryEl) {
      this._briefingStoryEl.textContent = mission.briefing?.story || mission.description;
    }

    const objectives = mission.briefing?.objectives || [];
    if (this._briefingObjectivesSectionEl) {
      this._briefingObjectivesSectionEl.hidden = objectives.length === 0;
    }
    if (this._briefingObjectivesEl) {
      this._briefingObjectivesEl.innerHTML = '';
      objectives.forEach((objText, index) => {
        const li = document.createElement('li');
        li.className = 'briefing-objective-item';
        li.innerHTML = `
          <span class="briefing-objective-num">${index + 1}.</span>
          <span>${objText}</span>
        `;
        this._briefingObjectivesEl.appendChild(li);
      });
    }

    if (this._startMissionBtn) {
      this._startMissionBtn.textContent = isLocked
        ? 'SECTOR LOCKED'
        : isCompleted
          ? 'REPLAY MISSION'
          : 'START MISSION';
      this._startMissionBtn.classList.toggle('is-locked', isLocked);
    }

    this._syncSubView();
    this.root.scrollTop = 0;
  }

  _updateCardSelectionUI() {
    for (const [id, el] of this._cardButtons.entries()) {
      const isSelected = id === this._selectedMissionId;
      el.classList.toggle('is-selected', isSelected);
      el.setAttribute('aria-current', isSelected ? 'true' : 'false');
    }
  }

  _showLockedNotice(message) {
    if (!this._lockedNoticeEl || !this._lockedNoticeTextEl) return;
    this._lockedNoticeTextEl.textContent = message;
    this._lockedNoticeEl.classList.add('is-visible');
    if (this._noticeTimer) window.clearTimeout(this._noticeTimer);
    this._noticeTimer = window.setTimeout(() => {
      this._clearLockedNotice();
    }, 4500);
  }

  _clearLockedNotice() {
    if (this._noticeTimer) {
      window.clearTimeout(this._noticeTimer);
      this._noticeTimer = null;
    }
    this._lockedNoticeEl?.classList.remove('is-visible');
  }

  _clearBriefingNotice() {
    if (this._briefingNoticeEl) {
      this._briefingNoticeEl.classList.remove('is-visible');
      this._briefingNoticeEl.textContent = '';
    }
  }

  _syncSubView() {
    const isBriefing = this._viewMode === 'briefing';
    this.root.classList.toggle('is-briefing-mode', isBriefing);
    if (this._selectViewEl) {
      this._selectViewEl.hidden = isBriefing;
    }
    if (this._briefingViewEl) {
      this._briefingViewEl.hidden = !isBriefing;
    }
  }
}
