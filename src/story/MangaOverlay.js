/**
 * Original SVG manga artwork generators (zero external copyrighted assets).
 */
const MANGA_ARTWORKS = {
  sky_rift: () => `
    <svg viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0b1026"/>
          <stop offset="55%" stop-color="#4c1d95"/>
          <stop offset="100%" stop-color="#f97316"/>
        </linearGradient>
        <linearGradient id="riftG" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#60a5fa"/>
          <stop offset="50%" stop-color="#ffffff"/>
          <stop offset="100%" stop-color="#c084fc"/>
        </linearGradient>
      </defs>
      <rect width="800" height="260" fill="url(#skyG)"/>
      <g stroke="#e0e7ff" stroke-opacity="0.16" stroke-width="1.5">
        <line x1="400" y1="115" x2="20" y2="0"/><line x1="400" y1="115" x2="780" y2="0"/>
        <line x1="400" y1="115" x2="0" y2="210"/><line x1="400" y1="115" x2="800" y2="210"/>
      </g>
      <polygon points="395,12 418,86 432,126 404,218 386,138 370,84" fill="url(#riftG)" opacity="0.92"/>
      <ellipse cx="400" cy="120" rx="54" ry="86" fill="none" stroke="#93c5fd" stroke-width="2" stroke-dasharray="10 6"/>
      <g fill="#050711">
        <rect x="0" y="168" width="90" height="92"/>
        <rect x="96" y="142" width="110" height="118"/>
        <rect x="218" y="182" width="84" height="78"/>
        <rect x="492" y="176" width="92" height="84"/>
        <rect x="596" y="136" width="108" height="124"/>
        <rect x="712" y="162" width="88" height="98"/>
      </g>
    </svg>
  `,
  citizen_ren: () => `
    <svg viewBox="0 0 420 260" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="renBg" cx="50%" cy="45%" r="65%">
          <stop offset="0%" stop-color="#312e81"/>
          <stop offset="100%" stop-color="#070a17"/>
        </radialGradient>
      </defs>
      <rect width="420" height="260" fill="url(#renBg)"/>
      <g stroke="#c084fc" stroke-opacity="0.32" stroke-width="2">
        <line x1="210" y1="110" x2="0" y2="10"/><line x1="210" y1="110" x2="420" y2="20"/>
        <line x1="210" y1="110" x2="10" y2="250"/><line x1="210" y1="110" x2="410" y2="245"/>
        <line x1="210" y1="110" x2="120" y2="0"/><line x1="210" y1="110" x2="310" y2="0"/>
      </g>
      <path d="M110 260 L145 170 L275 170 L310 260 Z" fill="#1e293b" stroke="#93c5fd" stroke-width="2"/>
      <path d="M158 148 Q210 185 262 148 L252 80 Q210 56 168 80 Z" fill="#e2e8f0" stroke="#0f172a" stroke-width="3"/>
      <path d="M152 94 L172 48 L205 64 L224 40 L256 62 L272 98 L250 86 L210 76 L172 88 Z" fill="#0f172a" stroke="#60a5fa" stroke-width="1.5"/>
      <ellipse cx="187" cy="116" rx="11" ry="7" fill="#fff" stroke="#0f172a" stroke-width="2"/>
      <circle cx="188" cy="115" r="3.5" fill="#7c3aed"/>
      <ellipse cx="233" cy="116" rx="11" ry="7" fill="#fff" stroke="#0f172a" stroke-width="2"/>
      <circle cx="232" cy="115" r="3.5" fill="#7c3aed"/>
      <ellipse cx="210" cy="144" rx="8" ry="6" fill="#0f172a"/>
    </svg>
  `,
  warden_mira: () => `
    <svg viewBox="0 0 420 260" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="miraBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#1e1b4b"/>
          <stop offset="100%" stop-color="#090d1f"/>
        </linearGradient>
      </defs>
      <rect width="420" height="260" fill="url(#miraBg)"/>
      <g stroke="#60a5fa" stroke-opacity="0.28" stroke-width="2">
        <line x1="0" y1="45" x2="420" y2="75"/><line x1="0" y1="120" x2="420" y2="150"/>
        <line x1="0" y1="190" x2="420" y2="215"/>
      </g>
      <path d="M98 260 L132 162 L288 162 L322 260 Z" fill="#172554" stroke="#60a5fa" stroke-width="2.5"/>
      <path d="M164 146 Q210 184 256 146 L250 76 Q210 52 170 76 Z" fill="#cbd5e1" stroke="#0f172a" stroke-width="3"/>
      <path d="M158 92 L180 54 L245 50 L268 92 L248 76 L178 78 Z" fill="#312e81" stroke="#c084fc" stroke-width="1.5"/>
      <rect x="171" y="98" width="78" height="24" rx="5" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
      <line x1="180" y1="110" x2="238" y2="104" stroke="#c084fc" stroke-width="3" opacity="0.85"/>
      <path d="M196 142 L224 139" stroke="#0f172a" stroke-width="3" stroke-linecap="round"/>
    </svg>
  `,
  crowd_retreat: () => `
    <svg viewBox="0 0 800 240" preserveAspectRatio="xMidYMid slice">
      <rect width="800" height="240" fill="#070a18"/>
      <polygon points="0,180 800,150 800,240 0,240" fill="#111827"/>
      <ellipse cx="400" cy="40" rx="220" ry="60" fill="#7c3aed" opacity="0.28"/>
      <g fill="#1e293b" stroke="#64748b" stroke-width="1.5">
        <circle cx="170" cy="145" r="14"/><path d="M152 218 L160 162 L182 162 L192 218 Z"/>
        <circle cx="245" cy="150" r="13"/><path d="M230 220 L236 166 L256 166 L266 220 Z"/>
        <circle cx="570" cy="148" r="13"/><path d="M554 220 L562 164 L582 164 L592 220 Z"/>
        <circle cx="645" cy="144" r="14"/><path d="M628 218 L636 160 L658 160 L668 218 Z"/>
      </g>
      <circle cx="400" cy="128" r="17" fill="#0f172a" stroke="#60a5fa" stroke-width="2.5"/>
      <path d="M368 228 L382 148 L418 148 L432 228 Z" fill="#14532d" stroke="#60a5fa" stroke-width="2.5"/>
      <path d="M376 118 L400 94 L424 118 Z" fill="#166534" stroke="#93c5fd" stroke-width="2"/>
    </svg>
  `,
  kaelen_resolve: () => `
    <svg viewBox="0 0 800 240" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="kaelenBg" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#050711"/>
          <stop offset="60%" stop-color="#1e1b4b"/>
          <stop offset="100%" stop-color="#312e81"/>
        </linearGradient>
      </defs>
      <rect width="800" height="240" fill="url(#kaelenBg)"/>
      <g stroke="#60a5fa" stroke-opacity="0.35" stroke-width="2">
        <line x1="20" y1="60" x2="780" y2="45"/><line x1="0" y1="120" x2="800" y2="108"/>
        <line x1="40" y1="185" x2="760" y2="175"/>
      </g>
      <path d="M240 240 L290 120 L480 120 L540 240 Z" fill="#14532d" stroke="#60a5fa" stroke-width="2.5"/>
      <path d="M292 128 L385 26 L488 128 L446 142 L385 78 L328 142 Z" fill="#166534" stroke="#93c5fd" stroke-width="2.5"/>
      <path d="M342 132 L385 88 L428 132 L412 162 L385 170 L358 162 Z" fill="#0b1020"/>
      <polygon points="354,124 378,120 374,132" fill="#60a5fa"/>
      <polygon points="416,124 392,120 396,132" fill="#c084fc"/>
    </svg>
  `,
};

