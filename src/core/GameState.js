/**
 * Game phases supported in the application.
 */
export const GamePhase = Object.freeze({
  TITLE: 'title',
  MISSIONS: 'missions',
  CUTSCENE: 'cutscene',
  ACTIVE: 'active',
});

/**
 * Holds high-level game, player, enemy, and combat HUD state and notifies subscribers.
 */
export class GameState {
  constructor() {
    this.phase = GamePhase.TITLE;
    this.player = {
      level: 1,
      health: 100,
      maxHealth: 100,
      xpIntoLevel: 0,
      xpForNextLevel: 80,
      totalXp: 0,
      upgradePoints: 0,
      swordStage: 1,
      magicStage: 1,
    };
    this.quest = {
      label: 'ACTIVE DIRECTIVE',
      title: 'Sanctuary Perimeter',
      objective: 'Explore the city sector and inspect the Magic Gate.',
    };
    this.enemy = {
      active: false,
      name: '',
      level: 0,
      health: 0,
      maxHealth: 0,
      state: 'IDLE',
      alive: false,
      worldPosition: null,
    };
    this.boss = {
      active: false,
      name: 'INVASION LEADER',
      subtitle: 'ABYSSAL VANGUARD OVERLORD',
      level: 4,
      health: 0,
      maxHealth: 0,
      phase: 1,
      isEnraged: false,
      attackLabel: '',
      state: 'INTRO',
      alive: false,
      worldPosition: null,
    };
    this.combat = {
      role: 'rusher',
      roleLabel: 'RUSHER // BLADE VANGUARD',
      characterId: 'male_ranger',
      characterName: 'Male Ranger',
      comboStep: 0,
      isInvulnerable: false,
      isAttacking: false,
      cooldowns: {
        primaryRatio: 0,
        skill1Ratio: 0,
        skill2Ratio: 0,
        skill3Ratio: 0,
        dodgeRatio: 0,
        barrierRatio: 0,
        skill1Rem: 0,
        skill2Rem: 0,
        skill3Rem: 0,
        dodgeRem: 0,
      },
    };
    this.party = [
      {
        slot: 0,
        id: 'male_ranger',
        role: 'rusher',
        available: true,
        active: true,
        alive: true,
        injured: false,
        healthRatio: 1,
      },
      {
        slot: 1,
        id: 'female_ranger',
        role: 'mage',
        available: false,
        active: false,
        alive: true,
        injured: false,
        healthRatio: 1,
      },
    ];
    this._listeners = new Set();
  }

  /**
   * Subscribe a callback to state changes.
   * @param {(state: GameState) => void} listener
   * @returns {() => void} Unsubscribe function
   */
  subscribe(listener) {
    this._listeners.add(listener);
    listener(this);
    return () => this._listeners.delete(listener);
  }

  /**
   * Transition between game phases.
   * @param {string} nextPhase
   */
  setPhase(nextPhase) {
    if (this.phase === nextPhase) return;
    this.phase = nextPhase;
    this._notify();
  }

  /**
   * Apply damage to the player and clamp to 0.
   * @param {number} amount
   * @returns {{ applied: number, defeated: boolean }}
   */
  damagePlayer(amount) {
    if (this.player.health <= 0) {
      return { applied: 0, defeated: false };
    }
    const applied = Math.min(this.player.health, Math.max(0, Math.round(amount)));
    this.player.health = Math.max(0, this.player.health - applied);
    this._notify();
    return { applied, defeated: this.player.health <= 0 };
  }

  /**
   * Sync displayed HUD vitals with the currently active party leader.
   * @param {number} health
   * @param {number} [maxHealth]
   */
  setPlayerVitals(health, maxHealth = this.player.maxHealth) {
    const clampedMax = Math.max(1, Math.round(maxHealth));
    const clampedHp = Math.max(0, Math.min(clampedMax, Math.round(health)));
    if (this.player.health === clampedHp && this.player.maxHealth === clampedMax) return;
    this.player.maxHealth = clampedMax;
    this.player.health = clampedHp;
    this._notify();
  }

  /**
   * Sync shared party level, XP progress, upgrade points, and visual evolution tiers.
   * @param {object} progSnap
   */
  setProgressionSnapshot(progSnap) {
    if (!progSnap) return;
    this.player.level = progSnap.level;
    this.player.xpIntoLevel = progSnap.xpIntoLevel;
    this.player.xpForNextLevel = progSnap.xpForNextLevel;
    this.player.totalXp = progSnap.totalXp;
    this.player.upgradePoints = progSnap.upgradePoints;
    this.player.swordStage = progSnap.swordStage;
    this.player.magicStage = progSnap.magicStage;
    this._notify();
  }

  /**
   * Update active HUD quest banner text.
   * @param {{ label?: string, title?: string, objective?: string }} questUpdate
   */
  setQuest(questUpdate) {
    if (!questUpdate) return;
    Object.assign(this.quest, questUpdate);
    this._notify();
  }

  /**
   * Restore player health for encounter restarts.
   */
  restorePlayerHealth() {
    this.player.health = this.player.maxHealth;
    this._notify();
  }

  /**
   * Sync enemy snapshot for HUD rendering.
   * @param {object} snapshot
   */
  updateEnemy(snapshot) {
    Object.assign(this.enemy, snapshot);
    this._notify();
  }

  /**
   * Sync Invasion Leader boss health & phase snapshot for dedicated Boss HUD rendering.
   * @param {object} snapshot
   */
  updateBoss(snapshot) {
    Object.assign(this.boss, snapshot);
    this._notify();
  }

  /**
   * Sync player combat cooldown/combo snapshot for HUD rendering.
   * @param {object} snapshot
   */
  updateCombat(snapshot) {
    Object.assign(this.combat, snapshot);
    this._notify();
  }

  /**
   * Sync lightweight party slot statuses (available, active, health ratio) for character switch icons.
   * @param {Array<object>} partyList
   */
  updateParty(partyList) {
    if (!Array.isArray(partyList) || partyList.length === 0) return;
    let changed = partyList.length !== this.party.length;
    if (!changed) {
      for (let i = 0; i < partyList.length; i++) {
        const a = this.party[i];
        const b = partyList[i];
        if (
          !a ||
          a.available !== b.available ||
          a.active !== b.active ||
          a.alive !== b.alive ||
          a.injured !== b.injured ||
          Math.abs((a.healthRatio ?? 1) - (b.healthRatio ?? 1)) > 0.015
        ) {
          changed = true;
          break;
        }
      }
    }
    if (!changed) return;
    this.party = partyList.map((item) => ({ ...item }));
    this._notify();
  }

  _notify() {
    for (const listener of this._listeners) {
      listener(this);
    }
  }
}
