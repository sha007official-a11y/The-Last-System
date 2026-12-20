import {
  COMBAT_CLASSES,
  CombatRole,
} from '../data/combatClassCatalog.js';
import {
  MAGE_UPGRADE_DEFS,
  RUSHER_UPGRADE_DEFS,
  SWORD_EVOLUTION_STAGES,
} from '../data/progressionCatalog.js';

/**
 * Dedicated permanent character progression & class evolution screen.
 * Displays shared Party Level, Total XP, XP to next level, Upgrade Points,
 * Runeblade Sword Evolution (P1 Male Ranger), and Arcane/Lightning Magic Evolution (P2 Female Ranger).
 */
export class EvolutionScreen {
  /**
   * @param {object} options
   * @param {HTMLElement} options.root
   * @param {import('../progression/ProgressionManager.js').ProgressionManager} options.progressionManager
   * @param {() => void} options.onClose
   */
  constructor({
    root,
    progressionManager,
    onClose,
    getCharacterVitals = null,
    onOpenHpChallenge = null,
    onConfirmHpUpgrade = null,
    onPurchaseSkillUpgrade = null,
  }) {
    this.root = root;
    this.progressionManager = progressionManager;
    this._onClose = onClose;
    this._getCharacterVitals = getCharacterVitals;
    this._onOpenHpChallenge = onOpenHpChallenge;
    this._onConfirmHpUpgrade = onConfirmHpUpgrade;
    this._onPurchaseSkillUpgrade = onPurchaseSkillUpgrade;
    this.isOpen = false;
    this._hpFeedbackMsg = { male_ranger: '', female_ranger: '' };
    this._hpActionBusy = false;

    this._renderShell();
    this._bindEvents();

    this._unsubscribe = this.progressionManager.subscribe((snap) => {
      this.render(snap);
    });
  }

  _renderShell() {
    this.root.innerHTML = `
      <div class="evo-backdrop" data-evo-close="1"></div>
      <div class="evo-panel" role="dialog" aria-modal="true" aria-labelledby="evo-title">
        <header class="evo-header">
          <div>
            <p class="evo-eyebrow">THE LAST SYSTEM // CHARACTER EVOLUTION</p>
            <h1 id="evo-title" class="evo-title">PARTY PROGRESSION & UPGRADES</h1>
          </div>
          <div class="evo-header__right">
            <div class="evo-points-pill" id="evo-points-pill">
              <span class="evo-points-pill__label">UPGRADE POINTS</span>
              <span id="evo-points-value" class="evo-points-pill__val">0</span>
            </div>
            <button id="evo-close-btn" type="button" class="evo-close-btn">RETURN [U / ESC]</button>
          </div>
        </header>

        <section class="evo-xp-summary" aria-label="Shared Party XP">
          <div class="evo-xp-summary__top">
            <div class="evo-level-chip">
              <span class="evo-level-chip__sub">PARTY LEVEL</span>
              <strong id="evo-level-value" class="evo-level-chip__num">LV. 01</strong>
            </div>
            <div class="evo-xp-stats">
              <div class="evo-xp-stats__row">
                <span>EXPERIENCE PROGRESS</span>
                <span id="evo-xp-next-text">0 / 80 XP TO NEXT LEVEL</span>
              </div>
              <div class="evo-xp-bar-track">
                <div id="evo-xp-bar-fill" class="evo-xp-bar-fill"></div>
              </div>
              <div class="evo-xp-stats__meta">
                <span>TOTAL EARNED: <strong id="evo-total-xp-value">0 XP</strong></span>
                <span class="evo-xp-stats__hint">Shared party XP — distinct permanent upgrades per hero</span>
              </div>
            </div>
          </div>
        </section>

        <div class="evo-columns">
          <!-- P1: Male Ranger Sword Evolution -->
          <section class="evo-class-card evo-class-card--rusher" aria-label="Male Ranger Sword Evolution">
            <header class="evo-class-card__head">
              <div>
                <span class="evo-role-badge evo-role-badge--rusher">P1 · RUSHER // MELEE</span>
                <h2 class="evo-class-card__name">MALE RANGER</h2>
              </div>
              <div id="evo-sword-stage-badge" class="evo-stage-badge">STAGE 1 · Dormant Runeblade</div>
            </header>
            <div id="evo-rusher-stats" class="evo-stat-strip"></div>
            <div id="evo-rusher-hp" class="evo-hp-box" aria-label="Hero HP Upgrade"></div>
            <div id="evo-rusher-list" class="evo-upgrade-list"></div>
          </section>

          <!-- P2: Female Ranger Magic Evolution -->
          <section class="evo-class-card evo-class-card--mage" aria-label="Female Ranger Magic Evolution">
            <header class="evo-class-card__head">
              <div>
                <span class="evo-role-badge evo-role-badge--mage">P2 · MAGE // LIGHTNING & ARCANE</span>
                <h2 class="evo-class-card__name">FEMALE RANGER</h2>
              </div>
              <div id="evo-magic-stage-badge" class="evo-stage-badge evo-stage-badge--mage">ARCANE TIER I</div>
            </header>
            <div id="evo-mage-stats" class="evo-stat-strip"></div>
            <div id="evo-mage-hp" class="evo-hp-box" aria-label="Female Ranger HP Upgrade"></div>
            <div id="evo-mage-list" class="evo-upgrade-list"></div>
          </section>
        </div>
      </div>
    `;

    this._pointsValueEl = this.root.querySelector('#evo-points-value');
    this._pointsPillEl = this.root.querySelector('#evo-points-pill');
    this._levelValueEl = this.root.querySelector('#evo-level-value');
    this._xpNextTextEl = this.root.querySelector('#evo-xp-next-text');
    this._xpBarFillEl = this.root.querySelector('#evo-xp-bar-fill');
    this._totalXpEl = this.root.querySelector('#evo-total-xp-value');
    this._swordStageEl = this.root.querySelector('#evo-sword-stage-badge');
    this._magicStageEl = this.root.querySelector('#evo-magic-stage-badge');
    this._rusherStatsEl = this.root.querySelector('#evo-rusher-stats');
    this._mageStatsEl = this.root.querySelector('#evo-mage-stats');
    this._rusherHpEl = this.root.querySelector('#evo-rusher-hp');
    this._mageHpEl = this.root.querySelector('#evo-mage-hp');
    this._rusherListEl = this.root.querySelector('#evo-rusher-list');
    this._mageListEl = this.root.querySelector('#evo-mage-list');
    this._closeBtn = this.root.querySelector('#evo-close-btn');
  }