/**
 * Controls the 2D anime/manga storytelling overlay, letterbox bars, typewriter dialogue,
 * dramatic System alert modal, and skip/advance interactions.
 */
export class MangaOverlay {
  /**
   * @param {object} options
   * @param {HTMLElement} options.root
   * @param {() => void} options.onAdvance
   * @param {() => void} options.onSkip
   */
  constructor({ root, onAdvance, onSkip }) {
    this.root = root;
    this._onAdvance = onAdvance;
    this._onSkip = onSkip;

    this._chapterTagEl = root.querySelector('#story-chapter-tag');
    this._skipBtn = root.querySelector('#story-skip-btn');
    this._centerIntroEl = root.querySelector('#story-center-intro');
    this._introNarrationEl = root.querySelector('#story-intro-narration');
    this._introSubtextEl = root.querySelector('#story-intro-subtext');

    this._dialogueWrapEl = root.querySelector('#story-dialogue-wrap');
    this._narrationStripEl = root.querySelector('#story-narration-strip');
    this._dialogueBoxEl = root.querySelector('#story-dialogue-box');
    this._speakerEl = root.querySelector('#story-speaker');
    this._lineEl = root.querySelector('#story-line');
    this._nextBtn = root.querySelector('#story-next-btn');

    this._mangaStageEl = root.querySelector('#manga-stage');
    this._mangaGridEl = root.querySelector('#manga-grid');
    this._mangaNextBtn = root.querySelector('#manga-next-btn');

    this._modalWrapEl = root.querySelector('#story-modal-wrap');
    this._modalCardEl = root.querySelector('#story-modal-card');

    this._fullLine = '';
    this._revealedChars = 0;
    this._typeSpeed = 48;
    this._isVisible = false;

    this._bindEvents();
  }

