import * as THREE from 'three';

const RUSHER_ABILITY_ICONS = {
  primary: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M18.5 4.5 19.5 5.5 9.2 15.8l-1.5-1.5L18.5 4.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
      <path d="M6.4 13.4 10.6 17.6M5 19l2.4-2.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
    </svg>
  `,
  skill1: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.5 12h13.5m0 0-4.8-4.8M18 12l-4.8 4.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M3.5 8.5h4.5M3.5 15.5h4.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.65" />
    </svg>
  `,
  skill2: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5.5 18.5c3.5-6 8.5-10 13.5-12.5-2.5 5.2-6 9.8-11 13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M4.5 11.5c3.2-3.4 7-5.6 11-6.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.72" />
    </svg>
  `,
  dodge: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 17l5-5-5-5M12.5 17l5-5-5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  `,
};

const MAGE_ABILITY_ICONS = {
  primary: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3.5 14.3 9.7 20.5 12l-6.2 2.3L12 20.5 9.7 14.3 3.5 12l6.2-2.3L12 3.5Z" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" />
    </svg>
  `,
  skill1: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M13.5 3.5 6.8 13h5l-1.5 7.5 7-9.8h-5l1.2-7.2Z" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" />
    </svg>
  `,
  skill2: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.7" />
      <path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.2 2.2M15.8 15.8 18 18M18 6l-2.2 2.2M8.2 15.8 6 18" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  `,
  skill3: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3.5 18.8 6.8v5.5c0 4.2-2.8 7.6-6.8 8.7-4-1.1-6.8-4.5-6.8-8.7V6.8L12 3.5Z" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" />
    </svg>
  `,
  dodge: RUSHER_ABILITY_ICONS.dodge,
};

/**
 * Minimal transparent Action-RPG HUD controller.
 * Manages thin vitals lines, character & ability icon cooldowns, world-anchored enemy HP line,
 * floating mission directive text, and minimal combat notices.
 */
export class HudController {
  constructor({
    root,
    levelEl,
    roleTagEl,
    stageTagEl,
    healthTextEl,
    healthFillEl,
    healthTrackEl,
    xpTextEl,
    xpFillEl,
    upgradesBtnEl,
    upgradesLabelEl,
    inventoryBtnEl = null,
    levelUpToastEl,
    levelUpTitleEl,
    levelUpSubEl,
    controlsHintEl,
    questLabelEl,
    questTitleEl,
    questObjectiveEl,
    enemyCardEl,
    enemyNameEl,
    enemyStateEl,
    enemyHealthTextEl,
    enemyHealthFillEl,
    bossCardEl,
    bossNameEl,
    bossSubEl,
    bossPhaseEl,
    bossHealthTextEl,
    bossHealthFillEl,
    bossAttackEl,
    bossBannerEl,
    bossBannerTagEl,
    bossBannerTitleEl,
    bossBannerSubEl,
    respawnButtonEl,
    partyBtns = [],
    partyHpFills = [],
    abilitySlots = {},
    onRespawn,
    onOpenUpgrades,
    onOpenInventory = null,
    onSelectPartySlot,
  }) {
    this.root = root;
    this.levelEl = levelEl;
    this.roleTagEl = roleTagEl;
    this.stageTagEl = stageTagEl;
    this.healthTextEl = healthTextEl;
    this.healthFillEl = healthFillEl;
    this.healthTrackEl = healthTrackEl;
    this.xpTextEl = xpTextEl;
    this.xpFillEl = xpFillEl;
    this.upgradesBtnEl = upgradesBtnEl;
    this.upgradesLabelEl = upgradesLabelEl;
    this.inventoryBtnEl = inventoryBtnEl;
    this.levelUpToastEl = levelUpToastEl;
    this.levelUpTitleEl = levelUpTitleEl;
    this.levelUpSubEl = levelUpSubEl;
    this.controlsHintEl = controlsHintEl;

    this.questLabelEl = questLabelEl;
    this.questTitleEl = questTitleEl;
    this.questObjectiveEl = questObjectiveEl;

    this.enemyCardEl = enemyCardEl;
    this.enemyNameEl = enemyNameEl;
    this.enemyStateEl = enemyStateEl;
    this.enemyHealthTextEl = enemyHealthTextEl;
    this.enemyHealthFillEl = enemyHealthFillEl;
    this.bossCardEl = bossCardEl;
    this.bossNameEl = bossNameEl;
    this.bossSubEl = bossSubEl;
    this.bossPhaseEl = bossPhaseEl;
    this.bossHealthTextEl = bossHealthTextEl;
    this.bossHealthFillEl = bossHealthFillEl;
    this.bossAttackEl = bossAttackEl;
    this.bossBannerEl = bossBannerEl;
    this.bossBannerTagEl = bossBannerTagEl;
    this.bossBannerTitleEl = bossBannerTitleEl;
    this.bossBannerSubEl = bossBannerSubEl;
    this.respawnButtonEl = respawnButtonEl;

    this.partyBtns = partyBtns;
    this.partyHpFills = partyHpFills;
    this.abilitySlots = abilitySlots;

    this._toastTimer = null;
    this._bossBannerTimer = null;
    this._lastAbilityRole = null;
    this._projVec = new THREE.Vector3();

    if (this.respawnButtonEl && onRespawn) {
      this.respawnButtonEl.addEventListener('click', (event) => {
        event.stopPropagation();
        this.respawnButtonEl.blur();
        onRespawn();
      });
    }

    if (this.upgradesBtnEl && onOpenUpgrades) {
      this.upgradesBtnEl.addEventListener('click', (event) => {
        event.stopPropagation();
        this.upgradesBtnEl.blur();
        onOpenUpgrades();
      });
    }

    if (this.inventoryBtnEl && onOpenInventory) {
      this.inventoryBtnEl.addEventListener('click', (event) => {
        event.stopPropagation();
        this.inventoryBtnEl.blur();
        onOpenInventory();
      });
    }

    if (Array.isArray(this.partyBtns) && onSelectPartySlot) {
      this.partyBtns.forEach((btn, idx) => {
        if (!btn) return;
        btn.addEventListener('click', (event) => {
          event.stopPropagation();
          btn.blur();
          onSelectPartySlot(idx);
        });
      });
    }
  }

  setVisible(visible) {
    this.root.classList.toggle('is-visible', visible);
    this.root.setAttribute('aria-hidden', String(!visible));
  }

  /**
   * Show a brief non-blocking LEVEL UP notice during gameplay without pausing action.
   */
  showLevelUpNotice({ newLevel, pointsAwarded = 1 }) {
    if (!this.levelUpToastEl) return;
    if (this.levelUpTitleEl) {
      this.levelUpTitleEl.textContent = `PARTY LEVEL ${String(newLevel).padStart(2, '0')}`;
    }
    if (this.levelUpSubEl) {
      this.levelUpSubEl.textContent = `+${pointsAwarded} UPGRADE POINT · [U]`;
    }
    this.levelUpToastEl.hidden = false;
    if (this._toastTimer) window.clearTimeout(this._toastTimer);
    this._toastTimer = window.setTimeout(() => {
      if (this.levelUpToastEl) this.levelUpToastEl.hidden = true;
    }, 3200);
  }

  /**
   * Show a clean non-blocking Boss Entrance, Phase 2 Enraged, or Boss Defeated banner.
   */
  showBossBanner({
    tag = 'THREAT DETECTED',
    title = 'INVASION LEADER',
    sub = 'ABYSSAL VANGUARD OVERLORD',
    isEnraged = false,
    isVictory = false,
    durationMs = 2600,
  }) {
    if (!this.bossBannerEl) return;
    if (this.bossBannerTagEl) this.bossBannerTagEl.textContent = tag;
    if (this.bossBannerTitleEl) this.bossBannerTitleEl.textContent = title;
    if (this.bossBannerSubEl) this.bossBannerSubEl.textContent = sub;
    this.bossBannerEl.classList.toggle('is-enraged', Boolean(isEnraged));
    this.bossBannerEl.classList.toggle('is-victory', Boolean(isVictory));
    this.bossBannerEl.hidden = false;
    if (this._bossBannerTimer) window.clearTimeout(this._bossBannerTimer);
    this._bossBannerTimer = window.setTimeout(() => {
      if (this.bossBannerEl) this.bossBannerEl.hidden = true;
    }, durationMs);
  }

  /**
   * Position the thin enemy health line directly above the targeted enemy in 3D view.
   * Falls back cleanly to top-center when the target is behind the camera or unprojected.
   * @param {object | null} focusedEnemy
   * @param {THREE.Camera | null} camera
   * @param {{ x: number, y: number, z: number } | null} fallbackWorldPos
   */
  updateEnemyAnchor(focusedEnemy, camera, fallbackWorldPos = null) {
    if (!this.enemyCardEl || this.enemyCardEl.style.display === 'none') return;

    const worldPos = focusedEnemy?.root?.position
      ? {
          x: focusedEnemy.root.position.x,
          y: focusedEnemy.root.position.y + (focusedEnemy.headBarOffset || 2.05),
          z: focusedEnemy.root.position.z,
        }
      : fallbackWorldPos;

    if (!worldPos || !camera) {
      this._setEnemyTopFallback();
      return;
    }

    this._projVec.set(worldPos.x, worldPos.y, worldPos.z).project(camera);
    const inFront = this._projVec.z >= -1 && this._projVec.z <= 1;
    const width = window.innerWidth || 1440;
    const height = window.innerHeight || 900;
    const sx = (this._projVec.x * 0.5 + 0.5) * width;
    const sy = (-this._projVec.y * 0.5 + 0.5) * height;

    const marginX = 88;
    const onScreen = inFront && sx >= marginX && sx <= width - marginX && sy >= 44 && sy <= height - 92;

    if (!onScreen) {
      this._setEnemyTopFallback();
      return;
    }

    this.enemyCardEl.classList.remove('is-top-fallback');
    this.enemyCardEl.style.left = '0px';
    this.enemyCardEl.style.top = '0px';
    this.enemyCardEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
  }

  _setEnemyTopFallback() {
    if (!this.enemyCardEl) return;
    this.enemyCardEl.classList.add('is-top-fallback');
    this.enemyCardEl.style.left = '';
    this.enemyCardEl.style.top = '';
    this.enemyCardEl.style.transform = '';
  }

  _syncAbilityGlyphs(isMage) {
    const roleKey = isMage ? 'mage' : 'rusher';
    if (this._lastAbilityRole === roleKey) return;
    this._lastAbilityRole = roleKey;

    const icons = isMage ? MAGE_ABILITY_ICONS : RUSHER_ABILITY_ICONS;
    const keys = ['primary', 'skill1', 'skill2', 'skill3', 'dodge'];
    for (const key of keys) {
      const slotEl = this.abilitySlots?.[key];
      if (!slotEl) continue;
      if (key === 'skill3') {
        slotEl.style.display = isMage ? '' : 'none';
      }
      const glyphEl = slotEl.querySelector('.hud-ability-glyph');
      if (glyphEl && icons[key]) {
        glyphEl.innerHTML = icons[key];
      }
    }
  }

  _updateAbilityCooldowns(combatState) {
    const cds = combatState?.cooldowns || {};
    const slotRatios = {
      primary: { ratio: cds.primaryRatio || 0, active: Boolean(combatState?.isAttacking) },
      skill1: { ratio: cds.skill1Ratio || 0, active: false },
      skill2: { ratio: cds.skill2Ratio || 0, active: false },
      skill3: {
        ratio: cds.skill3Ratio || 0,
        active: (cds.barrierRatio || 0) > 0,
      },
      dodge: {
        ratio: cds.dodgeRatio || 0,
        active: Boolean(combatState?.isInvulnerable),
      },
    };

    for (const [key, info] of Object.entries(slotRatios)) {
      const slotEl = this.abilitySlots?.[key];
      if (!slotEl || slotEl.style.display === 'none') continue;
      const clamped = Math.max(0, Math.min(1, info.ratio));
      slotEl.classList.toggle('is-cooldown', clamped > 0.01);
      slotEl.classList.toggle('is-active', info.active);
      slotEl.style.setProperty('--cd-ratio', clamped.toFixed(3));
    }
  }

  _updatePartyIcons(partyList = []) {
    if (!Array.isArray(this.partyBtns) || this.partyBtns.length === 0) return;
    for (let i = 0; i < this.partyBtns.length; i++) {
      const btn = this.partyBtns[i];
      if (!btn) continue;
      const member = partyList[i];
      if (!member) continue;
      const hpRatio = Math.max(0, Math.min(1, member.healthRatio ?? 1));
      btn.classList.toggle('is-active', Boolean(member.active));
      btn.classList.toggle('is-mage', member.role === 'mage');
      btn.classList.toggle('is-unavailable', !member.available);
      btn.classList.toggle('is-ko', Boolean(member.available && !member.alive));
      btn.classList.toggle('is-injured', Boolean(member.available && member.alive && member.injured));
      const fillEl = this.partyHpFills?.[i];
      if (fillEl) {
        fillEl.style.width = `${(hpRatio * 100).toFixed(1)}%`;
      }
    }
  }

  render(state) {
    const { level, health, maxHealth, xpIntoLevel, xpForNextLevel, upgradePoints, swordStage, magicStage } =
      state.player;
    const combatState = state.combat || {};
    const isMage = combatState.role === 'mage';
    const healthRatio = maxHealth > 0 ? Math.max(0, Math.min(1, health / maxHealth)) : 0;
    const xpRatio = xpForNextLevel > 0 ? Math.max(0, Math.min(1, xpIntoLevel / xpForNextLevel)) : 0;
    const healthPct = Math.round(healthRatio * 100);
    const xpPct = Math.min(100, xpRatio * 100);

    if (this.levelEl) {
      this.levelEl.textContent = String(level).padStart(2, '0');
    }

    if (this.roleTagEl) {
      this.roleTagEl.textContent = isMage ? 'FEMALE RANGER' : 'MALE RANGER';
    }

    if (this.stageTagEl) {
      const activeStage = isMage ? magicStage || 1 : swordStage || 1;
      const roman = activeStage === 3 ? 'III' : activeStage === 2 ? 'II' : 'I';
      this.stageTagEl.textContent = roman;
    }

    if (this.healthTextEl) {
      this.healthTextEl.textContent = `${health} / ${maxHealth}`;
    }
    if (this.healthFillEl) {
      this.healthFillEl.style.width = `${healthPct}%`;
      this.healthFillEl.classList.toggle('is-low', healthPct <= 45 && healthPct > 22);
      this.healthFillEl.classList.toggle('is-critical', healthPct <= 22);
    }
    if (this.healthTrackEl) {
      this.healthTrackEl.setAttribute('aria-valuenow', String(healthPct));
    }

    if (this.xpTextEl && this.xpFillEl) {
      this.xpTextEl.textContent = `${xpIntoLevel} / ${xpForNextLevel} XP`;
      this.xpFillEl.style.width = `${xpPct.toFixed(1)}%`;
    }

    if (this.upgradesBtnEl) {
      this.upgradesBtnEl.classList.toggle('has-points', upgradePoints > 0);
      if (this.upgradesLabelEl) {
        this.upgradesLabelEl.textContent = upgradePoints > 0 ? `[U] +${upgradePoints}` : '[U]';
      }
    }

    if (this.controlsHintEl) {
      this.controlsHintEl.textContent = 'WASD · SHIFT · SPACE';
    }

    this._updatePartyIcons(state.party);
    this._syncAbilityGlyphs(isMage);
    this._updateAbilityCooldowns(combatState);

    const hasActiveBoss = Boolean(state.boss?.active && state.boss?.maxHealth > 0);
    if (this.bossCardEl) {
      this.bossCardEl.style.display = hasActiveBoss ? '' : 'none';
      if (hasActiveBoss) {
        const bossPct = Math.max(
          0,
          Math.min(100, (state.boss.health / state.boss.maxHealth) * 100)
        );
        if (this.bossNameEl) this.bossNameEl.textContent = state.boss.name || 'INVASION LEADER';
        if (this.bossSubEl) this.bossSubEl.textContent = state.boss.subtitle || 'ABYSSAL VANGUARD OVERLORD';
        if (this.bossPhaseEl) {
          this.bossPhaseEl.textContent = !state.boss.alive
            ? 'DEFEATED'
            : state.boss.isEnraged || state.boss.phase >= 2
              ? 'PHASE II · ENRAGED'
              : 'PHASE I';
        }
        if (this.bossHealthTextEl) {
          this.bossHealthTextEl.textContent = `${state.boss.health} / ${state.boss.maxHealth}`;
        }
        if (this.bossHealthFillEl) {
          this.bossHealthFillEl.style.width = `${bossPct.toFixed(1)}%`;
        }
        if (this.bossAttackEl) {
          this.bossAttackEl.textContent = state.boss.alive ? (state.boss.attackLabel || '') : '';
        }
        this.bossCardEl.classList.toggle('is-enraged', Boolean(state.boss.isEnraged && state.boss.alive));
        this.bossCardEl.classList.toggle('is-defeated', !state.boss.alive);
      }
    }

    if (this.questLabelEl) this.questLabelEl.textContent = state.quest.label;
    if (this.questTitleEl) this.questTitleEl.textContent = state.quest.title;
    if (this.questObjectiveEl) {
      this.questObjectiveEl.textContent = state.quest.objective;
    }

    const hasActiveEnemy = Boolean(state.enemy?.active && state.enemy?.maxHealth > 0);
    if (this.enemyCardEl) {
      this.enemyCardEl.style.display = hasActiveEnemy ? '' : 'none';
      if (hasActiveEnemy) {
        const enemyPct = Math.max(
          0,
          Math.min(100, (state.enemy.health / state.enemy.maxHealth) * 100)
        );
        if (this.enemyNameEl) {
          this.enemyNameEl.textContent = `${state.enemy.name} · LV ${String(state.enemy.level).padStart(2, '0')}`;
        }
        if (this.enemyStateEl) {
          this.enemyStateEl.textContent = state.enemy.alive ? state.enemy.state : 'DEFEATED';
        }
        if (this.enemyHealthTextEl) {
          this.enemyHealthTextEl.textContent = `${state.enemy.health} / ${state.enemy.maxHealth}`;
        }
        if (this.enemyHealthFillEl) {
          this.enemyHealthFillEl.style.width = `${enemyPct}%`;
        }
        this.enemyCardEl.classList.toggle('is-defeated', !state.enemy.alive);
      }
    }

    const needsRestart = health <= 0;
    if (this.respawnButtonEl) {
      this.respawnButtonEl.classList.toggle('is-visible', needsRestart);
      this.respawnButtonEl.textContent = 'RECOVER [R]';
    }
  }
}
