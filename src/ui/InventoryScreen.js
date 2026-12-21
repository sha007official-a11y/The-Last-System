import {
  INVENTORY_CATEGORY_TABS,
  InventoryCategory,
  RPG_ACCESSORIES_CATALOG,
  RPG_ARMOUR_CATALOG,
  RPG_CONSUMABLES_CATALOG,
  RPG_CURRENCY_DEF,
  RPG_MATERIALS_CATALOG,
  RPG_WEAPONS_CATALOG,
} from '../data/rpgEquipmentCatalog.js';
import {
  isUpgradeChallengeConfigured,
  PYTHON_UPGRADE_CHALLENGES,
} from '../data/pythonChallengesCatalog.js';
import { runChallengeSubmission } from '../python/PythonSandbox.js';
import { resolveAssetUrl } from '../assets/assetUrl.js';

/**
 * RPG Inventory, Equipment Inspector, Manual Evolution Confirmation & Python Challenge UI.
 * Strictly enforces manual upgrade confirmation & zero premature resource deduction.
 */
export class InventoryScreen {
  /**
   * @param {object} options
   * @param {HTMLElement} options.root
   * @param {import('../inventory/InventoryManager.js').InventoryManager} options.inventoryManager
   * @param {(spec: object) => boolean} options.onUseConsumable
   * @param {() => void} options.onClose
   */
  constructor({
    root,
    inventoryManager,
    progressionManager = null,
    getPartyVitals = null,
    onUseConsumable,
    onEquipChange = null,
    onSubmitEvolutionChallenge = null,
    onConfirmEvolution = null,
    onClose,
  }) {
    this.root = root;
    this.inventoryManager = inventoryManager;
    this.progressionManager = progressionManager;
    this._getPartyVitals = getPartyVitals;
    this._onUseConsumable = onUseConsumable;
    this._onEquipChange = onEquipChange;
    this._onSubmitEvolutionChallenge = onSubmitEvolutionChallenge;
    this._onConfirmEvolution = onConfirmEvolution;
    this._onClose = onClose;

    this.isOpen = false;
    this.activeCategory = InventoryCategory.WEAPONS;
    this.selectedItemId = 'hero_sword';
    this.viewMode = 'inspect'; // 'inspect' | 'evolution' | 'challenge'
    this._statusToast = '';
    this._statusIsError = false;
    this._challengeDrafts = new Map();
    this._challengeResults = null;
    this._showHint = false;
    this._isConfirmingUpgrade = false;

    this._renderShell();
    this._bindEvents();
    this._unsubscribe = this.inventoryManager.subscribe((snap) => {
      this._snap = snap;
      if (this.isOpen) this.render();
    });
    this._unsubscribeProg = this.progressionManager?.subscribe?.(() => {
      if (this.isOpen) this.render();
    });
  }

  open(category = null) {
    if (category) {
      this.activeCategory = category;
      this.selectedItemId = this._defaultItemForCategory(category);
    }
    this.viewMode = 'inspect';
    this._statusToast = '';
    this._statusIsError = false;
    this.isOpen = true;
    this.root.classList.add('is-open');
    this.root.setAttribute('aria-hidden', 'false');
    this.render();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.viewMode = 'inspect';
    this.root.classList.remove('is-open');
    this.root.setAttribute('aria-hidden', 'true');
    this._onClose?.();
  }

  _defaultItemForCategory(cat) {
    if (cat === InventoryCategory.WEAPONS) return 'hero_sword';
    if (cat === InventoryCategory.ARMOUR) return 'hero_armour';
    if (cat === InventoryCategory.ACCESSORIES) return Object.keys(RPG_ACCESSORIES_CATALOG)[0];
    if (cat === InventoryCategory.CONSUMABLES) return Object.keys(RPG_CONSUMABLES_CATALOG)[0];
    if (cat === InventoryCategory.MATERIALS) return Object.keys(RPG_MATERIALS_CATALOG)[0];
    return 'coins';
  }

