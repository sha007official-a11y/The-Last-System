import { CAMPAIGN_MISSIONS, MissionStatus } from '../data/missionsCatalog.js';
import { getMissionPythonChallenge } from '../data/pythonChallengesCatalog.js';

/**
 * Reusable mission lifecycle orchestrator connecting Mission Selection / Briefing UI
 * to Three.js worlds, player party state, objective checks, completion/failure results,
 * unlock progression, and generic reward integration hooks.
 */
export class MissionManager {
  /**
   * @param {object} options
   * @param {import('./MissionProgressStore.js').MissionProgressStore} options.progressStore
   * @param {(mission: object) => Promise<void>} options.onPrepareWorld
   * @param {(mission: object | null) => void} [options.onExitToMissions]
   * @param {(quest: { label: string, title: string, objective: string }) => void} [options.onQuestUpdate]
   */
  constructor({ progressStore, onPrepareWorld, onExitToMissions, onQuestUpdate }) {
    this.progressStore = progressStore;
    this._onPrepareWorld = onPrepareWorld;
    this._onExitToMissions = onExitToMissions;
    this._onQuestUpdate = onQuestUpdate;

    this.currentMissionId = null;
    this.state = MissionStatus.AVAILABLE; // Current lifecycle state of active run
    this.objectives = [];
    this.requiredEnemiesRemaining = 0;
    this.bossRequired = false;
    this.bossDefeated = false;
    this.challengePassed = false;
    this.portalUnlocked = false;
    this.nextMissionEntered = false;
    this._finalValidationVerified = false;
    this.campaignCompleted = Boolean(this.progressStore?.isCampaignCompleted?.());
    this._bossVictoryPersisted = false;
    this._lastPersistResult = null;
    this.failureReason = '';
    this.lastResult = null;

    this._stateListeners = new Set();
    this._rewardListeners = new Set();
    this._isStarting = false;
  }

  /**
   * True whenever a campaign mission is actively in progress (distinct from ?play=1 sandbox).
   */
  get isMissionActive() {
    return Boolean(this.currentMissionId && this.state === MissionStatus.ACTIVE);
  }

  /**
   * True whenever a mission context (active, completed, or failed) owns the gameplay session.
   */
  get hasActiveContext() {
    return Boolean(this.currentMissionId);
  }

  get isStarting() {
    return this._isStarting;
  }

  /**
   * Register a listener notified whenever mission lifecycle state or objectives change.
   * @param {(snapshot: object) => void} listener
   * @returns {() => void}
   */
  onStateChange(listener) {
    this._stateListeners.add(listener);
    listener(this.getSnapshot());
    return () => this._stateListeners.delete(listener);
  }

  /**
   * Register a generic mission reward callback triggered on confirmed completion (Missions 01-04).
   * Reward payload remains empty (null) until team-supplied fragments are integrated.
   * @param {(rewardEvent: { missionId: string, missionNumber: string, payload: null, nextMissionId: string | null }) => void} listener
   * @returns {() => void}
   */
  onReward(listener) {
    this._rewardListeners.add(listener);
    return () => this._rewardListeners.delete(listener);
  }

  /**
   * Look up a mission definition by ID.
   * @param {string} missionId
   */
  getMissionDefinition(missionId) {
    return CAMPAIGN_MISSIONS.find((m) => m.id === missionId) || null;
  }

