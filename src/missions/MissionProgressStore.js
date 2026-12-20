import {
  CAMPAIGN_MISSIONS,
  MISSION_CODE_FRAGMENTS,
  MissionStatus,
  OBSOLETE_PLACEHOLDER_FRAGMENTS,
  REQUIRED_FRAGMENT_MISSION_IDS,
  getCanonicalFragment,
  isValidFragmentPayload,
} from '../data/missionsCatalog.js';

export const MISSION_PROGRESS_STORAGE_KEY = 'the_last_system_mission_progress_v1';

/**
 * Persists campaign mission unlock/completion state and exact Python code-fragment
 * rewards (Missions 01-04 only) in localStorage so progression survives page refreshes.
 */
export class MissionProgressStore {
  /**
   * @param {string} [storageKey]
   */
  constructor(storageKey = MISSION_PROGRESS_STORAGE_KEY) {
    this.storageKey = storageKey;
    this._statusById = {};
    this._rewardRecords = {};
    this._bossDefeatedById = {};
    this._challengePassedById = {};
    this._portalUnlockedById = {};
    this._nextMissionEnteredById = {};
    this._fragmentsById = {};
    this._legacyPlaceholderRejected = [];
    this._campaignCompleted = false;
    this._listeners = new Set();

    this._initDefaults();
    this.load();
  }

  _initDefaults() {
    this._statusById = {};
    this._rewardRecords = {};
    this._bossDefeatedById = {};
    this._challengePassedById = {};
    this._portalUnlockedById = {};
    this._nextMissionEnteredById = {};
    this._fragmentsById = {};
    this._legacyPlaceholderRejected = [];
    this._campaignCompleted = false;
    for (const mission of CAMPAIGN_MISSIONS) {
      this._statusById[mission.id] =
        mission.id === 'mission-01' ? MissionStatus.AVAILABLE : MissionStatus.LOCKED;
      this._bossDefeatedById[mission.id] = false;
      this._challengePassedById[mission.id] = false;
      this._portalUnlockedById[mission.id] = false;
      this._nextMissionEnteredById[mission.id] = false;
    }
  }

  /**
   * Subscribe to progression updates.
   * @param {(snapshot: object) => void} listener
   * @returns {() => void}
   */
  subscribe(listener) {
    this._listeners.add(listener);
    listener(this.getSnapshot());
    return () => this._listeners.delete(listener);
  }

  /**
   * Get persisted status for a mission ID (`LOCKED` | `AVAILABLE` | `COMPLETED`).
   * @param {string} missionId
   * @returns {string}
   */
  getStatus(missionId) {
    return this._statusById[missionId] || MissionStatus.LOCKED;
  }

  /**
   * Check whether a mission can be entered/launched by the player.
   * @param {string} missionId
   * @returns {boolean}
   */
  isPlayable(missionId) {
    const status = this.getStatus(missionId);
    return status === MissionStatus.AVAILABLE || status === MissionStatus.COMPLETED;
  }

  isBossDefeated(missionId) {
    return Boolean(this._bossDefeatedById[missionId]);
  }

  isChallengePassed(missionId) {
    return Boolean(this._challengePassedById[missionId]);
  }

  isPortalUnlocked(missionId) {
    return Boolean(this._portalUnlockedById[missionId]);
  }

  isNextMissionEntered(missionId) {
    return Boolean(this._nextMissionEnteredById[missionId]);
  }

  isCampaignCompleted() {
    return Boolean(this._campaignCompleted);
  }

  /**
   * Get the exact persisted Python code-fragment payload for Missions 01-04.
   * Rejects obsolete placeholders and never returns a fragment for Mission 05.
   * @param {string} missionId
   * @returns {string | null}
   */
  getMissionFragment(missionId) {
    const payload = this._fragmentsById[missionId];
    return isValidFragmentPayload(missionId, payload) ? payload : null;
  }