  _renderShell() {
    this.root.innerHTML = `
      <div class="inv-backdrop" data-inv-close="1"></div>
      <div class="inv-panel" role="dialog" aria-modal="true" aria-labelledby="inv-title">
        <header class="inv-header">
          <div>
            <p class="inv-eyebrow">THE LAST SYSTEM // ARMORY &amp; EVOLUTION</p>
            <h1 id="inv-title" class="inv-title">RPG INVENTORY</h1>
          </div>
          <div id="inv-summary-bar" class="inv-summary-bar"></div>
          <button id="inv-close-btn" type="button" class="inv-close-btn">CLOSE [I / ESC]</button>
        </header>

        <nav id="inv-tabs" class="inv-tabs" aria-label="Inventory Categories"></nav>

        <div id="inv-toast" class="inv-toast" role="status" hidden></div>

        <div class="inv-body">
          <div id="inv-list" class="inv-list" role="listbox" aria-label="Category Items"></div>
          <aside id="inv-detail" class="inv-detail"></aside>
        </div>

        <!-- Python Challenge Modal Overlay inside Inventory -->
        <div id="py-challenge-modal" class="py-modal" hidden>
          <div class="py-modal__card" role="dialog" aria-modal="true" aria-labelledby="py-chal-title"></div>
        </div>
      </div>
    `;
  }

  _bindEvents() {
    this.root.addEventListener('click', (ev) => {
      const target = ev.target;
      if (!(target instanceof HTMLElement)) return;

      if (target.closest('[data-inv-close="1"]') || target.closest('#inv-close-btn')) {
        this.close();
        return;
      }

      const tabBtn = target.closest('[data-inv-tab]');
      if (tabBtn) {
        const cat = tabBtn.getAttribute('data-inv-tab');
        if (cat && cat !== this.activeCategory) {
          this.activeCategory = cat;
          this.selectedItemId = this._defaultItemForCategory(cat);
          this.viewMode = 'inspect';
          this._statusToast = '';
          this.render();
        }
        return;
      }

      const itemCard = target.closest('[data-inv-item]');
      if (itemCard) {
        this.selectedItemId = itemCard.getAttribute('data-inv-item');
        this.viewMode = 'inspect';
        this._statusToast = '';
        this.render();
        return;
      }

      const actionBtn = target.closest('[data-inv-action]');
      if (actionBtn) {
        this._handleAction(actionBtn.getAttribute('data-inv-action'));
      }
    });

    this.root.addEventListener('keydown', (ev) => {
      const target = ev.target;
      if (target instanceof HTMLTextAreaElement && target.id === 'py-code-editor' && ev.key === 'Tab') {
        ev.preventDefault();
        const start = target.selectionStart;
        const end = target.selectionEnd;
        target.value = `${target.value.slice(0, start)}    ${target.value.slice(end)}`;
        target.selectionStart = target.selectionEnd = start + 4;
      }
    });
  }

