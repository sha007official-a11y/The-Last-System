/**
 * Controls the dark-fantasy anime-inspired homepage and title overlay.
 */
const LIBRARY_STORAGE_KEY = 'the_last_system_in_library';

export class TitleScreen {
  /**
   * @param {object} options
   * @param {HTMLElement} options.root
   * @param {HTMLButtonElement} options.startButton
   * @param {HTMLButtonElement} [options.replayButton]
   * @param {() => void} options.onStart
   * @param {() => void} [options.onReplayIntro]
   */
  constructor({ root, startButton, replayButton, onStart, onReplayIntro }) {
    this.root = root;
    this.startButton = startButton;
    this.replayButton = replayButton;
    this.libraryButton = root.querySelector('#add-library-btn');
    this.libraryLabel = root.querySelector('#add-library-label');
    this._onStart = onStart;
    this._onReplayIntro = onReplayIntro;
    this._inLibrary = this._loadLibraryState();

    this._handleClick = () => this._triggerStart();
    this._handleReplay = () => this._triggerReplay();
    this._handleLibraryToggle = () => this._toggleLibraryState();
    this._handleKeyDown = (event) => {
      if (this.root.classList.contains('is-hidden')) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        this._triggerStart();
      }
    };

    this.startButton.addEventListener('click', this._handleClick);
    if (this.replayButton) {
      this.replayButton.addEventListener('click', this._handleReplay);
    }
    if (this.libraryButton) {
      this.libraryButton.addEventListener('click', this._handleLibraryToggle);
      this._renderLibraryButton();
    }
    window.addEventListener('keydown', this._handleKeyDown);
  }

  /**
   * Show or hide the homepage overlay with CSS transitions.
   * @param {boolean} visible
   */
  setVisible(visible) {
    this.root.classList.toggle('is-hidden', !visible);
    this.root.setAttribute('aria-hidden', String(!visible));
    this.startButton.disabled = !visible;
    if (this.replayButton) {
      this.replayButton.disabled = !visible;
    }
    if (this.libraryButton) {
      this.libraryButton.disabled = !visible;
    }
    if (visible) {
      this.root.scrollTop = 0;
    }
  }

  _loadLibraryState() {
    try {
      return window.localStorage?.getItem(LIBRARY_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  _toggleLibraryState() {
    this._inLibrary = !this._inLibrary;
    try {
      window.localStorage?.setItem(LIBRARY_STORAGE_KEY, this._inLibrary ? '1' : '0');
    } catch {
      // Storage may be unavailable in restricted contexts; state still updates cleanly in memory
    }
    this._renderLibraryButton();
  }

  _renderLibraryButton() {
    if (!this.libraryButton) return;
    this.libraryButton.classList.toggle('is-added', this._inLibrary);
    this.libraryButton.setAttribute('aria-pressed', String(this._inLibrary));
    if (this.libraryLabel) {
      this.libraryLabel.textContent = this._inLibrary ? 'IN YOUR LIBRARY ✓' : 'ADD TO LIBRARY';
    }
  }

  /**
   * Show or hide the secondary Replay Intro button after intro completion.
   * @param {boolean} visible
   */
  setReplayVisible(visible) {
    if (this.replayButton) {
      this.replayButton.classList.toggle('is-visible', visible);
    }
  }

  _triggerStart() {
    if (this.startButton.disabled) return;
    this._onStart();
  }

  _triggerReplay() {
    if (!this.replayButton || this.replayButton.disabled || !this._onReplayIntro) return;
    this._onReplayIntro();
  }
}