  /**
   * Get full canonical fragment metadata + exact code if collected for a mission.
   * @param {string} missionId
   */
  getMissionFragmentRecord(missionId) {
    const canonical = getCanonicalFragment(missionId);
    const code = this.getMissionFragment(missionId);
    if (!canonical || !code) return null;
    return {
      ...canonical,
      code,
      grantedAt: this._rewardRecords[missionId]?.grantedAt || null,
    };
  }

  /**
   * Get all collected code fragments in strict mission order (Fragments 1 -> 4).
   * Never includes a fifth RESTORE fragment.
   */
  getCollectedFragments() {
    const collected = [];
    for (const missionId of REQUIRED_FRAGMENT_MISSION_IDS) {
      const record = this.getMissionFragmentRecord(missionId);
      if (record) {
        collected.push(record);
      }
    }
    return collected;
  }

  /**
   * Get canonical metadata (without code) for any of the four fragments not yet collected.
   */
  getMissingFragments() {
    const missing = [];
    for (const missionId of REQUIRED_FRAGMENT_MISSION_IDS) {
      if (!this.getMissionFragment(missionId)) {
        const canonical = MISSION_CODE_FRAGMENTS[missionId];
        missing.push({
          id: canonical.id,
          number: canonical.number,
          missionId: canonical.missionId,
          name: canonical.name,
          challengeTitle: canonical.challengeTitle,
        });
      }
    }
    return missing;
  }

  /**
   * Check whether ALL FOUR exact canonical Python code fragments (Missions 01-04)
   * are collected. Old placeholder names and any fifth fragment never satisfy this check.
   * @returns {boolean}
   */
  hasAllFragments() {
    if (Object.prototype.hasOwnProperty.call(this._fragmentsById, 'mission-05')) {
      return false;
    }
    return REQUIRED_FRAGMENT_MISSION_IDS.every((missionId) =>
      isValidFragmentPayload(missionId, this._fragmentsById[missionId])
    );
  }

  /**
   * Return mission IDs whose saved data contained obsolete placeholder fragment tokens
   * that were rejected instead of converted.
   */
  getRejectedLegacyFragments() {
    return [...this._legacyPlaceholderRejected];
  }

  markCampaignCompleted() {
    if (!this._bossDefeatedById['mission-05']) return false;
    if (!this.hasAllFragments()) return false;
    if (!this._challengePassedById['mission-05']) return false;
    if (!this._campaignCompleted) {
      this._campaignCompleted = true;
      this.save();
      this._notify();
    }
    return true;
  }

  /**
   * Mark mission boss defeated & mission combat objectives completed WITHOUT unlocking
   * the exit portal or next mission until the mission's Python challenge passes.
   * Preserves any previously passed challenge / unlocked successor state on replay.
   * @param {string} missionId
   * @returns {{ missionId: string, unlockedMissionId: string | null, rewardTriggered: boolean, challengePassed: boolean, portalUnlocked: boolean }}
   */
  markMissionCompleted(missionId) {
    const mission = CAMPAIGN_MISSIONS.find((m) => m.id === missionId);
    if (!mission) {
      return {
        missionId,
        unlockedMissionId: null,
        rewardTriggered: false,
        challengePassed: false,
        portalUnlocked: false,
      };
    }

    this._statusById[mission.id] = MissionStatus.COMPLETED;
    this._bossDefeatedById[mission.id] = true;

    // Never grant a fragment merely on boss defeat, and never overwrite an already collected fragment on replay.
    const existingFragment = this.getMissionFragment(mission.id);
    const alreadyPassed = Boolean(this._challengePassedById[mission.id]);
    let unlockedMissionId = null;
    if (alreadyPassed && mission.nextMissionId) {
      if (this._statusById[mission.nextMissionId] === MissionStatus.LOCKED) {
        this._statusById[mission.nextMissionId] = MissionStatus.AVAILABLE;
      }
      this._portalUnlockedById[mission.id] = true;
      unlockedMissionId = mission.nextMissionId;
    }

    this.save();
    this._notify();
    return {
      missionId: mission.id,
      unlockedMissionId,
      rewardTriggered: false,
      fragment: existingFragment,
      challengePassed: alreadyPassed,
      portalUnlocked: Boolean(this._portalUnlockedById[mission.id]),
    };
  }