  /**
   * Launch an unlocked mission into Three.js gameplay.
   * @param {string} missionId
   * @param {{ preservePartyState?: boolean }} [launchOptions]
   * @returns {Promise<boolean>}
   */
  async startMission(missionId, launchOptions = {}) {
    if (this._isStarting) return false;
    const mission = this.getMissionDefinition(missionId);
    if (!mission || (!launchOptions.bypassLock && !this.progressStore.isPlayable(missionId))) {
      return false;
    }

    this._isStarting = true;
    this.currentMissionId = mission.id;
    this.state = MissionStatus.ACTIVE;
    this.failureReason = '';
    this.lastResult = null;
    this._initObjectivesForMission(mission);

    try {
      await this._onPrepareWorld(mission, launchOptions);
      this._syncHudQuest();
      this._emitState();
      return true;
    } catch (error) {
      this.currentMissionId = null;
      this.state = MissionStatus.AVAILABLE;
      this.objectives = [];
      this.requiredEnemiesRemaining = 0;
      this.bossRequired = false;
      this.bossDefeated = false;
      this.challengePassed = false;
      this.portalUnlocked = false;
      this.nextMissionEntered = false;
      this._finalValidationVerified = false;
      this._bossVictoryPersisted = false;
      this._lastPersistResult = null;
      this.failureReason = '';
      this.lastResult = null;
      this._emitState();
      throw error;
    } finally {
      this._isStarting = false;
    }
  }

  /**
   * Retry the current active/failed/completed mission from the beginning.
   * @returns {Promise<boolean>}
   */
  async retryMission() {
    if (!this.currentMissionId) return false;
    return this.startMission(this.currentMissionId);
  }

  /**
   * Exit current mission cleanly and return to Mission Selection UI.
   */
  exitMission() {
    const exitedMission = this.getMissionDefinition(this.currentMissionId);
    this.currentMissionId = null;
    this.state = MissionStatus.AVAILABLE;
    this.objectives = [];
    this.requiredEnemiesRemaining = 0;
    this.bossRequired = false;
    this.bossDefeated = false;
    this.challengePassed = false;
    this.portalUnlocked = false;
    this.nextMissionEntered = false;
    this._finalValidationVerified = false;
    this.campaignCompleted = Boolean(this.progressStore?.isCampaignCompleted?.());
    this._bossVictoryPersisted = false;
    this._lastPersistResult = null;
    this.failureReason = '';
    this.lastResult = null;
    this._emitState();
    this._onExitToMissions?.(exitedMission);
  }

  /**
   * Update completion status for a specific mission objective index.
   * @param {number} index
   * @param {boolean} [completed=true]
   */
  setObjectiveCompleted(index, completed = true) {
    if (!this.isMissionActive) return;
    if (index < 0 || index >= this.objectives.length) return;
    const nextVal = Boolean(completed);
    if (this.objectives[index].completed === nextVal) return;
    this.objectives[index].completed = nextVal;
    this._syncHudQuest();
    this._emitState();
  }

  /**
   * Configure required enemy/boss counts for active encounter verification.
   * Prevents accidental mission victory when a single unlinked enemy dies.
   * @param {object} config
   * @param {number} [config.requiredEnemiesRemaining=0]
   * @param {boolean} [config.bossRequired=false]
   */
  setCompletionRequirements({ requiredEnemiesRemaining = 0, bossRequired = false } = {}) {
    this.requiredEnemiesRemaining = Math.max(0, Math.round(requiredEnemiesRemaining));
    this.bossRequired = Boolean(bossRequired);
    this.bossDefeated = !this.bossRequired;
    this._emitState();
  }

  /**
   * Record defeat of an enemy belonging to the active mission.
   * Victory is evaluated against ALL objectives and boss flags—never on a lone kill by itself.
   * @param {{ isRequired?: boolean, isBoss?: boolean }} enemyMeta
   */
  recordEnemyDefeated(enemyMeta = {}) {
    if (!this.isMissionActive) return;
    if (enemyMeta.isRequired && this.requiredEnemiesRemaining > 0) {
      this.requiredEnemiesRemaining = Math.max(0, this.requiredEnemiesRemaining - 1);
    }
    if (enemyMeta.isBoss && this.bossRequired) {
      this.bossDefeated = true;
    }
    this._emitState();
  }

  /**
   * Evaluate whether all completion conditions (objectives + required enemies + boss) are satisfied.
   * @returns {boolean}
   */
  canCompleteMission() {
    if (!this.isMissionActive) return false;
    const allObjectivesDone =
      this.objectives.length === 0 || this.objectives.every((obj) => obj.completed);
    const enemiesCleared = this.requiredEnemiesRemaining <= 0;
    const bossCleared = !this.bossRequired || this.bossDefeated;
    return allObjectivesDone && enemiesCleared && bossCleared;
  }