  _bindEvents() {
    this._closeBtn?.addEventListener('click', () => this.close());
    this.root.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.dataset.evoClose === '1') {
        this.close();
        return;
      }
      const hpBtn = target.closest('[data-hp-action]');
      if (hpBtn instanceof HTMLButtonElement && !hpBtn.disabled) {
        const action = hpBtn.dataset.hpAction;
        const cid = hpBtn.dataset.charId;
        if (!cid) return;
        const preview = this.progressionManager.getHpUpgradePreview(cid);
        if (!preview || preview.isMaxed) return;

        if (action === 'challenge') {
          if (!preview.hasEnoughPoints) return;
          this._hpFeedbackMsg[cid] = '';
          this._onOpenHpChallenge?.(cid, preview);
          return;
        }
        if (action === 'confirm') {
          if (this._hpActionBusy) return;
          this._hpActionBusy = true;
          if (typeof this._onConfirmHpUpgrade === 'function') {
            Promise.resolve(this._onConfirmHpUpgrade(cid, preview.nextRank))
              .then((res) => {
                if (!res) {
                  const localRes = this.progressionManager.confirmCharacterHpUpgrade(cid, preview.nextRank);
                  this._hpFeedbackMsg[cid] = localRes.ok
                    ? `Confirmed! Max HP increased to ${localRes.newMaxHp} (+${localRes.gain} HP).`
                    : localRes.reason;
                } else {
                  this._hpFeedbackMsg[cid] = res.ok
                    ? `Confirmed! Max HP increased to ${res.newMaxHp} (+${res.gain} HP).`
                    : res.reason || 'HP upgrade rejected by server.';
                }
                this.render(this.progressionManager.getSnapshot());
              })
              .catch((err) => {
                this._hpFeedbackMsg[cid] = err?.message || 'HP upgrade failed.';
                this.render(this.progressionManager.getSnapshot());
              })
              .finally(() => {
                this._hpActionBusy = false;
              });
            return;
          }
          try {
            const res = this.progressionManager.confirmCharacterHpUpgrade(cid, preview.nextRank);
            this._hpFeedbackMsg[cid] = res.ok
              ? `Confirmed! Max HP increased to ${res.newMaxHp} (+${res.gain} HP).`
              : res.reason;
            this.render(this.progressionManager.getSnapshot());
          } finally {
            this._hpActionBusy = false;
          }
          return;
        }
      }