  /**
   * Persist genuine Python challenge completion, grant the exact code fragment (M1-M4 only),
   * unlock the exit portal (M1-M4), and unlock the next sequential mission.
   * Mission 05 requires all 4 fragments collected first and never awards a 5th fragment.
   * Duplicate calls never duplicate or overwrite an already-granted fragment.
   * @param {string} missionId
   * @param {object} [validationMeta]
   */
  markChallengePassed(missionId, validationMeta = null) {
    const mission = CAMPAIGN_MISSIONS.find((m) => m.id === missionId);
    if (!mission) {
      return {
        ok: false,
        missionId,
        challengePassed: false,
        portalUnlocked: false,
        unlockedMissionId: null,
        fragment: null,
        fragmentRecord: null,
        rewardNewlyGranted: false,
      };
    }

    // Mission 05 Final Code Assembly cannot pass unless all four fragments (1-4) are collected.
    if (mission.id === 'mission-05' && !this.hasAllFragments()) {
      return {
        ok: false,
        reason: 'MISSING_FRAGMENTS',
        missionId: mission.id,
        challengePassed: false,
        portalUnlocked: false,
        unlockedMissionId: null,
        fragment: null,
        fragmentRecord: null,
        rewardNewlyGranted: false,
        missingFragments: this.getMissingFragments(),
      };
    }

    this._challengePassedById[mission.id] = true;

    // Grant exact Python code fragment strictly for Missions 01-04 (no fifth Mission 05 fragment).
    let fragment = null;
    let fragmentRecord = null;
    let rewardNewlyGranted = false;
    const canonical = getCanonicalFragment(mission.id);
    if (mission.hasRewardHook && canonical) {
      const alreadyCollected = this.getMissionFragment(mission.id);
      if (alreadyCollected) {
        fragment = alreadyCollected;
      } else {
        this._fragmentsById[mission.id] = canonical.code;
        this._rewardRecords[mission.id] = {
          missionId: mission.id,
          fragmentId: canonical.id,
          name: canonical.name,
          payload: canonical.code,
          challengeId: validationMeta?.challengeId || null,
          engine: validationMeta?.engine || null,
          grantedAt: Date.now(),
        };
        fragment = canonical.code;
        rewardNewlyGranted = true;
      }
      fragmentRecord = this.getMissionFragmentRecord(mission.id);
    }

    let unlockedMissionId = null;
    let portalUnlocked = false;

    if (mission.nextMissionId) {
      portalUnlocked = true;
      this._portalUnlockedById[mission.id] = true;
      if (this._statusById[mission.nextMissionId] === MissionStatus.LOCKED) {
        this._statusById[mission.nextMissionId] = MissionStatus.AVAILABLE;
      }
      unlockedMissionId = mission.nextMissionId;
    }

    this.save();
    this._notify();
    return {
      ok: true,
      missionId: mission.id,
      challengePassed: true,
      portalUnlocked,
      unlockedMissionId,
      fragment,
      fragmentRecord,
      rewardNewlyGranted,
    };
  }

  /**
   * Record that the player physically entered the exit portal toward the next mission.
   * @param {string} missionId
   */
  markNextMissionEntered(missionId) {
    if (!missionId || !this._challengePassedById[missionId]) return false;
    const mission = CAMPAIGN_MISSIONS.find((m) => m.id === missionId);
    if (!mission?.nextMissionId) return false;
    if (!this._nextMissionEnteredById[mission.id]) {
      this._nextMissionEnteredById[mission.id] = true;
      this.save();
      this._notify();
    }
    return true;
  }