  /**
   * Confirm mission completion once all conditions are satisfied.
   * Marks COMPLETED, fires generic reward hook for Missions 01-04 (empty payload),
   * and unlocks the next mission in MissionProgressStore.
   * @returns {boolean}
   */
  confirmMissionComplete() {
    if (!this.canCompleteMission()) {
      return false;
    }

    const mission = this.getMissionDefinition(this.currentMissionId);
    if (!mission) return false;

    this.state = MissionStatus.COMPLETED;
    const progressUpdate = this.progressStore.markMissionCompleted(mission.id);
    // For Missions 1-4 replays, restore already-passed challenge & unlocked portal state.
    // For Mission 5 replays, require fresh trusted Python challenge validation on each run
    // so the complete victory ending (portal collapse, celebration, credits, teaser) replays
    // safely while preserving saved campaign completion & reward history in progressStore.
    if (mission.id !== 'mission-05' && progressUpdate.challengePassed) {
      this.challengePassed = true;
      this.portalUnlocked = Boolean(mission.nextMissionId && progressUpdate.portalUnlocked);
    } else if (mission.id === 'mission-05') {
      this.challengePassed = false;
      this._finalValidationVerified = false;
      this.portalUnlocked = false;
    }

    // Never grant a code fragment on boss defeat alone — fragments are awarded ONLY after
    // genuine Python challenge validation succeeds in confirmChallengePassed().
    const existingFragment = this.progressStore.getMissionFragment(mission.id);
    const hasAllFragments = this.progressStore.hasAllFragments();
    const missingFragments = this.progressStore.getMissingFragments();

    this.lastResult = {
      outcome: MissionStatus.COMPLETED,
      missionId: mission.id,
      missionLabel: mission.label,
      missionTitle: mission.title,
      bossDefeated: true,
      challengePassed: this.challengePassed,
      portalUnlocked: this.portalUnlocked,
      nextMissionEntered: this.nextMissionEntered,
      unlockedMissionId: progressUpdate.unlockedMissionId,
      nextMissionId: mission.nextMissionId,
      nextMissionUnlocked:
        Boolean(mission.nextMissionId) && this.progressStore.isPlayable(mission.nextMissionId),
      rewardTriggered: false,
      rewardPayload: existingFragment,
      fragmentRecord: this.progressStore.getMissionFragmentRecord(mission.id),
      hasAllFragments,
      missingFragments,
      canOpenFinalChallenge: mission.id === 'mission-05' ? hasAllFragments : true,
    };

    this._syncHudQuest();
    this._emitState();
    return true;
  }

  /**
   * Check whether Mission 05's Final Code Assembly Challenge can be activated.
   * Requires Malakor defeated AND all four exact code fragments (1-4) collected.
   */
  canOpenFinalAssemblyChallenge() {
    if (this.currentMissionId !== 'mission-05' || this.state !== MissionStatus.COMPLETED) {
      return false;
    }
    return Boolean(this.bossDefeated && this.progressStore.hasAllFragments());
  }