      const btn = target.closest('[data-upgrade-id]');
      if (btn instanceof HTMLButtonElement && !btn.disabled) {
        const track = btn.dataset.track;
        const id = btn.dataset.upgradeId;
        if (track && id) {
          if (typeof this._onPurchaseSkillUpgrade === 'function') {
            Promise.resolve(this._onPurchaseSkillUpgrade(track, id)).then((handled) => {
              if (!handled) {
                this.progressionManager.purchaseUpgrade(track, id);
              }
            }).catch(() => {});
          } else {
            this.progressionManager.purchaseUpgrade(track, id);
          }
        }
      }
    });
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.root.classList.add('is-open');
    this.root.setAttribute('aria-hidden', 'false');
    this.render(this.progressionManager.getSnapshot());
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('is-open');
    this.root.setAttribute('aria-hidden', 'true');
    this._onClose?.();
  }

  render(snap) {
    if (!snap) return;
    this._levelValueEl.textContent = `LV. ${String(snap.level).padStart(2, '0')}`;
    this._pointsValueEl.textContent = String(snap.upgradePoints);
    this._pointsPillEl.classList.toggle('has-points', snap.upgradePoints > 0);

    this._xpNextTextEl.textContent = `${snap.xpIntoLevel} / ${snap.xpForNextLevel} XP TO NEXT LEVEL`;
    this._xpBarFillEl.style.width = `${Math.round(snap.xpProgressRatio * 100)}%`;
    this._totalXpEl.textContent = `${snap.totalXp} XP`;

    const stageSpec = snap.swordStageSpec || SWORD_EVOLUTION_STAGES[0];
    this._swordStageEl.textContent = `STAGE ${snap.swordStage}/5 · ${stageSpec.name}`;
    this._magicStageEl.textContent = `ARCANE TIER ${snap.magicStage}/5`;

    // Live damage preview comparison for Rusher
    const rCfg = COMBAT_CLASSES[CombatRole.RUSHER];
    const rMod = snap.rusherMods;
    const baseCombo1 = Math.round(rCfg.comboSteps[0].damage * rMod.comboDmgMult);
    const baseCombo3 = Math.round(rCfg.comboSteps[2].damage * rMod.heavyDmgMult);
    const baseRush = Math.round(rCfg.rushAttack.damage * rMod.rushDmgMult);
    const baseHeavy = Math.round(rCfg.heavyStrike.damage * rMod.heavyDmgMult);
    this._rusherStatsEl.innerHTML = `
      <span>Combo: <strong>${baseCombo1}–${baseCombo3}</strong> dmg</span>
      <span>Rush: <strong>${baseRush}</strong> dmg</span>
      <span>Heavy Cleave: <strong>${baseHeavy}</strong> dmg</span>
    `;

    // Live damage & AoE preview for Mage
    const mCfg = COMBAT_CLASSES[CombatRole.MAGE];
    const mMod = snap.mageMods;
    const boltDmg = Math.round(mCfg.arcaneBolt.damage * mMod.boltDmgMult);
    const spearDmg = Math.round(mCfg.lightningSpear.damage * mMod.spearDmgMult);
    const burstDmg = Math.round(mCfg.thunderBurst.damage * mMod.burstDmgMult);
    const burstRad = (mCfg.thunderBurst.aoeRadius + mMod.burstRadiusBonus).toFixed(1);
    const barPct = Math.round(Math.min(88, (mCfg.arcaneBarrier.damageReduction + mMod.barrierReductionBonus) * 100));
    this._mageStatsEl.innerHTML = `
      <span>Bolt: <strong>${boltDmg}</strong></span>
      <span>Spear: <strong>${spearDmg}</strong></span>
      <span>Burst: <strong>${burstDmg}</strong> (${burstRad}m)</span>
      <span>Shield: <strong>${barPct}%</strong></span>
    `;

    this._renderHpUpgradeBox(this._rusherHpEl, 'male_ranger', 'HERO', snap);
    this._renderHpUpgradeBox(this._mageHpEl, 'female_ranger', 'FEMALE RANGER', snap);

    this._renderUpgradeList(this._rusherListEl, 'sword', RUSHER_UPGRADE_DEFS, snap.swordUpgrades, snap);
    this._renderUpgradeList(this._mageListEl, 'magic', MAGE_UPGRADE_DEFS, snap.magicUpgrades, snap);
  }

  _renderHpUpgradeBox(container, characterId, characterTitle, snap) {
    if (!container) return;
    const preview =
      snap.hpPreviews?.[characterId] || this.progressionManager.getHpUpgradePreview(characterId);
    if (!preview) return;

    const vitals = this._getCharacterVitals?.(characterId);
    const maxHp = Math.min(preview.capMaxHp, Math.max(preview.currentMaxHp, vitals?.maxHp ?? preview.currentMaxHp));
    const currentHp = Math.max(0, Math.min(maxHp, Math.round(vitals?.currentHp ?? maxHp)));
    const hpPct = maxHp > 0 ? Math.round((currentHp / maxHp) * 100) : 0;

    container.classList.toggle('is-validated', Boolean(preview.challengeValidated));
    container.classList.toggle('is-maxed', Boolean(preview.isMaxed));

    const statusText = preview.isMaxed
      ? 'MAX HP REACHED (400 / 400 HP)'
      : !preview.challengeConfigured
        ? 'PYTHON CHALLENGE NOT CONFIGURED — LOCKED'
        : preview.challengeValidated
          ? 'PYTHON CHALLENGE PASSED — READY TO CONFIRM'
          : preview.hasEnoughPoints
            ? 'PYTHON CHALLENGE REQUIRED BEFORE CONFIRMATION'
            : `INSUFFICIENT POINTS (NEED ${preview.pointCost} PT)`;

    const statusClass = preview.isMaxed
      ? 'is-maxed'
      : preview.challengeValidated
        ? 'is-validated'
        : '';

    let actionBtnHtml = '';
    if (preview.isMaxed) {
      actionBtnHtml = `
        <button type="button" class="evo-upg-btn" disabled data-hp-char="${characterId}">
          MAXED (400/400)
        </button>
      `;
    } else if (preview.challengeValidated) {
      const canConfirm = preview.hasEnoughPoints;
      actionBtnHtml = `
        <button
          type="button"
          class="evo-upg-btn evo-upg-btn--confirm"
          data-hp-action="confirm"
          data-char-id="${characterId}"
          ${canConfirm ? '' : 'disabled'}
        >
          ${canConfirm ? `CONFIRM UPGRADE (+${preview.hpGain} HP · ${preview.pointCost} PT)` : `NEED ${preview.pointCost} PT TO CONFIRM`}
        </button>
      `;
    } else {
      const canStart = preview.hasEnoughPoints;
      actionBtnHtml = `
        <button
          type="button"
          class="evo-upg-btn${canStart ? ' is-ready' : ''}"
          data-hp-action="challenge"
          data-char-id="${characterId}"
          ${canStart ? '' : 'disabled'}
        >
          ${canStart ? `UPGRADE HP (+${preview.hpGain} HP · ${preview.pointCost} PT)` : `NEED ${preview.pointCost} PT`}
        </button>
      `;
    }

    const metaRight = preview.isMaxed
      ? '<span>CAP REACHED: <strong>400 / 400 HP</strong></span>'
      : `<span>NEXT TIER: <strong>+${preview.hpGain} MAX HP</strong> (${preview.currentMaxHp} → ${preview.nextMaxHp}) · COST: <strong>${preview.pointCost} PT</strong></span>`;

    const feedback = this._hpFeedbackMsg?.[characterId]
      ? `<p class="evo-upg-card__delta">${this._hpFeedbackMsg[characterId]}</p>`
      : '';

    container.innerHTML = `
      <div class="evo-hp-box__head">
        <span class="evo-hp-box__title">${characterTitle} · VITALITY CORE (RANK ${preview.rank}/${preview.maxRank})</span>
        <strong class="evo-hp-box__val" data-hp-display="${characterId}">${currentHp} / ${maxHp} HP</strong>
      </div>
      <div class="evo-hp-track"><div class="evo-hp-fill" style="width:${hpPct}%"></div></div>
      <div class="evo-hp-box__meta">
        <span>AVAILABLE PTS: <strong>${snap.upgradePoints}</strong></span>
        ${metaRight}
      </div>
      <div class="evo-hp-box__actions">
        <span class="evo-hp-box__status ${statusClass}" data-hp-status="${characterId}">${statusText}</span>
        ${actionBtnHtml}
      </div>
      ${feedback}
    `;
  }

  _renderUpgradeList(container, track, defs, rankMap, snap) {
    container.innerHTML = '';
    for (const def of defs) {
      const rank = rankMap[def.id] || 0;
      const isMax = rank >= def.maxRank;
      const isLocked = snap.level < def.minLevel;
      const canBuy = !isLocked && !isMax && snap.upgradePoints > 0;

      const previewLine = this._formatUpgradePreview(track, def, rank);

      const card = document.createElement('div');
      card.className = `evo-upg-card${isLocked ? ' is-locked' : ''}${isMax ? ' is-max' : ''}`;
      card.innerHTML = `
        <div class="evo-upg-card__info">
          <div class="evo-upg-card__top">
            <strong class="evo-upg-card__name">${def.name}</strong>
            <span class="evo-upg-card__rank">RANK ${rank} / ${def.maxRank}</span>
          </div>
          <p class="evo-upg-card__desc">${def.description}</p>
          <p class="evo-upg-card__delta">${previewLine}</p>
        </div>
        <button
          type="button"
          class="evo-upg-btn${canBuy ? ' is-ready' : ''}"
          data-track="${track}"
          data-upgrade-id="${def.id}"
          ${canBuy ? '' : 'disabled'}
        >
          ${isLocked ? `REQ LV. ${String(def.minLevel).padStart(2, '0')}` : isMax ? 'MAXED' : 'UPGRADE (1 PT)'}
        </button>
      `;
      container.appendChild(card);
    }
  }

  _formatUpgradePreview(track, def, rank) {
    const nextRank = Math.min(def.maxRank, rank + 1);
    const isMax = rank >= def.maxRank;
    if (def.id === 'edgeTempering') {
      const cur = Math.round(20 * (1 + rank * 0.18));
      const nxt = Math.round(20 * (1 + nextRank * 0.18));
      return isMax ? `Light Slash: ${cur} base dmg (MAX)` : `Light Slash: ${cur} → ${nxt} dmg`;
    }
    if (def.id === 'breakerForce') {
      const cur = Math.round(44 * (1 + rank * 0.2));
      const nxt = Math.round(44 * (1 + nextRank * 0.2));
      return isMax ? `Crescent Cleave: ${cur} dmg (MAX)` : `Crescent Cleave: ${cur} → ${nxt} dmg`;
    }
    if (def.id === 'vanguardSurge') {
      const cur = Math.round(36 * (1 + rank * 0.22));
      const nxt = Math.round(36 * (1 + nextRank * 0.22));
      return isMax ? `Vanguard Rush: ${cur} dmg (MAX)` : `Vanguard Rush: ${cur} → ${nxt} dmg`;
    }
    if (def.id === 'runebladeMastery') {
      const curPct = rank * 14;
      const nxtPct = nextRank * 14;
      return isMax ? `All Sword: +${curPct}% (MAX)` : `All Sword: +${curPct}% → +${nxtPct}%`;
    }
    if (def.id === 'boltFocus') {
      const cur = Math.round(17 * (1 + rank * 0.2));
      const nxt = Math.round(17 * (1 + nextRank * 0.2));
      return isMax ? `Arcane Bolt: ${cur} dmg (MAX)` : `Arcane Bolt: ${cur} → ${nxt} dmg`;
    }
    if (def.id === 'spearPierce') {
      const cur = Math.round(42 * (1 + rank * 0.22));
      const nxt = Math.round(42 * (1 + nextRank * 0.22));
      return isMax ? `Lightning Spear: ${cur} dmg (MAX)` : `Lightning Spear: ${cur} → ${nxt} dmg`;
    }
    if (def.id === 'thunderTempest') {
      const curD = Math.round(34 * (1 + rank * 0.22));
      const nxtD = Math.round(34 * (1 + nextRank * 0.22));
      const curR = (6.2 + rank * 1.1).toFixed(1);
      const nxtR = (6.2 + nextRank * 1.1).toFixed(1);
      return isMax ? `Thunder Burst: ${curD} dmg / ${curR}m` : `Thunder Burst: ${curD} (${curR}m) → ${nxtD} (${nxtR}m)`;
    }
    if (def.id === 'barrierAegis') {
      const curP = 65 + rank * 6;
      const nxtP = 65 + nextRank * 6;
      const curS = (5.0 + rank * 0.8).toFixed(1);
      const nxtS = (5.0 + nextRank * 0.8).toFixed(1);
      return isMax ? `Shield: ${curP}% / ${curS}s` : `Shield: ${curP}% (${curS}s) → ${nxtP}% (${nxtS}s)`;
    }
    return def.statLabel;
  }

  dispose() {
    this._unsubscribe?.();
  }
}