  setVisible(visible) {
    this._isVisible = visible;
    this.root.classList.toggle('is-visible', visible);
    this.root.setAttribute('aria-hidden', String(!visible));
    if (!visible) {
      this._clearAllModes();
    }
  }

  /**
   * Render a beat from openingStoryData into the 2D story UI.
   * @param {object} beat
   */
  renderBeat(beat) {
    this._clearAllModes();
    this._chapterTagEl.textContent = beat.pageTag || 'OPENING SEQUENCE // THE LAST SYSTEM';

    if (beat.type === 'black') {
      this.root.classList.add('is-black');
      this._centerIntroEl.classList.add('is-active');
      this._introNarrationEl.textContent = beat.narration || '';
      this._introSubtextEl.textContent = beat.subtext || '';
      return;
    }

    if (beat.type === 'cutscene3d') {
      this.root.classList.add('has-letterbox');
      if (beat.fadeFromBlack) {
        this.root.classList.add('is-fade-in');
      }

      if (beat.narration || beat.dialogue) {
        this._dialogueWrapEl.classList.add('is-active');
        this._narrationStripEl.style.display = beat.narration ? 'block' : 'none';
        this._narrationStripEl.textContent = beat.narration || '';

        if (beat.dialogue) {
          this._dialogueBoxEl.style.display = 'block';
          this._speakerEl.textContent = beat.dialogue.speaker;
          this._startTypewriter(beat.dialogue.line);
        } else {
          this._dialogueBoxEl.style.display = 'none';
          this._fullLine = '';
        }
      }
      return;
    }

    if (beat.type === 'manga') {
      this._mangaStageEl.classList.add('is-active');
      this._mangaGridEl.innerHTML = '';

      for (const panel of beat.panels) {
        const card = document.createElement('article');
        card.className = `manga-panel${panel.layout === 'wide' ? ' manga-panel--wide' : ''}`;

        const artLayer = document.createElement('div');
        artLayer.className = 'manga-panel__art';
        const artFactory = MANGA_ARTWORKS[panel.artId];
        artLayer.innerHTML = artFactory ? artFactory() : '';
        card.appendChild(artLayer);

        if (panel.narration || panel.caption) {
          const box = document.createElement('div');
          box.className = 'manga-narration-box';
          box.innerHTML = `
            ${panel.narration ? `<div class="manga-narration-box__title">${panel.narration}</div>` : ''}
            ${panel.caption ? `<div class="manga-narration-box__text">${panel.caption}</div>` : ''}
          `;
          card.appendChild(box);
        }

        if (panel.speech) {
          const bubble = document.createElement('div');
          bubble.className = `manga-speech-bubble${
            panel.style ? ` manga-speech-bubble--${panel.style}` : ''
          }`;
          bubble.innerHTML = `
            <div class="manga-speech-bubble__speaker">${panel.speaker || ''}</div>
            <div class="manga-speech-bubble__text">${panel.speech}</div>
          `;
          card.appendChild(bubble);
        }

        this._mangaGridEl.appendChild(card);
      }
      return;
    }

    if (beat.type === 'system') {
      this.root.classList.add('has-letterbox');
      this._modalWrapEl.classList.add('is-active');
      const alert = beat.systemAlert;
      this._modalCardEl.innerHTML = `
        <div class="system-alert__tag">${alert.tag}</div>
        <h2 class="system-alert__headline">${alert.headline}</h2>
        <ul class="system-alert__details">
          ${alert.details.map((line) => `<li>${line}</li>`).join('')}
        </ul>
        <button id="story-confirm-btn" type="button" class="system-confirm-btn">${alert.buttonText}</button>
      `;
      this._modalCardEl
        .querySelector('#story-confirm-btn')
        .addEventListener('click', () => this._onAdvance());
      return;
    }

    if (beat.type === 'mission') {
      this.root.classList.add('has-letterbox');
      this._modalWrapEl.classList.add('is-active');
      const m = beat.missionCard;
      this._modalCardEl.innerHTML = `
        <div class="system-alert__tag">${m.label}</div>
        <h2 class="mission-card__title">${m.title}</h2>
        <p class="mission-card__objective">${m.objective}</p>
        <div class="mission-card__controls">${m.controls}</div>
        <button id="story-confirm-btn" type="button" class="system-confirm-btn">${m.buttonText}</button>
      `;
      this._modalCardEl
        .querySelector('#story-confirm-btn')
        .addEventListener('click', () => this._onAdvance());
    }
  }