  /**
   * Validate an authoritative Python test-runner result object before unlocking any
   * portal or awarding any fragment. Rejects missing/malformed/mismatched/failing results.
   */
  _isTrustedPassingValidation(missionId, validationResult) {
    if (!validationResult || typeof validationResult !== 'object') {
      return { ok: false, reason: 'MISSING_VALIDATION_RESULT' };
    }
    if (validationResult.allPassed !== true) {
      return { ok: false, reason: 'TESTS_NOT_PASSED' };
    }
    if (!Array.isArray(validationResult.results) || validationResult.results.length === 0) {
      return { ok: false, reason: 'MISSING_TEST_RESULTS' };
    }
    const totalCount = Number(validationResult.totalCount);
    const passedCount = Number(validationResult.passedCount);
    if (
      !Number.isInteger(totalCount) ||
      totalCount <= 0 ||
      totalCount !== validationResult.results.length ||
      passedCount !== totalCount
    ) {
      return { ok: false, reason: 'MALFORMED_VALIDATION_COUNTS' };
    }
    if (!validationResult.results.every((r) => r && typeof r === 'object' && r.passed === true)) {
      return { ok: false, reason: 'TEST_CASE_FAILED' };
    }
    if (validationResult.missionId !== missionId) {
      return { ok: false, reason: 'MISSION_ID_MISMATCH' };
    }
    const expectedChallenge = getMissionPythonChallenge(missionId);
    if (!expectedChallenge || validationResult.challengeId !== expectedChallenge.id) {
      return { ok: false, reason: 'CHALLENGE_ID_MISMATCH' };
    }
    return { ok: true, reason: null };
  }

  /**
   * Record genuine Python challenge pass after all test cases succeed, awarding the exact
   * code fragment (Missions 1-4 only) and unlocking the exit portal / next mission.
   * For Mission 5, requires all 4 fragments collected and grants NO fifth fragment.
   * Guarded idempotently against duplicate submissions and rejects untrusted results.
   * @param {object} validationResult Authoritative result returned by the Python test runner
   */
  confirmChallengePassed(validationResult) {
    if (!this.currentMissionId || this.state !== MissionStatus.COMPLETED || this.challengePassed) {
      return {
        ok: false,
        reason: this.challengePassed ? 'ALREADY_PASSED' : 'INVALID_STATE',
        portalUnlocked: this.portalUnlocked,
        unlockedMissionId: null,
        fragment: null,
      };
    }
    const mission = this.getMissionDefinition(this.currentMissionId);
    if (!mission) {
      return {
        ok: false,
        reason: 'UNKNOWN_MISSION',
        portalUnlocked: false,
        unlockedMissionId: null,
        fragment: null,
      };
    }

    // Mission 05 Final Assembly cannot be passed unless all 4 exact fragments are collected.
    if (mission.id === 'mission-05' && !this.progressStore.hasAllFragments()) {
      return {
        ok: false,
        reason: 'MISSING_FRAGMENTS',
        portalUnlocked: false,
        unlockedMissionId: null,
        fragment: null,
        missingFragments: this.progressStore.getMissingFragments(),
      };
    }

    const trustCheck = this._isTrustedPassingValidation(mission.id, validationResult);
    if (!trustCheck.ok) {
      return {
        ok: false,
        reason: trustCheck.reason,
        portalUnlocked: false,
        unlockedMissionId: null,
        fragment: null,
      };
    }

    const update = this.progressStore.markChallengePassed(mission.id, {
      challengeId: validationResult.challengeId,
      engine: validationResult.engine || null,
    });
    if (!update.ok) {
      return {
        ok: false,
        reason: update.reason || 'PERSISTENCE_REJECTED',
        portalUnlocked: false,
        unlockedMissionId: null,
        fragment: null,
        missingFragments: update.missingFragments || [],
      };
    }

    this.challengePassed = true;
    this.portalUnlocked = Boolean(mission.nextMissionId && update.portalUnlocked);
    if (mission.id === 'mission-05') {
      this._finalValidationVerified = true;
    }

    let rewardTriggered = false;
    if (mission.hasRewardHook && update.rewardNewlyGranted && update.fragment) {
      rewardTriggered = true;
      this._emitReward({
        missionId: mission.id,
        missionNumber: mission.number,
        fragmentId: update.fragmentRecord?.id || null,
        fragmentName: update.fragmentRecord?.name || null,
        payload: update.fragment,
        nextMissionId: update.unlockedMissionId || mission.nextMissionId,
      });
    }

    if (this.lastResult && this.lastResult.outcome === MissionStatus.COMPLETED) {
      this.lastResult = {
        ...this.lastResult,
        challengePassed: true,
        portalUnlocked: this.portalUnlocked,
        unlockedMissionId: update.unlockedMissionId,
        nextMissionUnlocked:
          Boolean(mission.nextMissionId) && this.progressStore.isPlayable(mission.nextMissionId),
        rewardTriggered,
        rewardPayload: update.fragment,
        fragmentRecord: update.fragmentRecord,
        hasAllFragments: this.progressStore.hasAllFragments(),
        missingFragments: this.progressStore.getMissingFragments(),
      };
    }

    this._syncHudQuest();
    this._emitState();
    return {
      ok: true,
      portalUnlocked: this.portalUnlocked,
      unlockedMissionId: update.unlockedMissionId,
      fragment: update.fragment,
      fragmentRecord: update.fragmentRecord,
      rewardTriggered,
    };
  }