  _handleAction(action) {
    const snap = this.inventoryManager.getSnapshot();

    if (action === 'equip') {
      const ok = this.inventoryManager.equipItem(this.activeCategory, this.selectedItemId);
      if (ok) {
        this._statusToast = 'Equipment equipped cleanly.';
        this._statusIsError = false;
        this._onEquipChange?.({ category: this.activeCategory, itemId: this.selectedItemId, action: 'equip' });
      }
      this.render();
      return;
    }

    if (action === 'unequip') {
      const ok = this.inventoryManager.unequipSlot(this.activeCategory, this.selectedItemId);
      if (ok) {
        this._statusToast = 'Slot unequipped.';
        this._statusIsError = false;
        this._onEquipChange?.({ category: this.activeCategory, itemId: this.selectedItemId, action: 'unequip' });
      }
      this.render();
      return;
    }

    if (action === 'use-consumable') {
      const res = this.inventoryManager.useConsumable(this.selectedItemId, this._onUseConsumable);
      this._statusToast = res.ok ? `Used ${res.spec.name}.` : res.reason;
      this._statusIsError = !res.ok;
      this.render();
      return;
    }

    if (action === 'open-evolution') {
      this.viewMode = 'evolution';
      this._statusToast = '';
      this.render();
      return;
    }

    if (action === 'back-inspect') {
      this.viewMode = 'inspect';
      this.render();
      return;
    }

    if (action === 'open-challenge') {
      const preview = this.inventoryManager.getEvolutionPreview(this.selectedItemId);
      if (!preview || !preview.hasResources || !preview.nextSpec?.challengeId) return;
      const chalId = preview.nextSpec.challengeId;
      const chal = PYTHON_UPGRADE_CHALLENGES[chalId];
      if (chal && isUpgradeChallengeConfigured(chal) && !this._challengeDrafts.has(chalId)) {
        this._challengeDrafts.set(chalId, chal.starterCode);
      }
      this._challengeResults = null;
      this._showHint = false;
      this.viewMode = 'challenge';
      this.render();
      return;
    }

    if (action === 'toggle-hint') {
      this._showHint = !this._showHint;
      this._renderChallengeModal();
      return;
    }

    if (action === 'reset-code') {
      const preview = this.inventoryManager.getEvolutionPreview(this.selectedItemId);
      const chalId = preview?.nextSpec?.challengeId;
      const chal = chalId ? PYTHON_UPGRADE_CHALLENGES[chalId] : null;
      if (chal && isUpgradeChallengeConfigured(chal)) {
        this._challengeDrafts.set(chalId, chal.starterCode);
        this._challengeResults = null;
        this._renderChallengeModal();
      }
      return;
    }

    if (action === 'run-python') {
      const preview = this.inventoryManager.getEvolutionPreview(this.selectedItemId);
      const chalId = preview?.nextSpec?.challengeId;
      const chal = chalId ? PYTHON_UPGRADE_CHALLENGES[chalId] : null;
      if (!chal || !isUpgradeChallengeConfigured(chal)) {
        this._statusToast = 'Upgrade Python challenge is not configured yet.';
        this._statusIsError = true;
        this.render();
        return;
      }
      const editor = this.root.querySelector('#py-code-editor');
      const code = editor ? editor.value : '';
      this._challengeDrafts.set(chalId, code);
      if (typeof this._onSubmitEvolutionChallenge === 'function') {
        Promise.resolve(this._onSubmitEvolutionChallenge({ itemId: this.selectedItemId, challengeId: chalId, code }))
          .then((remoteRes) => {
            if (remoteRes) {
              this._challengeResults = remoteRes;
              this._renderChallengeModal();
              return;
            }
            this._challengeResults = runChallengeSubmission(chal, code);
            if (this._challengeResults.allPassed) {
              this.inventoryManager.markChallengePassed(this.selectedItemId, chalId);
            }
            this._renderChallengeModal();
          })
          .catch((err) => {
            this._statusToast = err?.message || 'Unable to validate challenge on server.';
            this._statusIsError = true;
            this.render();
          });
        return;
      }
      this._challengeResults = runChallengeSubmission(chal, code);
      if (this._challengeResults.allPassed) {
        this.inventoryManager.markChallengePassed(this.selectedItemId, chalId);
      }
      this._renderChallengeModal();
      return;
    }

    if (action === 'close-challenge') {
      this.viewMode = 'evolution';
      this.render();
      return;
    }

    if (action === 'confirm-upgrade') {
      if (this._isConfirmingUpgrade) return;
      this._isConfirmingUpgrade = true;
      const preview = this.inventoryManager.getEvolutionPreview(this.selectedItemId);
      const expectedNextTier = preview?.nextSpec?.tier ?? null;
      if (typeof this._onConfirmEvolution === 'function') {
        Promise.resolve(this._onConfirmEvolution({ itemId: this.selectedItemId, expectedNextTier }))
          .then((res) => {
            if (!res) {
              const localRes = this.inventoryManager.confirmManualEvolution(this.selectedItemId, expectedNextTier);
              if (localRes.ok) {
                this._statusToast = `Evolved to ${localRes.newSpec.rankName}: ${localRes.newSpec.name}!`;
                this._statusIsError = false;
                this.viewMode = 'inspect';
              } else {
                this._statusToast = localRes.reason;
                this._statusIsError = true;
              }
            } else if (res.ok) {
              this._statusToast = `Evolved to Tier ${res.newTier}!`;
              this._statusIsError = false;
              this.viewMode = 'inspect';
            } else {
              this._statusToast = res.reason || 'Upgrade rejected by server.';
              this._statusIsError = true;
            }
            this.render();
          })
          .catch((err) => {
            this._statusToast = err?.message || 'Upgrade transaction failed.';
            this._statusIsError = true;
            this.render();
          })
          .finally(() => {
            this._isConfirmingUpgrade = false;
          });
        return;
      }
      try {
        const res = this.inventoryManager.confirmManualEvolution(this.selectedItemId, expectedNextTier);
        if (res.ok) {
          this._statusToast = `Evolved to ${res.newSpec.rankName}: ${res.newSpec.name}!`;
          this._statusIsError = false;
          this.viewMode = 'inspect';
        } else {
          this._statusToast = res.reason;
          this._statusIsError = true;
        }
        this.render();
      } finally {
        this._isConfirmingUpgrade = false;
      }
      return;
    }

    void snap;
  }

