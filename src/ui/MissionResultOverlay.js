import { MissionStatus } from '../data/missionsCatalog.js';
import {
  RPG_ACCESSORIES_CATALOG,
  RPG_CONSUMABLES_CATALOG,
  RPG_MATERIALS_CATALOG,
} from '../data/rpgEquipmentCatalog.js';

const BOSS_LABEL_BY_MISSION = Object.freeze({
  'mission-01': 'the Invasion Leader',
  'mission-02': 'the Arcane Guardian',
  'mission-03': 'the Elder Grove Keeper',
  'mission-04': 'the Sanctum Architect Construct',
  'mission-05': 'Malakor, the Ashen King',
});

/**
 * Controls the dark-fantasy System overlay shown on MISSION COMPLETED or MISSION FAILED.
 * Releases pointer lock cleanly and routes APPROACH THE PORTAL, RETRY, and RETURN TO MISSIONS actions.
 */
export class MissionResultOverlay {
  /**
   * @param {object} options
   * @param {HTMLElement} options.root
   * @param {() => void} options.onRetry
   * @param {() => void} [options.onNextMission]
   * @param {() => void} [options.onExploreExitGate]
   * @param {() => void} options.onReturnToMissions
   */
  constructor({
    root,
    onRetry,
    onNextMission = null,
    onOpenChallenge = null,
    onExploreExitGate = null,
    onReturnToMissions,
  }) {
    this.root = root;
    this._badgeEl = root.querySelector('#mission-result-badge');
    this._titleEl = root.querySelector('#mission-result-title');
    this._subtitleEl = root.querySelector('#mission-result-subtitle');
    this._detailEl = root.querySelector('#mission-result-detail');
    this._nextBtn = root.querySelector('#mission-result-next-btn');
    this._exploreBtn = root.querySelector('#mission-result-explore-btn');
    this._retryBtn = root.querySelector('#mission-result-retry-btn');
    this._returnBtn = root.querySelector('#mission-result-return-btn');
    this._dismissed = false;
    this._currentMissionId = null;

    this._retryBtn?.addEventListener('click', () => onRetry?.());
    this._nextBtn?.addEventListener('click', () => {
      if (this._nextBtn.disabled) return;
      if (typeof onOpenChallenge === 'function') {
        onOpenChallenge(this._currentMissionId);
      } else {
        onNextMission?.();
      }
    });
    this._exploreBtn?.addEventListener('click', () => {
      if (this._dismissed || this._exploreBtn.disabled) return;
      this._dismissed = true;
      this.root.classList.remove('is-visible');
      this.root.setAttribute('aria-hidden', 'true');
      onExploreExitGate?.();
    });
    this._returnBtn?.addEventListener('click', () => onReturnToMissions?.());
  }

  resetDismissed() {
    this._dismissed = false;
  }

  /**
   * Update visibility and content from the latest MissionManager snapshot.
   * @param {object} snapshot
   */
  render(snapshot, { suppressOverlay = false, rewardSummary = null } = {}) {
    const result = snapshot?.lastResult;
    this._currentMissionId = result?.missionId || snapshot?.currentMissionId || null;
    const shouldShow =
      Boolean(result) &&
      !suppressOverlay &&
      (snapshot.state === MissionStatus.COMPLETED || snapshot.state === MissionStatus.FAILED);
    if (
      !result ||
      (snapshot.state !== MissionStatus.COMPLETED && snapshot.state !== MissionStatus.FAILED)
    ) {
      this._dismissed = false;
    }
    const isVisible = shouldShow && !this._dismissed;

    this.root.classList.toggle('is-visible', isVisible);
    this.root.setAttribute('aria-hidden', String(!isVisible));

    if (!isVisible) {
      this.root.classList.remove('is-completed', 'is-failed');
      return;
    }

    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }

    const isCompleted = result.outcome === MissionStatus.COMPLETED;
    const isFinalMission = result.missionId === 'mission-05';
    const challengePassed = Boolean(result.challengePassed);
    const portalUnlocked = Boolean(result.portalUnlocked && !isFinalMission && result.nextMissionId);
    const bossLabel = BOSS_LABEL_BY_MISSION[result.missionId] || 'the mission boss';

    this.root.classList.toggle('is-completed', isCompleted);
    this.root.classList.toggle('is-failed', !isCompleted);