  markNextMissionEntered() {
    if (!this.currentMissionId || !this.challengePassed || !this.portalUnlocked) return false;
    this.nextMissionEntered = true;
    this.progressStore.markNextMissionEntered(this.currentMissionId);
    if (this.lastResult) {
      this.lastResult = {
        ...this.lastResult,
        nextMissionEntered: true,
      };
    }
    this._emitState();
    return true;
  }

  canEnterExitPortal() {
    if (!this.currentMissionId || this.state !== MissionStatus.COMPLETED) return false;
    const mission = this.getMissionDefinition(this.currentMissionId);
    if (!mission?.nextMissionId) return false;
    return Boolean(
      this.bossDefeated &&
        this.challengePassed &&
        this.portalUnlocked &&
        this.progressStore.isChallengePassed(mission.id) &&
        this.progressStore.isPortalUnlocked(mission.id)
    );
  }

  canEnterFinalEndingSeal() {
    if (this.currentMissionId !== 'mission-05' || this.state !== MissionStatus.COMPLETED) {
      return false;
    }
    return Boolean(
      this.bossDefeated &&
        this.progressStore.isBossDefeated('mission-05') &&
        this.progressStore.hasAllFragments() &&
        this.challengePassed &&
        this.progressStore.isChallengePassed('mission-05') &&
        this._finalValidationVerified
    );
  }

  markCampaignCompleted() {
    if (!this.canEnterFinalEndingSeal()) return false;
    const ok = this.progressStore.markCampaignCompleted();
    if (!ok) return false;
    this.campaignCompleted = true;
    if (this.lastResult) {
      this.lastResult = {
        ...this.lastResult,
        campaignCompleted: true,
      };
    }
    this._emitState();
    return true;
  }

  /**
   * Persist mission completion and unlock the next mission immediately upon boss defeat
   * so ESC, portal failures, or browser refreshes can never lose campaign progress.
   * @returns {{ persisted: boolean, missionId: string | null, unlockedMissionId: string | null, rewardTriggered: boolean }}
   */
  persistBossVictoryNow() {
    if (!this.isMissionActive || !this.currentMissionId) {
      return { persisted: false, missionId: null, unlockedMissionId: null, rewardTriggered: false };
    }
    const mission = this.getMissionDefinition(this.currentMissionId);
    if (!mission) {
      return { persisted: false, missionId: null, unlockedMissionId: null, rewardTriggered: false };
    }

    this.requiredEnemiesRemaining = 0;
    this.bossDefeated = true;
    for (let i = 0; i < this.objectives.length; i++) {
      this.objectives[i].completed = true;
    }

    if (!this._bossVictoryPersisted) {
      this._lastPersistResult = this.progressStore.markMissionCompleted(mission.id);
      this._bossVictoryPersisted = true;
    }

    this._syncHudQuest();
    this._emitState();
    return {
      persisted: true,
      missionId: mission.id,
      unlockedMissionId: this._lastPersistResult?.unlockedMissionId || null,
      rewardTriggered: Boolean(this._lastPersistResult?.rewardTriggered),
    };
  }