  render() {
    const snap = this.inventoryManager.getSnapshot();
    const mods = snap.combatMods;

    const summaryEl = this.root.querySelector('#inv-summary-bar');
    if (summaryEl) {
      const vitals = this._getPartyVitals?.();
      const progSnap = this.progressionManager?.getSnapshot?.();
      const heroHpStr = vitals?.hero ? `HERO ${vitals.hero.current}/${vitals.hero.max}` : null;
      const mageHpStr = vitals?.mage ? `MAGE ${vitals.mage.current}/${vitals.mage.max}` : null;
      const ptsPill =
        progSnap && typeof progSnap.upgradePoints === 'number'
          ? `<span class="inv-pill inv-pill--pts" id="inv-upgrade-points-pill">${progSnap.upgradePoints} PTS</span>`
          : '';
      summaryEl.innerHTML = `
        <span class="inv-pill inv-pill--atk">ATK +${mods.attackBonus}</span>
        <span class="inv-pill inv-pill--def">DEF +${mods.defenseBonus}</span>
        ${mods.healthBonus > 0 ? `<span class="inv-pill inv-pill--hp">GEAR HP +${mods.healthBonus}</span>` : ''}
        ${heroHpStr ? `<span class="inv-pill inv-pill--hp">${heroHpStr}</span>` : ''}
        ${mageHpStr ? `<span class="inv-pill inv-pill--hp">${mageHpStr}</span>` : ''}
        ${ptsPill}
        <span class="inv-pill inv-pill--coins">
          <img src="${resolveAssetUrl('/assets/rpg-items/Icons/Coin.png')}" alt="" class="inv-pill__icon" />
          ${snap.coins} COINS
        </span>
      `;
    }

    const tabsEl = this.root.querySelector('#inv-tabs');
    if (tabsEl) {
      tabsEl.innerHTML = INVENTORY_CATEGORY_TABS.map(
        (t) => `
        <button
          type="button"
          class="inv-tab ${t.id === this.activeCategory ? 'is-active' : ''}"
          data-inv-tab="${t.id}"
        >${t.label}</button>
      `
      ).join('');
    }

    const toastEl = this.root.querySelector('#inv-toast');
    if (toastEl) {
      toastEl.hidden = !this._statusToast;
      toastEl.textContent = this._statusToast;
      toastEl.classList.toggle('is-error', Boolean(this._statusIsError));
    }

    this._renderItemList(snap);
    this._renderDetailPane(snap);
    this._renderChallengeModal();
  }

  _renderItemList(snap) {
    const listEl = this.root.querySelector('#inv-list');
    if (!listEl) return;

    const cards = [];

    if (this.activeCategory === InventoryCategory.WEAPONS) {
      for (const itemId of Object.keys(RPG_WEAPONS_CATALOG)) {
        const owned = Boolean(snap.ownedWeapons[itemId]);
        const spec = this.inventoryManager.getWeaponSpec(itemId);
        const equipped = snap.equipped.weapon === itemId;
        cards.push(
          this._buildCardHtml({
            id: itemId,
            icon: spec.icon,
            name: spec.name,
            sub: `${spec.rankName} · ATK +${spec.attackBonus}`,
            badge: equipped ? 'EQUIPPED' : owned ? `TIER ${spec.tier}` : 'LOCKED',
            rarityColor: spec.rarityColor,
            isEquipped: equipped,
            isOwned: owned,
          })
        );
      }
    } else if (this.activeCategory === InventoryCategory.ARMOUR) {
      for (const itemId of Object.keys(RPG_ARMOUR_CATALOG)) {
        const owned = Boolean(snap.ownedArmour[itemId]);
        const spec = this.inventoryManager.getArmourSpec(itemId);
        const equipped = snap.equipped.armour === itemId;
        cards.push(
          this._buildCardHtml({
            id: itemId,
            icon: spec.icon,
            name: spec.name,
            sub: `${spec.rankName} · DEF +${spec.defenseBonus}${spec.healthBonus ? ` · HP +${spec.healthBonus}` : ''}`,
            badge: equipped ? 'EQUIPPED' : owned ? `TIER ${spec.tier}` : 'LOCKED',
            rarityColor: spec.rarityColor,
            isEquipped: equipped,
            isOwned: owned,
          })
        );
      }
    } else if (this.activeCategory === InventoryCategory.ACCESSORIES) {
      for (const [id, spec] of Object.entries(RPG_ACCESSORIES_CATALOG)) {
        const owned = Boolean(snap.ownedAccessories[id]);
        const equipped = this.inventoryManager.isItemEquipped(InventoryCategory.ACCESSORIES, id);
        cards.push(
          this._buildCardHtml({
            id,
            icon: spec.icon,
            name: spec.name,
            sub: `${spec.slotLabel || 'Accessory'} · ATK +${spec.attackBonus} · DEF +${spec.defenseBonus}${spec.healthBonus ? ` · HP +${spec.healthBonus}` : ''}`,
            badge: equipped ? 'EQUIPPED' : owned ? 'OWNED' : 'UNOWNED',
            rarityColor: spec.rarityColor,
            isEquipped: equipped,
            isOwned: owned,
          })
        );
      }
    } else if (this.activeCategory === InventoryCategory.CONSUMABLES) {
      for (const [id, spec] of Object.entries(RPG_CONSUMABLES_CATALOG)) {
        const qty = snap.consumables[id] || 0;
        cards.push(
          this._buildCardHtml({
            id,
            icon: spec.icon,
            name: spec.name,
            sub: spec.partyWide ? `Party +${spec.healAmount} HP` : `Heal +${spec.healAmount} HP`,
            badge: `x${qty}`,
            rarityColor: spec.rarityColor,
            isOwned: qty > 0,
          })
        );
      }
    } else if (this.activeCategory === InventoryCategory.MATERIALS) {
      for (const [id, spec] of Object.entries(RPG_MATERIALS_CATALOG)) {
        const qty = snap.materials[id] || 0;
        cards.push(
          this._buildCardHtml({
            id,
            icon: spec.icon,
            name: spec.name,
            sub: spec.rarity,
            badge: `x${qty}`,
            rarityColor: spec.rarityColor,
            isOwned: qty > 0,
          })
        );
      }
    } else if (this.activeCategory === InventoryCategory.CURRENCY) {
      cards.push(
        this._buildCardHtml({
          id: 'coins',
          icon: RPG_CURRENCY_DEF.icon,
          name: RPG_CURRENCY_DEF.name,
          sub: 'For Sword & Armour Evolution',
          badge: `${snap.coins}`,
          rarityColor: '#fbbf24',
          isOwned: true,
        })
      );
    }

    listEl.innerHTML = cards.join('');
  }