    if (this._badgeEl) {
      this._badgeEl.textContent = `${result.missionLabel} // ${result.missionTitle}`;
    }
    if (this._titleEl) {
      this._titleEl.textContent = isCompleted ? 'MISSION COMPLETED!' : 'MISSION FAILED';
    }
    if (this._subtitleEl) {
      if (isCompleted) {
        const missingFrags = Array.isArray(snapshot?.missingFragments)
          ? snapshot.missingFragments
          : Array.isArray(result?.missingFragments)
            ? result.missingFragments
            : [];
        const hasAllFrags = Boolean(
          snapshot?.hasAllFragments ?? result?.hasAllFragments ?? missingFrags.length === 0
        );
        if (!challengePassed) {
          if (isFinalMission && !hasAllFrags) {
            this._subtitleEl.textContent = `You defeated ${bossLabel}! Collect all four code fragments before the Final Code Assembly Challenge can unlock.`;
          } else if (isFinalMission) {
            this._subtitleEl.textContent = `You defeated ${bossLabel} and collected all four fragments! Complete the Final Code Assembly Challenge to shut down the portal.`;
          } else {
            this._subtitleEl.textContent = `You defeated ${bossLabel} and completed ${result.missionLabel}! Complete the Python challenge to unlock the exit portal and earn its code fragment.`;
          }
        } else if (isFinalMission) {
          this._subtitleEl.textContent = `ALL TEST CASES PASSED! Return to the original city to witness the portal collapse and the citizens' celebration.`;
        } else {
          this._subtitleEl.textContent = `ALL TEST CASES PASSED! Code fragment collected and exit portal unlocked — approach the portal to advance to the next mission.`;
        }
      } else {
        this._subtitleEl.textContent =
          result.reason || 'Combat failure detected. Regroup and retry the operation.';
      }
    }
    if (this._detailEl) {
      const missingFrags = Array.isArray(snapshot?.missingFragments)
        ? snapshot.missingFragments
        : Array.isArray(result?.missingFragments)
          ? result.missingFragments
          : [];
      const hasAllFrags = Boolean(
        snapshot?.hasAllFragments ?? result?.hasAllFragments ?? missingFrags.length === 0
      );
      const fragRec = result?.fragmentRecord || null;
      const escape = (s) =>
        String(s ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
      const buildRewardSummaryHtml = (summary) => {
        if (!summary) return '';
        if (summary.alreadyClaimed) {
          return `<div class="mission-result-rewards is-claimed"><strong>MISSION REWARDS</strong><span>Already claimed on a previous clear — no duplicate grant.</span></div>`;
        }
        const chips = [];
        if (summary.coins > 0) chips.push(`<span class="mrr-chip mrr-chip--coins">+${summary.coins} Coins</span>`);
        if (summary.xp > 0) chips.push(`<span class="mrr-chip mrr-chip--xp">+${summary.xp} XP</span>`);
        if (summary.upgradePoints > 0) {
          chips.push(`<span class="mrr-chip mrr-chip--pts">+${summary.upgradePoints} Upgrade ${summary.upgradePoints === 1 ? 'Point' : 'Points'}</span>`);
        }
        for (const [mId, qty] of Object.entries(summary.materials || {})) {
          if (qty > 0) {
            const name = RPG_MATERIALS_CATALOG[mId]?.name || mId;
            chips.push(`<span class="mrr-chip">+${qty} ${escape(name)}</span>`);
          }
        }
        for (const [cId, qty] of Object.entries(summary.consumables || {})) {
          if (qty > 0) {
            const name = RPG_CONSUMABLES_CATALOG[cId]?.name || cId;
            chips.push(`<span class="mrr-chip">+${qty} ${escape(name)}</span>`);
          }
        }
        for (const accId of summary.accessories || []) {
          const name = RPG_ACCESSORIES_CATALOG[accId]?.name || accId;
          chips.push(`<span class="mrr-chip mrr-chip--gear">Gear: ${escape(name)}</span>`);
        }
        for (const accId of summary.alreadyOwnedAccessories || []) {
          const name = RPG_ACCESSORIES_CATALOG[accId]?.name || accId;
          chips.push(`<span class="mrr-chip mrr-chip--muted">${escape(name)} (Already Owned)</span>`);
        }
        if (chips.length === 0) return '';
        return `
          <div class="mission-result-rewards">
            <div class="mission-result-rewards__head">MISSION REWARDS EARNED</div>
            <div class="mission-result-rewards__list">${chips.join('')}</div>
          </div>
        `;
      };
      const rewardsHtml = isCompleted && challengePassed ? buildRewardSummaryHtml(rewardSummary) : '';

      if (isCompleted && !challengePassed) {
        if (isFinalMission && !hasAllFrags) {
          const names = missingFrags.map((f) => f.name).join(' · ');
          this._detailEl.textContent = `FINAL CHALLENGE LOCKED // MISSING FRAGMENTS: ${names || 'Fragments 1–4 required'} — REWARDS PENDING.`;
        } else if (isFinalMission) {
          this._detailEl.textContent =
            'ALL 4 FRAGMENTS READY // COMPLETE FINAL CODE ASSEMBLY CHALLENGE TO CLAIM FINAL REWARDS & UNLOCK VICTORY SEAL.';
        } else {
          this._detailEl.textContent =
            'PYTHON CHALLENGE GATE // PORTAL LOCKED, FRAGMENT & MISSION REWARDS PENDING UNTIL ALL TEST CASES PASS.';
        }
        this._detailEl.hidden = false;
      } else if (isCompleted && challengePassed && !isFinalMission) {
        const fragHtml =
          fragRec?.name && fragRec?.code
            ? `
            <div class="mission-result-frag-head">FRAGMENT COLLECTED // ${escape(fragRec.name)}</div>
            <pre class="mission-result-frag-code"><code>${escape(fragRec.code)}</code></pre>
            <div class="mission-result-frag-sub">EXIT PORTAL UNLOCKED // NEXT MISSION READY.</div>
          `
            : `<div class="mission-result-frag-sub">EXIT PORTAL UNLOCKED // NEXT MISSION READY.</div>`;
        this._detailEl.innerHTML = `${rewardsHtml}${fragHtml}`;
        this._detailEl.hidden = false;
      } else if (isCompleted && challengePassed && isFinalMission) {
        this._detailEl.innerHTML = `${rewardsHtml}<div class="mission-result-frag-sub">ALL 4 FRAGMENTS ASSEMBLED // READY TO RETURN TO THE CITY &amp; SEAL THE PORTAL.</div>`;
        this._detailEl.hidden = false;
      } else {
        this._detailEl.textContent = '';
        this._detailEl.hidden = true;
      }
    }

    if (this._nextBtn) {
      const missingFrags = Array.isArray(snapshot?.missingFragments)
        ? snapshot.missingFragments
        : Array.isArray(result?.missingFragments)
          ? result.missingFragments
          : [];
      const hasAllFrags = Boolean(
        snapshot?.hasAllFragments ?? result?.hasAllFragments ?? missingFrags.length === 0
      );
      const showChallengeGateBtn = isCompleted && !challengePassed;
      const disableFinalChallenge = isFinalMission && !hasAllFrags;
      this._nextBtn.textContent = disableFinalChallenge
        ? 'COLLECT ALL 4 FRAGMENTS FIRST'
        : isFinalMission
          ? 'FINAL CODE ASSEMBLY'
          : 'NEXT MISSION';
      this._nextBtn.hidden = !showChallengeGateBtn;
      this._nextBtn.disabled = !showChallengeGateBtn || disableFinalChallenge;
    }
    if (this._exploreBtn) {
      const showPortalBtn =
        isCompleted &&
        challengePassed &&
        (portalUnlocked || (isFinalMission && Boolean(snapshot?.canEnterFinalSeal)));
      this._exploreBtn.textContent = isFinalMission ? 'RETURN TO CITY' : 'APPROACH THE PORTAL';
      this._exploreBtn.hidden = !showPortalBtn;
      this._exploreBtn.disabled = !showPortalBtn;
    }
    if (this._returnBtn) {
      this._returnBtn.textContent =
        isCompleted && isFinalMission && challengePassed
          ? 'FINAL VICTORY · RETURN TO MISSIONS'
          : 'RETURN TO MISSIONS';
    }
    if (this._retryBtn) {
      this._retryBtn.textContent = isCompleted ? 'REPLAY' : 'RETRY';
    }
  }
}
