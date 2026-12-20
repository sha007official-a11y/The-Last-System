import {
  CHARACTER_HP_UPGRADE_CONFIG,
  getEnemyXpReward,
  getXpRequiredForNextLevel,
  MAGE_UPGRADE_DEFS,
  MAX_PARTY_LEVEL,
  RUSHER_UPGRADE_DEFS,
  SWORD_EVOLUTION_STAGES,
  XP_REWARDS,
} from '../data/progressionCatalog.js';
import {
  getHpUpgradeChallenge,
  isUpgradeChallengeConfigured,
} from '../data/pythonChallengesCatalog.js';

export const PROGRESSION_STORAGE_KEY = 'the_last_system_rpg_progression_v1';

/**
 * Manages shared party XP, level-ups, upgrade points, class-specific permanent
 * upgrades (Sword vs Magic), visual evolution tiers, and localStorage persistence.
 * Never duplicates enemy kill XP or mission completion XP across retries/reloads.
 */
export class ProgressionManager {
  /**
   * @param {string} [storageKey]
   */
  constructor(storageKey = PROGRESSION_STORAGE_KEY) {
    this.storageKey = storageKey;
    this._listeners = new Set();
    this._levelUpListeners = new Set();
    this._xpListeners = new Set();
    this._hpUpgradeListeners = new Set();

    // Runtime anti-duplicate guard for current session live enemies
    this._awardedRuntimeEnemyKeys = new Set();
    this._confirmingHpLock = false;

    this._initDefaults();
    this.load();

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('storage', (event) => {
        if (event.key === this.storageKey && event.newValue) {
          this._syncAwardedIdsFromStorage();
        }
      });
    }
  }

  _readPersistedAwardedIds() {
    try {
      const raw = window.localStorage?.getItem(this.storageKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.awardedMissionIds)) {
        return parsed.awardedMissionIds.filter((x) => typeof x === 'string');
      }
    } catch {
      // Ignore parse/storage errors
    }
    return [];
  }

  _syncAwardedIdsFromStorage() {
    const persisted = this._readPersistedAwardedIds();
    if (persisted.length > 0) {
      this.awardedMissionIds = [...new Set([...this.awardedMissionIds, ...persisted])];
    }
  }

  /**
   * Switch storage namespace cleanly per logged-in team without modifying legacy saves.
   * @param {string} nextKey
   */
  setStorageKey(nextKey) {
    if (!nextKey || typeof nextKey !== 'string') return;
    this.storageKey = nextKey;
    this._awardedRuntimeEnemyKeys.clear();
    this._confirmingHpLock = false;
    this._initDefaults();
    this.load();
    this._notify();
  }

  _initDefaults() {
    this.level = 1;
    this.totalXp = 0;
    this.xpIntoLevel = 0;
    this.upgradePoints = 0;

    this.swordUpgrades = {
      edgeTempering: 0,
      breakerForce: 0,
      vanguardSurge: 0,
      runebladeMastery: 0,
    };

    this.magicUpgrades = {
      boltFocus: 0,
      spearPierce: 0,
      thunderTempest: 0,
      barrierAegis: 0,
    };

    this.hpUpgrades = {
      male_ranger: 0,
      female_ranger: 0,
    };

    this.validatedHpRank = {
      male_ranger: null,
      female_ranger: null,
    };

    this.savedCurrentHp = {
      male_ranger: null,
      female_ranger: null,
    };

    this.awardedMissionIds = [];
    this.awardedBonusPointMissionIds = [];
  }

  _createStateSnapshot() {
    return {
      level: this.level,
      totalXp: this.totalXp,
      xpIntoLevel: this.xpIntoLevel,
      upgradePoints: this.upgradePoints,
      swordUpgrades: { ...this.swordUpgrades },
      magicUpgrades: { ...this.magicUpgrades },
      hpUpgrades: { ...this.hpUpgrades },
      validatedHpRank: { ...this.validatedHpRank },
      savedCurrentHp: { ...this.savedCurrentHp },
      awardedMissionIds: [...this.awardedMissionIds],
      awardedBonusPointMissionIds: [...this.awardedBonusPointMissionIds],
    };
  }

  _restoreStateSnapshot(snap) {
    if (!snap) return;
    this.level = snap.level;
    this.totalXp = snap.totalXp;
    this.xpIntoLevel = snap.xpIntoLevel;
    this.upgradePoints = snap.upgradePoints;
    this.swordUpgrades = snap.swordUpgrades;
    this.magicUpgrades = snap.magicUpgrades;
    this.hpUpgrades = snap.hpUpgrades;
    this.validatedHpRank = snap.validatedHpRank;
    this.savedCurrentHp = snap.savedCurrentHp;
    this.awardedMissionIds = snap.awardedMissionIds;
    this.awardedBonusPointMissionIds = snap.awardedBonusPointMissionIds;
  }

  subscribe(listener) {
    this._listeners.add(listener);
    listener(this.getSnapshot());
    return () => this._listeners.delete(listener);
  }

  onLevelUp(listener) {
    this._levelUpListeners.add(listener);
    return () => this._levelUpListeners.delete(listener);
  }

  onXpGain(listener) {
    this._xpListeners.add(listener);
    return () => this._xpListeners.delete(listener);
  }

  onHpUpgrade(listener) {
    this._hpUpgradeListeners.add(listener);
    return () => this._hpUpgradeListeners.delete(listener);
  }

  getCharacterMaxHp(characterId) {
    const rank = Math.max(
      0,
      Math.min(CHARACTER_HP_UPGRADE_CONFIG.maxRank, this.hpUpgrades?.[characterId] || 0)
    );
    return Math.min(
      CHARACTER_HP_UPGRADE_CONFIG.capMaxHp,
      CHARACTER_HP_UPGRADE_CONFIG.baseMaxHp + rank * CHARACTER_HP_UPGRADE_CONFIG.hpIncrementPerUpgrade
    );
  }

  getSavedCharacterCurrentHp(characterId) {
    const val = this.savedCurrentHp?.[characterId];
    return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : null;
  }

  setCharacterCurrentHp(characterId, currentHp, effectiveMaxHp = null, { saveNow = true } = {}) {
    if (characterId !== 'male_ranger' && characterId !== 'female_ranger') return;
    const cap = Math.min(
      CHARACTER_HP_UPGRADE_CONFIG.capMaxHp,
      typeof effectiveMaxHp === 'number' && effectiveMaxHp > 0
        ? effectiveMaxHp
        : this.getCharacterMaxHp(characterId)
    );
    const clamped = currentHp === null ? null : Math.max(0, Math.min(cap, Math.round(currentHp)));
    if (this.savedCurrentHp[characterId] === clamped) return;
    this.savedCurrentHp[characterId] = clamped;
    if (saveNow) {
      this.save();
    }
  }

  clearSavedCharacterCurrentHp({ saveNow = true } = {}) {
    this.savedCurrentHp.male_ranger = null;
    this.savedCurrentHp.female_ranger = null;
    if (saveNow) {
      this.save();
    }
  }

  getHpUpgradePreview(characterId) {
    if (characterId !== 'male_ranger' && characterId !== 'female_ranger') return null;
    const rank = Math.max(
      0,
      Math.min(CHARACTER_HP_UPGRADE_CONFIG.maxRank, this.hpUpgrades[characterId] || 0)
    );
    const currentMaxHp = this.getCharacterMaxHp(characterId);
    const isMaxed =
      currentMaxHp >= CHARACTER_HP_UPGRADE_CONFIG.capMaxHp ||
      rank >= CHARACTER_HP_UPGRADE_CONFIG.maxRank;
    const nextRank = isMaxed ? rank : rank + 1;
    const rawGain = isMaxed ? 0 : CHARACTER_HP_UPGRADE_CONFIG.hpIncrementPerUpgrade;
    const hpGain = isMaxed
      ? 0
      : Math.max(0, Math.min(rawGain, CHARACTER_HP_UPGRADE_CONFIG.capMaxHp - currentMaxHp));
    const nextMaxHp = Math.min(CHARACTER_HP_UPGRADE_CONFIG.capMaxHp, currentMaxHp + hpGain);
    const pointCost = CHARACTER_HP_UPGRADE_CONFIG.pointCost;
    const challengeSpec = !isMaxed ? getHpUpgradeChallenge(characterId, nextRank) : null;
    const challengeConfigured = isMaxed ? true : isUpgradeChallengeConfigured(challengeSpec);

    return {
      characterId,
      rank,
      maxRank: CHARACTER_HP_UPGRADE_CONFIG.maxRank,
      currentMaxHp,
      capMaxHp: CHARACTER_HP_UPGRADE_CONFIG.capMaxHp,
      nextRank,
      nextMaxHp,
      hpGain,
      pointCost,
      isMaxed,
      challengeConfigured,
      hasEnoughPoints: this.upgradePoints >= pointCost,
      challengeValidated:
        !isMaxed && challengeConfigured && this.validatedHpRank[characterId] === nextRank,
    };
  }

  /**
   * Record that Python challenge tests genuinely passed for the character's next HP tier.
   * Does NOT deduct points or increase HP until player explicitly confirms.
   */
  markHpChallengeValidated(characterId, expectedNextRank) {
    const preview = this.getHpUpgradePreview(characterId);
    if (!preview || preview.isMaxed || !preview.challengeConfigured) return false;
    if (expectedNextRank !== preview.nextRank) return false;
    if (this.validatedHpRank[characterId] === preview.nextRank) return true;

    this.validatedHpRank[characterId] = preview.nextRank;
    this.save();
    this._notify();
    return true;
  }

  /**
   * Explicit manual confirmation: validates non-maxed HP (< 400), configured & passed Python challenge,
   * and sufficient upgrade points atomically; deducts points once and raises Max HP.
   */
  confirmCharacterHpUpgrade(characterId, expectedNextRank = null) {
    if (this._confirmingHpLock) {
      return { ok: false, reason: 'HP upgrade transaction already in progress.' };
    }
    this._confirmingHpLock = true;
    try {
      const preview = this.getHpUpgradePreview(characterId);
      if (!preview) {
        return { ok: false, reason: 'Invalid character selected.' };
      }
      if (preview.isMaxed || preview.hpGain <= 0) {
        return { ok: false, reason: 'Character has already reached 400 / 400 MAX HP.' };
      }
      if (expectedNextRank !== null && preview.nextRank !== expectedNextRank) {
        return { ok: false, reason: 'HP upgrade already applied.' };
      }
      if (!preview.challengeConfigured) {
        return { ok: false, reason: 'HP Python challenge is not configured yet.' };
      }
      if (!preview.challengeValidated) {
        return { ok: false, reason: 'Complete Python challenge validation first.' };
      }
      if (this.upgradePoints < preview.pointCost) {
        return { ok: false, reason: 'Insufficient upgrade points.' };
      }

      const previousMaxHp = preview.currentMaxHp;
      const gain = preview.hpGain;
      const newMaxHp = Math.min(CHARACTER_HP_UPGRADE_CONFIG.capMaxHp, previousMaxHp + gain);
      const rollback = this._createStateSnapshot();

      this.upgradePoints = Math.max(0, this.upgradePoints - preview.pointCost);
      this.hpUpgrades[characterId] = preview.nextRank;
      this.validatedHpRank[characterId] = null;
      if (typeof this.savedCurrentHp[characterId] === 'number' && this.savedCurrentHp[characterId] > 0) {
        this.savedCurrentHp[characterId] = Math.min(
          newMaxHp,
          this.savedCurrentHp[characterId] + gain
        );
      }

      if (!this.save()) {
        this._restoreStateSnapshot(rollback);
        return { ok: false, reason: 'Failed to save HP upgrade. Changes rolled back.' };
      }
      const eventPayload = {
        characterId,
        previousMaxHp,
        newMaxHp,
        gain,
        pointCost: preview.pointCost,
        pointsRemaining: this.upgradePoints,
      };
      for (const cb of this._hpUpgradeListeners) {
        cb(eventPayload);
      }
      this._notify();
      return { ok: true, ...eventPayload };
    } finally {
      this._confirmingHpLock = false;
    }
  }

  getXpForNextLevel() {
    if (this.level >= MAX_PARTY_LEVEL) return getXpRequiredForNextLevel(MAX_PARTY_LEVEL);
    return getXpRequiredForNextLevel(this.level);
  }

  getSwordEvolutionStage() {
    const totalSwordRanks = Object.values(this.swordUpgrades).reduce((s, r) => s + r, 0);
    const masteryBonus = this.swordUpgrades.runebladeMastery || 0;
    const rawStage = 1 + Math.floor((this.level - 1) / 2) + Math.floor(totalSwordRanks / 2) + Math.min(1, masteryBonus);
    return Math.max(1, Math.min(SWORD_EVOLUTION_STAGES.length, rawStage));
  }

  getMagicEvolutionStage() {
    const totalMagicRanks = Object.values(this.magicUpgrades).reduce((s, r) => s + r, 0);
    const rawStage = 1 + Math.floor((this.level - 1) / 2) + Math.floor(totalMagicRanks / 2);
    return Math.max(1, Math.min(5, rawStage));
  }

  getRusherModifiers() {
    const u = this.swordUpgrades;
    const masteryMult = 1 + (u.runebladeMastery || 0) * 0.14;
    const stage = this.getSwordEvolutionStage();
    const stageSpec = SWORD_EVOLUTION_STAGES[stage - 1] || SWORD_EVOLUTION_STAGES[0];
    return {
      comboDmgMult: (1 + (u.edgeTempering || 0) * 0.18) * masteryMult,
      heavyDmgMult: (1 + (u.breakerForce || 0) * 0.2) * masteryMult,
      rushDmgMult: (1 + (u.vanguardSurge || 0) * 0.22) * masteryMult,
      rushSpeedBonus: (u.vanguardSurge || 0) * 1.4,
      swordStage: stage,
      swordStageSpec: stageSpec,
    };
  }

  getMageModifiers() {
    const u = this.magicUpgrades;
    const magicStage = this.getMagicEvolutionStage();
    return {
      boltDmgMult: 1 + (u.boltFocus || 0) * 0.2,
      boltSpeedBonus: (u.boltFocus || 0) * 3.0,
      spearDmgMult: 1 + (u.spearPierce || 0) * 0.22,
      burstDmgMult: 1 + (u.thunderTempest || 0) * 0.22,
      burstRadiusBonus: (u.thunderTempest || 0) * 1.1,
      barrierReductionBonus: (u.barrierAegis || 0) * 0.06,
      barrierDurationBonus: (u.barrierAegis || 0) * 0.8,
      magicStage,
    };
  }

  /**
   * Award XP when a live enemy is defeated, guarding against duplicate payout for the same enemy.
   * @param {object} enemy
   * @returns {number} XP awarded (0 if duplicate or invalid)
   */
  awardEnemyDefeatXp(enemy) {
    if (!enemy || enemy._xpAwarded) return 0;
    const dedupKey = enemy.id;
    if (dedupKey && this._awardedRuntimeEnemyKeys.has(dedupKey)) {
      return 0;
    }

    enemy._xpAwarded = true;
    if (dedupKey) {
      this._awardedRuntimeEnemyKeys.add(dedupKey);
    }

    const amount = getEnemyXpReward({
      archetype: enemy.archetype || (enemy.name?.toLowerCase().includes('imp') ? 'imp' : 'puglin'),
      level: enemy.level || 1,
      size: enemy.size || 'Medium',
      isBoss: Boolean(enemy.isBoss),
    });
    return this.addXp(amount, `${enemy.name || 'Enemy'} defeated`);
  }

  /**
   * Award mission-completion XP at most once per missionId across retries/reloads/tabs.
   * @param {string} missionId
   * @returns {number}
   */
  awardMissionCompletionXp(missionId) {
    this._syncAwardedIdsFromStorage();
    if (!missionId || this.awardedMissionIds.includes(missionId)) {
      return 0;
    }
    const amount = XP_REWARDS.missionCompletion[missionId] || 0;
    if (amount <= 0) return 0;

    this.awardedMissionIds.push(missionId);
    return this.addXp(amount, `${missionId.toUpperCase()} completed`);
  }

  /**
   * Award bonus upgrade points at most once per missionId (from MISSION_COMPLETION_REWARDS).
   * @param {string} missionId
   * @param {number} bonusPoints
   * @returns {number} points actually granted (0 if duplicate or invalid)
   */
  awardMissionBonusPoints(missionId, bonusPoints = 0) {
    if (!missionId || this.awardedBonusPointMissionIds.includes(missionId)) {
      return 0;
    }
    const amt = Math.max(0, Math.round(Number(bonusPoints) || 0));
    if (amt <= 0) return 0;

    const rollback = this._createStateSnapshot();
    this.awardedBonusPointMissionIds.push(missionId);
    this.upgradePoints = Math.max(0, this.upgradePoints + amt);
    if (!this.save()) {
      this._restoreStateSnapshot(rollback);
      return 0;
    }
    this._notify();
    return amt;
  }

  /**
   * Clear per-session defeated enemy tracking safely (called when restarting an encounter cleanly;
   * completed mission XP remains permanently locked against duplication).
   */
  clearSessionEnemyCache() {
    this._awardedRuntimeEnemyKeys.clear();
  }

  /**
   * Reset all RPG progression to Lv 1 (used strictly by the ?debugMissionTest=1 harness).
   */
  reset() {
    this._awardedRuntimeEnemyKeys.clear();
    this._initDefaults();
    this.save({ mergeAwarded: false });
    this._notify();
  }

  /**
   * Add XP cleanly, process multi-level-up rollovers, grant upgrade points, save, and notify.
   * @param {number} amount
   * @param {string} [sourceLabel]
   * @returns {number}
   */
  addXp(amount, sourceLabel = '') {
    const gained = Math.max(0, Math.round(amount));
    if (gained <= 0) return 0;

    const rollback = this._createStateSnapshot();
    this.totalXp += gained;
    this.xpIntoLevel += gained;

    const prevLevel = this.level;
    let levelsGained = 0;

    while (this.level < MAX_PARTY_LEVEL) {
      const req = this.getXpForNextLevel();
      if (this.xpIntoLevel < req) break;
      this.xpIntoLevel -= req;
      this.level += 1;
      this.upgradePoints += 1;
      levelsGained += 1;
    }

    if (!this.save()) {
      this._restoreStateSnapshot(rollback);
      return 0;
    }
    for (const cb of this._xpListeners) {
      cb({ amount: gained, sourceLabel, totalXp: this.totalXp, level: this.level });
    }
    if (levelsGained > 0) {
      const payload = {
        previousLevel: prevLevel,
        newLevel: this.level,
        pointsAwarded: levelsGained,
        totalPoints: this.upgradePoints,
        swordStage: this.getSwordEvolutionStage(),
        magicStage: this.getMagicEvolutionStage(),
      };
      for (const cb of this._levelUpListeners) {
        cb(payload);
      }
    }
    this._notify();
    return gained;
  }

  /**
   * Spend 1 upgrade point on a class-specific upgrade track ('sword' or 'magic').
   * Prevents overspending, level-locked purchases, or exceeding max rank.
   * @param {'sword' | 'magic'} track
   * @param {string} upgradeId
   * @returns {boolean}
   */
  purchaseUpgrade(track, upgradeId) {
    if (this.upgradePoints <= 0) return false;
    const defs = track === 'sword' ? RUSHER_UPGRADE_DEFS : MAGE_UPGRADE_DEFS;
    const map = track === 'sword' ? this.swordUpgrades : this.magicUpgrades;
    const spec = defs.find((d) => d.id === upgradeId);
    if (!spec) return false;

    const currentRank = map[upgradeId] || 0;
    if (this.level < spec.minLevel || currentRank >= spec.maxRank) {
      return false;
    }

    const rollback = this._createStateSnapshot();
    this.upgradePoints = Math.max(0, this.upgradePoints - 1);
    map[upgradeId] = currentRank + 1;
    if (!this.save()) {
      this._restoreStateSnapshot(rollback);
      return false;
    }
    this._notify();
    return true;
  }

  exportState() {
    return {
      level: this.level,
      totalXp: this.totalXp,
      xpIntoLevel: this.xpIntoLevel,
      upgradePoints: this.upgradePoints,
      swordUpgrades: { ...this.swordUpgrades },
      magicUpgrades: { ...this.magicUpgrades },
      hpUpgrades: { ...this.hpUpgrades },
      validatedHpRank: { ...this.validatedHpRank },
      savedCurrentHp: { ...this.savedCurrentHp },
      awardedMissionIds: [...new Set(this.awardedMissionIds)],
      awardedBonusPointMissionIds: [...new Set(this.awardedBonusPointMissionIds)],
    };
  }

  importState(rawState, { persist = true } = {}) {
    if (!rawState || typeof rawState !== 'object') return false;
    this._initDefaults();
    this._applyParsedState(rawState);
    if (persist) this.save({ mergeAwarded: false });
    this._notify();
    return true;
  }

  save({ mergeAwarded = true } = {}) {
    try {
      if (!window.localStorage) return false;
      const mergedAwarded = mergeAwarded
        ? [...new Set([...this._readPersistedAwardedIds(), ...this.awardedMissionIds])]
        : [...this.awardedMissionIds];
      this.awardedMissionIds = mergedAwarded;
      window.localStorage.setItem(
        this.storageKey,
        JSON.stringify({
          ...this.exportState(),
          awardedMissionIds: mergedAwarded,
        })
      );
      return true;
    } catch {
      return false;
    }
  }

  load() {
    try {
      const raw = window.localStorage?.getItem(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      this._applyParsedState(parsed);
    } catch {
      this._initDefaults();
    }
  }

  _applyParsedState(parsed) {
    this.level = Math.max(1, Math.min(MAX_PARTY_LEVEL, Number(parsed.level) || 1));
    this.totalXp = Math.max(0, Number(parsed.totalXp) || 0);
    this.xpIntoLevel = Math.max(0, Number(parsed.xpIntoLevel) || 0);
    this.upgradePoints = Math.max(0, Math.round(Number(parsed.upgradePoints) || 0));

    if (parsed.swordUpgrades && typeof parsed.swordUpgrades === 'object') {
      for (const def of RUSHER_UPGRADE_DEFS) {
        this.swordUpgrades[def.id] = Math.max(
          0,
          Math.min(def.maxRank, Number(parsed.swordUpgrades[def.id]) || 0)
        );
      }
    }

    if (parsed.magicUpgrades && typeof parsed.magicUpgrades === 'object') {
      for (const def of MAGE_UPGRADE_DEFS) {
        this.magicUpgrades[def.id] = Math.max(
          0,
          Math.min(def.maxRank, Number(parsed.magicUpgrades[def.id]) || 0)
        );
      }
    }

    if (parsed.hpUpgrades && typeof parsed.hpUpgrades === 'object') {
      for (const cid of ['male_ranger', 'female_ranger']) {
        this.hpUpgrades[cid] = Math.max(
          0,
          Math.min(CHARACTER_HP_UPGRADE_CONFIG.maxRank, Number(parsed.hpUpgrades[cid]) || 0)
        );
      }
    }

    if (parsed.validatedHpRank && typeof parsed.validatedHpRank === 'object') {
      for (const cid of ['male_ranger', 'female_ranger']) {
        const val = Number(parsed.validatedHpRank[cid]);
        const expectedNext = (this.hpUpgrades[cid] || 0) + 1;
        this.validatedHpRank[cid] =
          this.hpUpgrades[cid] < CHARACTER_HP_UPGRADE_CONFIG.maxRank && val === expectedNext
            ? val
            : null;
      }
    }

    if (parsed.savedCurrentHp && typeof parsed.savedCurrentHp === 'object') {
      for (const cid of ['male_ranger', 'female_ranger']) {
        const raw = parsed.savedCurrentHp[cid];
        if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
          this.savedCurrentHp[cid] = Math.min(CHARACTER_HP_UPGRADE_CONFIG.capMaxHp, Math.round(raw));
        } else {
          this.savedCurrentHp[cid] = null;
        }
      }
    }

    if (Array.isArray(parsed.awardedMissionIds)) {
      this.awardedMissionIds = [...new Set(parsed.awardedMissionIds.filter((x) => typeof x === 'string'))];
    }

    if (Array.isArray(parsed.awardedBonusPointMissionIds)) {
      this.awardedBonusPointMissionIds = [
        ...new Set(parsed.awardedBonusPointMissionIds.filter((x) => typeof x === 'string')),
      ];
    }
  }

  getSnapshot() {
    const req = this.getXpForNextLevel();
    return {
      level: this.level,
      totalXp: this.totalXp,
      xpIntoLevel: this.xpIntoLevel,
      xpForNextLevel: req,
      xpProgressRatio: req > 0 ? Math.min(1, this.xpIntoLevel / req) : 1,
      upgradePoints: this.upgradePoints,
      swordUpgrades: { ...this.swordUpgrades },
      magicUpgrades: { ...this.magicUpgrades },
      hpUpgrades: { ...this.hpUpgrades },
      validatedHpRank: { ...this.validatedHpRank },
      savedCurrentHp: { ...this.savedCurrentHp },
      hpPreviews: {
        male_ranger: this.getHpUpgradePreview('male_ranger'),
        female_ranger: this.getHpUpgradePreview('female_ranger'),
      },
      swordStage: this.getSwordEvolutionStage(),
      swordStageSpec: SWORD_EVOLUTION_STAGES[this.getSwordEvolutionStage() - 1],
      magicStage: this.getMagicEvolutionStage(),
      rusherMods: this.getRusherModifiers(),
      mageMods: this.getMageModifiers(),
      awardedMissionIds: [...this.awardedMissionIds],
      awardedBonusPointMissionIds: [...this.awardedBonusPointMissionIds],
    };
  }

  _notify() {
    const snap = this.getSnapshot();
    for (const listener of this._listeners) {
      listener(snap);
    }
  }
}