  _buildCardHtml({ id, icon, name, sub, badge, rarityColor, isEquipped = false, isOwned = true }) {
    const selected = this.selectedItemId === id ? 'is-selected' : '';
    const dim = !isOwned ? 'is-unowned' : '';
    return `
      <button type="button" class="inv-card ${selected} ${dim}" data-inv-item="${id}">
        <img src="${icon}" alt="" class="inv-card__icon" />
        <div class="inv-card__meta">
          <strong class="inv-card__name" style="color:${rarityColor}">${name}</strong>
          <span class="inv-card__sub">${sub}</span>
        </div>
        <span class="inv-card__badge ${isEquipped ? 'is-equipped' : ''}">${badge}</span>
      </button>
    `;
  }

  _renderDetailPane(snap) {
    const detailEl = this.root.querySelector('#inv-detail');
    if (!detailEl) return;

    const id = this.selectedItemId;

    if (
      this.viewMode === 'evolution' &&
      (this.activeCategory === InventoryCategory.WEAPONS ||
        this.activeCategory === InventoryCategory.ARMOUR)
    ) {
      this._renderEvolutionSubscreen(detailEl, id);
      return;
    }

    if (this.activeCategory === InventoryCategory.WEAPONS || this.activeCategory === InventoryCategory.ARMOUR) {
      const isWeapon = this.activeCategory === InventoryCategory.WEAPONS;
      const owned = isWeapon ? Boolean(snap.ownedWeapons[id]) : Boolean(snap.ownedArmour[id]);
      const spec = isWeapon ? this.inventoryManager.getWeaponSpec(id) : this.inventoryManager.getArmourSpec(id);
      const equipped = isWeapon ? snap.equipped.weapon === id : snap.equipped.armour === id;
      const maxTier = isWeapon ? RPG_WEAPONS_CATALOG[id].maxTier : RPG_ARMOUR_CATALOG[id].maxTier;
      const statLine = isWeapon
        ? `ATTACK BONUS: +${spec.attackBonus}`
        : `DEFENCE BONUS: +${spec.defenseBonus}${spec.healthBonus ? ` · MAX HP +${spec.healthBonus}` : ''}`;

      detailEl.innerHTML = `
        <div class="inv-detail__hero">
          <img src="${spec.icon}" alt="${spec.name}" class="inv-detail__art" />
          <div>
            <span class="inv-detail__rarity" style="color:${spec.rarityColor}">${spec.rankName} · ${spec.rarity.toUpperCase()} (TIER ${spec.tier}/${maxTier})</span>
            <h2 class="inv-detail__name">${spec.name}</h2>
            <p class="inv-detail__stat">${statLine}</p>
          </div>
        </div>
        <p class="inv-detail__desc">${spec.description}</p>
        <div class="inv-detail__actions">
          ${
            owned
              ? equipped
                ? `<button type="button" class="inv-btn inv-btn--ghost" data-inv-action="unequip">UNEQUIP</button>`
                : `<button type="button" class="inv-btn inv-btn--primary" data-inv-action="equip">EQUIP</button>`
              : `<span class="inv-lock-note">Not owned</span>`
          }
          ${
            owned && spec.tier < maxTier
              ? `<button type="button" class="inv-btn inv-btn--evo" data-inv-action="open-evolution">EVOLVE / UPGRADE →</button>`
              : `<span class="inv-max-note">MAX EVOLUTION TIER REACHED</span>`
          }
        </div>
      `;
      return;
    }

    if (this.activeCategory === InventoryCategory.ACCESSORIES) {
      const spec = RPG_ACCESSORIES_CATALOG[id];
      const owned = Boolean(snap.ownedAccessories[id]);
      const equipped = this.inventoryManager.isItemEquipped(InventoryCategory.ACCESSORIES, id);
      detailEl.innerHTML = `
        <div class="inv-detail__hero">
          <img src="${spec.icon}" alt="${spec.name}" class="inv-detail__art" />
          <div>
            <span class="inv-detail__rarity" style="color:${spec.rarityColor}">${spec.rarity.toUpperCase()} · ${String(spec.slotLabel || 'ACCESSORY').toUpperCase()} SLOT</span>
            <h2 class="inv-detail__name">${spec.name}</h2>
            <p class="inv-detail__stat">ATK +${spec.attackBonus} · DEF +${spec.defenseBonus}${spec.healthBonus ? ` · HP +${spec.healthBonus}` : ''}</p>
          </div>
        </div>
        <p class="inv-detail__desc">${spec.description}</p>
        <div class="inv-detail__actions">
          ${
            owned
              ? equipped
                ? `<button type="button" class="inv-btn inv-btn--ghost" data-inv-action="unequip">UNEQUIP</button>`
                : `<button type="button" class="inv-btn inv-btn--primary" data-inv-action="equip">EQUIP</button>`
              : `<span class="inv-lock-note">Discover in Dungeon, Forest, Temple, or Fortress Treasure Chests.</span>`
          }
        </div>
      `;
      return;
    }

    if (this.activeCategory === InventoryCategory.CONSUMABLES) {
      const spec = RPG_CONSUMABLES_CATALOG[id];
      const qty = snap.consumables[id] || 0;
      detailEl.innerHTML = `
        <div class="inv-detail__hero">
          <img src="${spec.icon}" alt="${spec.name}" class="inv-detail__art" />
          <div>
            <span class="inv-detail__rarity" style="color:${spec.rarityColor}">OWNED: x${qty}</span>
            <h2 class="inv-detail__name">${spec.name}</h2>
            <p class="inv-detail__stat">${spec.partyWide ? `Party +${spec.healAmount} HP` : `Active +${spec.healAmount} HP`}</p>
          </div>
        </div>
        <p class="inv-detail__desc">${spec.description}</p>
        <div class="inv-detail__actions">
          <button type="button" class="inv-btn inv-btn--primary" data-inv-action="use-consumable" ${qty <= 0 ? 'disabled' : ''}>USE CONSUMABLE [H]</button>
        </div>
      `;
      return;
    }

    if (this.activeCategory === InventoryCategory.MATERIALS) {
      const spec = RPG_MATERIALS_CATALOG[id];
      const qty = snap.materials[id] || 0;
      detailEl.innerHTML = `
        <div class="inv-detail__hero">
          <img src="${spec.icon}" alt="${spec.name}" class="inv-detail__art" />
          <div>
            <span class="inv-detail__rarity" style="color:${spec.rarityColor}">OWNED: x${qty}</span>
            <h2 class="inv-detail__name">${spec.name}</h2>
          </div>
        </div>
        <p class="inv-detail__desc">${spec.description}</p>
      `;
      return;
    }

    const progSnap = this.progressionManager?.getSnapshot?.();
    const claimedIds = Array.isArray(snap.awardedMissionLootIds) ? snap.awardedMissionLootIds : [];
    const missionRows = ['mission-01', 'mission-02', 'mission-03', 'mission-04', 'mission-05']
      .map((mid, idx) => {
        const claimed = claimedIds.includes(mid);
        return `<span class="inv-reward-tag ${claimed ? 'is-claimed' : ''}">M${idx + 1}: ${claimed ? 'CLAIMED' : 'PENDING'}</span>`;
      })
      .join('');
    detailEl.innerHTML = `
      <div class="inv-detail__hero">
        <img src="${RPG_CURRENCY_DEF.ingotsIcon}" alt="System Coins" class="inv-detail__art" />
        <div>
          <span class="inv-detail__rarity" style="color:#fbbf24">TREASURY</span>
          <h2 class="inv-detail__name">${snap.coins} GOLD COINS</h2>
          ${
            progSnap && typeof progSnap.upgradePoints === 'number'
              ? `<p class="inv-detail__stat">UPGRADE POINTS: ${progSnap.upgradePoints} PTS · LEVEL ${progSnap.level}</p>`
              : ''
          }
        </div>
      </div>
      <p class="inv-detail__desc">${RPG_CURRENCY_DEF.description}</p>
      <div class="inv-reward-status">
        <h3>MISSION COMPLETION REWARDS</h3>
        <div class="inv-reward-tags">${missionRows}</div>
      </div>
    `;
  }