  /**
   * Mark the active mission failed (e.g. party defeated or fail condition met).
   * Once the boss victory is persisted, a mission can never be overwritten as failed.
   * @param {string} [reason]
   * @returns {boolean}
   */
  failMission(reason = 'Party fallen in combat.') {
    if (!this.isMissionActive || this._bossVictoryPersisted) return false;
    const mission = this.getMissionDefinition(this.currentMissionId);
    if (!mission) return false;

    this.state = MissionStatus.FAILED;
    this.failureReason = reason;
    this.lastResult = {
      outcome: MissionStatus.FAILED,
      missionId: mission.id,
      missionLabel: mission.label,
      missionTitle: mission.title,
      reason,
      nextMissionUnlocked: false,
      rewardTriggered: false,
      rewardPayload: null,
    };

    this._syncHudQuest();
    this._emitState();
    return true;
  }

  getSnapshot() {
    const mission = this.getMissionDefinition(this.currentMissionId);
    return {
      currentMissionId: this.currentMissionId,
      missionTitle: mission?.title || null,
      state: this.state,
      objectives: this.objectives.map((o) => ({ ...o })),
      requiredEnemiesRemaining: this.requiredEnemiesRemaining,
      bossRequired: this.bossRequired,
      bossDefeated: this.bossDefeated,
      challengePassed: this.challengePassed,
      portalUnlocked: this.portalUnlocked,
      nextMissionEntered: this.nextMissionEntered,
      campaignCompleted: this.campaignCompleted || this.progressStore.isCampaignCompleted(),
      canEnterPortal: this.canEnterExitPortal(),
      canEnterFinalSeal: this.canEnterFinalEndingSeal(),
      canOpenFinalChallenge: this.canOpenFinalAssemblyChallenge(),
      hasAllFragments: this.progressStore.hasAllFragments(),
      collectedFragments: this.progressStore.getCollectedFragments(),
      missingFragments: this.progressStore.getMissingFragments(),
      canComplete: this.canCompleteMission(),
      failureReason: this.failureReason,
      lastResult: this.lastResult ? { ...this.lastResult } : null,
      progress: this.progressStore.getSnapshot(),
    };
  }

  _initObjectivesForMission(mission) {
    const objectiveTexts = mission.briefing?.objectives || [mission.description];
    this.objectives = objectiveTexts.map((text) => ({
      text,
      completed: false,
    }));
    this.requiredEnemiesRemaining = 0;
    this.bossRequired = false;
    this.bossDefeated = false;
    this.challengePassed = false;
    this.portalUnlocked = false;
    this.nextMissionEntered = false;
    this._finalValidationVerified = false;
    this.campaignCompleted = Boolean(this.progressStore?.isCampaignCompleted?.());
    this._bossVictoryPersisted = false;
    this._lastPersistResult = null;
  }

  _syncHudQuest() {
    if (!this._onQuestUpdate) return;
    const mission = this.getMissionDefinition(this.currentMissionId);
    if (!mission) return;

    if (this.state === MissionStatus.COMPLETED) {
      this._onQuestUpdate({
        label: `${mission.label} // COMPLETED`,
        title: mission.title,
        objective: 'Mission objectives cleared.',
      });
      return;
    }

    if (this.state === MissionStatus.FAILED) {
      this._onQuestUpdate({
        label: `${mission.label} // FAILED`,
        title: mission.title,
        objective: this.failureReason || 'Mission failed. Retry to try again.',
      });
      return;
    }

    const activeObj = this.objectives.find((o) => !o.completed);
    const doneCount = this.objectives.filter((o) => o.completed).length;
    this._onQuestUpdate({
      label: `${mission.label} // OBJECTIVE ${Math.min(doneCount + 1, Math.max(1, this.objectives.length))}/${Math.max(1, this.objectives.length)}`,
      title: mission.title,
      objective: activeObj ? activeObj.text : mission.description,
    });
  }

  _emitReward(rewardEvent) {
    for (const listener of this._rewardListeners) {
      listener(rewardEvent);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mission-reward', { detail: rewardEvent }));
    }
  }

  _emitState() {
    const snap = this.getSnapshot();
    for (const listener of this._stateListeners) {
      listener(snap);
    }
  }
}