  /**
   * Advance typewriter reveal each frame.
   * @param {number} delta
   */
  update(delta) {
    if (!this._isVisible || !this._fullLine) return;
    if (this._revealedChars < this._fullLine.length) {
      this._revealedChars = Math.min(
        this._fullLine.length,
        this._revealedChars + delta * this._typeSpeed
      );
      this._lineEl.textContent = this._fullLine.slice(0, Math.floor(this._revealedChars));
    }
  }

  /**
   * Reveal full typewriter text first if still typing; returns true if text was completed.
   * @returns {boolean}
   */
  completeTypewriterIfActive() {
    if (!this._fullLine || this._revealedChars >= this._fullLine.length) {
      return false;
    }
    this._revealedChars = this._fullLine.length;
    this._lineEl.textContent = this._fullLine;
    return true;
  }

  _startTypewriter(text) {
    this._fullLine = text;
    this._revealedChars = 0;
    this._lineEl.textContent = '';
  }

  _clearAllModes() {
    this.root.classList.remove('is-black', 'is-fade-in', 'has-letterbox');
    this._centerIntroEl.classList.remove('is-active');
    this._dialogueWrapEl.classList.remove('is-active');
    this._mangaStageEl.classList.remove('is-active');
    this._modalWrapEl.classList.remove('is-active');
    this._fullLine = '';
    this._revealedChars = 0;
  }

  _bindEvents() {
    this._skipBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      this._onSkip();
    });

    this._nextBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      this._onAdvance();
    });

    this._mangaNextBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      this._onAdvance();
    });

    window.addEventListener('keydown', (event) => {
      if (!this._isVisible) return;
      if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        if (!event.repeat) {
          this._onAdvance();
        }
      } else if (event.key === 'Escape' && !event.repeat) {
        event.preventDefault();
        this._onSkip();
      }
    });
  }
}