  _renderEvolutionSubscreen(detailEl, itemId) {
    const preview = this.inventoryManager.getEvolutionPreview(itemId);
    if (!preview || !preview.owned || preview.isMaxTier) {
      this.viewMode = 'inspect';
      this.render();
      return;
    }

    const { currentSpec, nextSpec, requirementRows, hasResources, challengeCompleted } = preview;
    const isWeapon = preview.category === InventoryCategory.WEAPONS;
    const curVal = isWeapon ? currentSpec.attackBonus : currentSpec.defenseBonus;
    const nextVal = isWeapon ? nextSpec.attackBonus : nextSpec.defenseBonus;
    const statTag = isWeapon ? 'ATK' : 'DEF';

    const missingNotice = !hasResources
      ? `<div class="inv-missing-banner">INSUFFICIENT RESOURCES — Missing: ${
          [
            preview.missingCoins > 0 ? `${preview.missingCoins} Coins` : null,
            ...preview.missingMaterials.map((m) => `${m.missing}× ${m.name}`),
          ]
            .filter(Boolean)
            .join(', ')
        }</div>`
      : '';

    const confirmSection = challengeCompleted
      ? hasResources
        ? `
          <div class="inv-confirm-box">
            <strong>PYTHON CHALLENGE COMPLETED</strong>
            <p>All test cases passed. Click <em>Confirm Upgrade</em> below to deduct the required Coins &amp; Materials and evolve to ${nextSpec.rankName}.</p>
            <button type="button" class="inv-btn inv-btn--confirm" data-inv-action="confirm-upgrade">CONFIRM UPGRADE</button>
          </div>
        `
        : `<div class="inv-missing-banner">Challenge passed, but resources are insufficient to confirm.</div>`
      : `
        <button
          type="button"
          class="inv-btn inv-btn--evo"
          data-inv-action="open-challenge"
          ${!hasResources ? 'disabled' : ''}
        >${hasResources ? 'START UPGRADE CHALLENGE (PYTHON)' : 'UPGRADE CHALLENGE LOCKED (NEED RESOURCES)'}</button>
      `;

    detailEl.innerHTML = `
      <div class="inv-evo-head">
        <button type="button" class="inv-btn inv-btn--ghost" data-inv-action="back-inspect">← BACK</button>
        <span class="inv-evo-tag">MANUAL EVOLUTION // TIER ${currentSpec.tier} → ${nextSpec.tier}</span>
      </div>

      <div class="inv-evo-compare">
        <div class="inv-evo-box">
          <img src="${currentSpec.icon}" alt="" class="inv-evo-box__icon" />
          <strong>${currentSpec.rankName}</strong>
          <span>${currentSpec.name}</span>
          <em>${statTag} +${curVal}</em>
        </div>
        <span class="inv-evo-arrow">→</span>
        <div class="inv-evo-box inv-evo-box--next">
          <img src="${nextSpec.icon}" alt="" class="inv-evo-box__icon" />
          <strong style="color:${nextSpec.rarityColor}">${nextSpec.rankName}</strong>
          <span>${nextSpec.name}</span>
          <em>${statTag} +${nextVal} (+${nextVal - curVal})</em>
        </div>
      </div>

      <div class="inv-req-list">
        <h3>REQUIRED RESOURCES (NOT DEDUCTED UNTIL CONFIRMATION)</h3>
        ${requirementRows
          .map(
            (r) => `
          <div class="inv-req-row ${r.missing > 0 ? 'is-missing' : 'is-met'}">
            <img src="${r.icon}" alt="" class="inv-req-row__icon" />
            <span>${r.name}</span>
            <strong>${r.owned} / ${r.required}</strong>
          </div>
        `
          )
          .join('')}
      </div>

      ${missingNotice}
      <div class="inv-detail__actions">
        ${confirmSection}
      </div>
    `;
  }