  /**
   * Switch storage namespace cleanly (e.g. per logged-in team) without deleting legacy saves.
   * @param {string} nextKey
   * @param {object | null} [serverSnapshot]
   */
  setStorageKey(nextKey, serverSnapshot = null) {
    if (!nextKey || typeof nextKey !== 'string') return;
    this.storageKey = nextKey;
    this._initDefaults();
    if (serverSnapshot && typeof serverSnapshot === 'object') {
      try {
        window.localStorage?.setItem(this.storageKey, JSON.stringify(serverSnapshot));
      } catch {
        // Ignore restricted storage environments
      }
      this.load();
    } else {
      this.load();
    }
    this._notify();
  }

  /**
   * Reset all campaign progression back to initial state (Mission 01 AVAILABLE, 02-05 LOCKED).
   */
  reset() {
    this._initDefaults();
    this.save();
    this._notify();
  }

  /**
   * Load persisted progression from localStorage.
   */
  load() {
    try {
      const raw = window.localStorage?.getItem(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;

      const savedStatuses = parsed.statusById;
      if (savedStatuses && typeof savedStatuses === 'object') {
        for (const mission of CAMPAIGN_MISSIONS) {
          const val = savedStatuses[mission.id];
          if (
            val === MissionStatus.LOCKED ||
            val === MissionStatus.AVAILABLE ||
            val === MissionStatus.COMPLETED
          ) {
            this._statusById[mission.id] = val;
          }
        }
      }

      // Guarantee Mission 01 is never permanently locked out
      if (this._statusById['mission-01'] === MissionStatus.LOCKED) {
        this._statusById['mission-01'] = MissionStatus.AVAILABLE;
      }

      if (parsed.bossDefeatedById && typeof parsed.bossDefeatedById === 'object') {
        for (const mission of CAMPAIGN_MISSIONS) {
          this._bossDefeatedById[mission.id] = Boolean(parsed.bossDefeatedById[mission.id]);
        }
      }
      if (parsed.challengePassedById && typeof parsed.challengePassedById === 'object') {
        for (const mission of CAMPAIGN_MISSIONS) {
          this._challengePassedById[mission.id] = Boolean(parsed.challengePassedById[mission.id]);
        }
      }
      if (parsed.portalUnlockedById && typeof parsed.portalUnlockedById === 'object') {
        for (const mission of CAMPAIGN_MISSIONS) {
          this._portalUnlockedById[mission.id] = Boolean(parsed.portalUnlockedById[mission.id]);
        }
      }
      if (parsed.nextMissionEnteredById && typeof parsed.nextMissionEnteredById === 'object') {
        for (const mission of CAMPAIGN_MISSIONS) {
          this._nextMissionEnteredById[mission.id] = Boolean(parsed.nextMissionEnteredById[mission.id]);
        }
      }
      // Load fragments strictly for Missions 01-04 and ONLY when they match canonical Python code.
      // Never load a 5th fragment ('mission-05' / 'RESTORE') and NEVER convert old placeholders.
      if (parsed.fragmentsById && typeof parsed.fragmentsById === 'object') {
        for (const [key, savedFragment] of Object.entries(parsed.fragmentsById)) {
          if (!REQUIRED_FRAGMENT_MISSION_IDS.includes(key)) {
            if (typeof savedFragment === 'string' && OBSOLETE_PLACEHOLDER_FRAGMENTS.has(savedFragment.trim())) {
              this._legacyPlaceholderRejected.push(key);
            }
            continue;
          }
          if (typeof savedFragment === 'string' && OBSOLETE_PLACEHOLDER_FRAGMENTS.has(savedFragment.trim())) {
            this._legacyPlaceholderRejected.push(key);
            continue;
          }
          if (this._challengePassedById[key] && isValidFragmentPayload(key, savedFragment)) {
            this._fragmentsById[key] = savedFragment;
          }
        }
      }

      // Prevent bypassing unpassed challenges via stale/legacy saves, while keeping passed challenges synced
      for (const mission of CAMPAIGN_MISSIONS) {
        if (this._statusById[mission.id] === MissionStatus.COMPLETED) {
          this._bossDefeatedById[mission.id] = true;
        }
        if (this._challengePassedById[mission.id] && mission.nextMissionId) {
          this._portalUnlockedById[mission.id] = true;
          if (this._statusById[mission.nextMissionId] === MissionStatus.LOCKED) {
            this._statusById[mission.nextMissionId] = MissionStatus.AVAILABLE;
          }
        } else if (mission.nextMissionId && !this._challengePassedById[mission.id]) {
          this._portalUnlockedById[mission.id] = false;
          this._nextMissionEnteredById[mission.id] = false;
          if (this._statusById[mission.nextMissionId] === MissionStatus.AVAILABLE) {
            this._statusById[mission.nextMissionId] = MissionStatus.LOCKED;
          }
        }
      }

      // Retain only valid canonical reward records (drop old placeholder payloads & any Mission 05 fragment).
      if (parsed.rewardRecords && typeof parsed.rewardRecords === 'object') {
        for (const missionId of REQUIRED_FRAGMENT_MISSION_IDS) {
          const rec = parsed.rewardRecords[missionId];
          if (!rec || typeof rec !== 'object') continue;
          if (typeof rec.payload === 'string' && OBSOLETE_PLACEHOLDER_FRAGMENTS.has(rec.payload.trim())) {
            if (!this._legacyPlaceholderRejected.includes(missionId)) {
              this._legacyPlaceholderRejected.push(missionId);
            }
            continue;
          }
          if (this._challengePassedById[missionId] && isValidFragmentPayload(missionId, rec.payload)) {
            this._rewardRecords[missionId] = { ...rec };
            if (!this._fragmentsById[missionId]) {
              this._fragmentsById[missionId] = rec.payload;
            }
          }
        }
      }

      this._campaignCompleted = Boolean(
        parsed.campaignCompleted &&
          this._bossDefeatedById['mission-05'] &&
          this._challengePassedById['mission-05'] &&
          this.hasAllFragments()
      );
    } catch {
      this._initDefaults();
    }
  }

  /**
   * Persist progression snapshot to localStorage.
   */
  save() {
    try {
      window.localStorage?.setItem(
        this.storageKey,
        JSON.stringify({
          statusById: this._statusById,
          rewardRecords: this._rewardRecords,
          bossDefeatedById: this._bossDefeatedById,
          challengePassedById: this._challengePassedById,
          portalUnlockedById: this._portalUnlockedById,
          nextMissionEnteredById: this._nextMissionEnteredById,
          fragmentsById: this._fragmentsById,
          campaignCompleted: this._campaignCompleted,
        })
      );
    } catch {
      // Storage may be unavailable in restricted environments
    }
  }

  getSnapshot() {
    return {
      statusById: { ...this._statusById },
      rewardRecords: { ...this._rewardRecords },
      bossDefeatedById: { ...this._bossDefeatedById },
      challengePassedById: { ...this._challengePassedById },
      portalUnlockedById: { ...this._portalUnlockedById },
      nextMissionEnteredById: { ...this._nextMissionEnteredById },
      fragmentsById: { ...this._fragmentsById },
      collectedFragments: this.getCollectedFragments(),
      missingFragments: this.getMissingFragments(),
      hasAllFragments: this.hasAllFragments(),
      legacyPlaceholderRejected: [...this._legacyPlaceholderRejected],
      campaignCompleted: this._campaignCompleted,
    };
  }

  _notify() {
    const snap = this.getSnapshot();
    for (const listener of this._listeners) {
      listener(snap);
    }
  }
}