  _renderChallengeModal() {
    const modal = this.root.querySelector('#py-challenge-modal');
    if (!modal) return;
    if (this.viewMode !== 'challenge') {
      modal.hidden = true;
      return;
    }

    const preview = this.inventoryManager.getEvolutionPreview(this.selectedItemId);
    const chalId = preview?.nextSpec?.challengeId;
    const rawChal = chalId ? PYTHON_UPGRADE_CHALLENGES[chalId] : null;
    const isConfigured = isUpgradeChallengeConfigured(rawChal);
    const chal = isConfigured
      ? rawChal
      : {
          title: `${preview?.nextSpec?.name || 'EQUIPMENT'} // CHALLENGE PENDING`,
          challengeType: 'Unavailable · Awaiting Challenge Content',
          description:
            'Official Python challenge test cases have not been configured for this upgrade tier yet. Upgrade confirmation remains locked until configured tests pass.',
          starterCode: '# Upgrade Python challenge pending upload.\n',
          hint: '',
          displayInput: 'Not configured',
          displayExpected: 'Not configured',
          testCases: [],
        };

    modal.hidden = false;
    const card = modal.querySelector('.py-modal__card');
    const draft = this._challengeDrafts.get(chalId) ?? chal.starterCode;
    const res = this._challengeResults;

    const unavailableHtml = !isConfigured
      ? `<div class="py-results"><div class="py-results__banner is-fail">UPGRADE PYTHON CHALLENGE NOT CONFIGURED — UPGRADE REMAINS LOCKED.</div></div>`
      : '';

    const resultsHtml = isConfigured && res
      ? `
        <div class="py-results">
          <div class="py-results__banner ${res.allPassed ? 'is-pass' : 'is-fail'}">
            ${
              res.allPassed
                ? `ALL TESTS PASSED (${res.passedCount}/${res.totalCount}) — READY TO CONFIRM UPGRADE!`
                : `TESTS FAILED (${res.passedCount}/${res.totalCount}) — RETRY WITHOUT RESOURCE LOSS`
            }
          </div>
          ${res.results
            .map(
              (r) => `
            <div class="py-case ${r.passed ? 'is-pass' : 'is-fail'}">
              <div class="py-case__head">
                <strong>${r.label}</strong>
                <span>${r.passed ? 'PASS' : 'FAIL'}</span>
              </div>
              <div class="py-case__io">
                <span>Expected: <code>${this._escapeHtml(r.expectedOutput)}</code></span>
                <span>Actual: <code>${this._escapeHtml(r.actualOutput)}</code></span>
              </div>
              ${r.error ? `<div class="py-case__err">${this._escapeHtml(r.error)}</div>` : ''}
            </div>
          `
            )
            .join('')}
        </div>
      `
      : '';

    card.innerHTML = `
      <header class="py-head">
        <div>
          <span class="py-type-badge">${chal.challengeType}</span>
          <h2 id="py-chal-title" class="py-title">${chal.title}</h2>
        </div>
        <button type="button" class="inv-btn inv-btn--ghost" data-inv-action="close-challenge">CANCEL</button>
      </header>

      <p class="py-desc">${chal.description}</p>
      <div class="py-example">
        <span>Sample Input: <code>${this._escapeHtml(chal.displayInput)}</code></span>
        <span>Expected Output: <code>${this._escapeHtml(chal.displayExpected)}</code></span>
      </div>

      ${this._showHint ? `<div class="py-hint"><strong>HINT:</strong> ${this._escapeHtml(chal.hint)}</div>` : ''}

      <label for="py-code-editor" class="py-editor-label">PYTHON SANDBOX EDITOR (Restricted · No Network/FS/Imports)</label>
      <textarea id="py-code-editor" class="py-editor" spellcheck="false" ${!isConfigured ? 'readonly' : ''}>${this._escapeHtml(draft)}</textarea>

      <div class="py-actions">
        <button type="button" class="inv-btn inv-btn--primary" data-inv-action="run-python" ${!isConfigured ? 'disabled' : ''}>RUN CODE</button>
        <button type="button" class="inv-btn inv-btn--ghost" data-inv-action="toggle-hint" ${!isConfigured ? 'disabled' : ''}>HINT</button>
        <button type="button" class="inv-btn inv-btn--ghost" data-inv-action="reset-code" ${!isConfigured ? 'disabled' : ''}>RETRY / RESET</button>
        ${
          isConfigured && res?.allPassed
            ? `<button type="button" class="inv-btn inv-btn--confirm" data-inv-action="close-challenge">PROCEED TO CONFIRM UPGRADE →</button>`
            : ''
        }
      </div>

      ${unavailableHtml || resultsHtml}
    `;
  }

  _escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}
