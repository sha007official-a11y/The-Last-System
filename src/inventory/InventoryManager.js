import {
  ARMOUR_EVOLUTION_TIERS,
  getEnemyLootReward,
  getMissionCompletionReward,
  InventoryCategory,
  RPG_ACCESSORIES_CATALOG,
  RPG_ARMOUR_CATALOG,
  RPG_CONSUMABLES_CATALOG,
  RPG_MATERIALS_CATALOG,
  RPG_WEAPONS_CATALOG,
  SWORD_EVOLUTION_TIERS,
} from '../data/rpgEquipmentCatalog.js';
import {
  isUpgradeChallengeConfigured,
  PYTHON_UPGRADE_CHALLENGES,
} from '../data/pythonChallengesCatalog.js';
import { resolveAssetUrl } from '../assets/assetUrl.js';

export const INVENTORY_STORAGE_KEY = 'the_last_system_rpg_inventory_v1';

/**
 * Persistent RPG Inventory & Manual Equipment Evolution state manager.
 * Guarantees:
 *  - Equipment NEVER upgrades automatically on level-up or challenge completion.
 *  - Opening or failing a Python challenge NEVER deducts coins or materials.
 *  - Upgrades require ownership, sufficient resources, a completed Python challenge,
 *    and explicit manual confirmation via `confirmManualEvolution(itemId)`.
 *  - Enemy kills, mission loot, and treasure chests cannot be duplicated across reloads.
 */
export class InventoryManager {
  constructor(storageKey = INVENTORY_STORAGE_KEY) {
    this.storageKey = storageKey;
    this._listeners = new Set();
    this._awardedEnemyKeys = new Set();
    this._inFlightEvolution = false;
    this._inFlightConsumable = false;
    this._inFlightCurrency = false;
    this._initDefaults();
    this.load();
  }

  /**
   * Switch storage namespace cleanly per logged-in team without modifying legacy saves.
   * @param {string} nextKey
   */
  setStorageKey(nextKey) {
    if (!nextKey || typeof nextKey !== 'string') return;
    this.storageKey = nextKey;
    this._awardedEnemyKeys.clear();
    this._inFlightEvolution = false;
    this._inFlightConsumable = false;
    this._inFlightCurrency = false;
    this._initDefaults();
    this.load();
    this._notify();
  }

  _createStateSnapshot() {
    return {
      coins: this.coins,
      ownedWeapons: Object.fromEntries(
        Object.entries(this.ownedWeapons).map(([k, v]) => [k, { ...v }])
      ),
      ownedArmour: Object.fromEntries(
        Object.entries(this.ownedArmour).map(([k, v]) => [k, { ...v }])
      ),
      ownedAccessories: Object.fromEntries(
        Object.entries(this.ownedAccessories).map(([k, v]) => [k, { ...v }])
      ),
      equipped: { ...this.equipped },
      materials: { ...this.materials },
      consumables: { ...this.consumables },
      completedUpgradeChallenges: [...this.completedUpgradeChallenges],
      claimedChestIds: [...this.claimedChestIds],
      awardedMissionLootIds: [...this.awardedMissionLootIds],
    };
  }

  _restoreStateSnapshot(snap) {
    if (!snap) return;
    this.coins = snap.coins;
    this.ownedWeapons = snap.ownedWeapons;
    this.ownedArmour = snap.ownedArmour;
    this.ownedAccessories = snap.ownedAccessories;
    this.equipped = snap.equipped;
    this.materials = snap.materials;
    this.consumables = snap.consumables;
    this.completedUpgradeChallenges = snap.completedUpgradeChallenges;
    this.claimedChestIds = snap.claimedChestIds;
    this.awardedMissionLootIds = snap.awardedMissionLootIds;
  }

  _initDefaults() {
    this.coins = 0;
    this.ownedWeapons = {
      hero_sword: { tier: 1 },
    };
    this.ownedArmour = {
      hero_armour: { tier: 1 },
    };
    this.ownedAccessories = {};
    this.equipped = {
      weapon: 'hero_sword',
      armour: 'hero_armour',
      gloves: null,
      ring: null,
      necklace: null,
      accessory: null,
    };
    this.materials = {
      mat_crystal_arc: 0,
      mat_crystal_crimson: 0,
      mat_crystal_emerald: 0,
      mat_iron_ore: 0,
    };
    this.consumables = {
      pot_crimson: 2,
      pot_sunburst: 0,
      pot_emerald: 0,
      item_heart: 0,
    };
    this.completedUpgradeChallenges = [];
    this.claimedChestIds = [];
    this.awardedMissionLootIds = [];
  }

  subscribe(listener) {
    this._listeners.add(listener);
    listener(this.getSnapshot());
    return () => this._listeners.delete(listener);
  }

  _notify() {
    const snap = this.getSnapshot();
    for (const cb of this._listeners) {
      cb(snap);
    }
  }

  getWeaponSpec(itemId = 'hero_sword', tierOverride = null) {
    const entry = this.ownedWeapons[itemId];
    const catalog = RPG_WEAPONS_CATALOG[itemId];
    if (!catalog) return null;
    const tier = Math.max(1, Math.min(catalog.maxTier, tierOverride ?? entry?.tier ?? 1));
    return catalog.tiers[tier - 1] || SWORD_EVOLUTION_TIERS[0];
  }

  getArmourSpec(itemId = 'hero_armour', tierOverride = null) {
    const entry = this.ownedArmour[itemId];
    const catalog = RPG_ARMOUR_CATALOG[itemId];
    if (!catalog) return null;
    const tier = Math.max(1, Math.min(catalog.maxTier, tierOverride ?? entry?.tier ?? 1));
    return catalog.tiers[tier - 1] || ARMOUR_EVOLUTION_TIERS[0];
  }

  /**
   * Combat bonuses contributed purely by currently equipped Weapon, Armour, and Accessory.
   */
  getCombatModifiers() {
    const weaponSpec =
      this.equipped.weapon && this.ownedWeapons[this.equipped.weapon]
        ? this.getWeaponSpec(this.equipped.weapon)
        : null;
    const armourSpec =
      this.equipped.armour && this.ownedArmour[this.equipped.armour]
        ? this.getArmourSpec(this.equipped.armour)
        : null;
    const glovesSpec =
      this.equipped.gloves && this.ownedAccessories[this.equipped.gloves]
        ? RPG_ACCESSORIES_CATALOG[this.equipped.gloves]
        : null;
    const ringSpec =
      this.equipped.ring && this.ownedAccessories[this.equipped.ring]
        ? RPG_ACCESSORIES_CATALOG[this.equipped.ring]
        : null;
    const necklaceSpec =
      this.equipped.necklace && this.ownedAccessories[this.equipped.necklace]
        ? RPG_ACCESSORIES_CATALOG[this.equipped.necklace]
        : null;
    const crownSpec =
      this.equipped.accessory && this.ownedAccessories[this.equipped.accessory]
        ? RPG_ACCESSORIES_CATALOG[this.equipped.accessory]
        : null;

    const equippedAccSpecs = [glovesSpec, ringSpec, necklaceSpec, crownSpec].filter(Boolean);
    const accAtk = equippedAccSpecs.reduce((s, a) => s + (a.attackBonus || 0), 0);
    const accDef = equippedAccSpecs.reduce((s, a) => s + (a.defenseBonus || 0), 0);
    const accHp = equippedAccSpecs.reduce((s, a) => s + (a.healthBonus || 0), 0);

    const attackBonus = (weaponSpec?.attackBonus || 0) + accAtk;
    const defenseBonus = (armourSpec?.defenseBonus || 0) + accDef;
    const healthBonus = (armourSpec?.healthBonus || 0) + accHp;

    return {
      attackBonus,
      defenseBonus,
      healthBonus,
      equippedWeaponId: this.equipped.weapon,
      swordTier: this.ownedWeapons[this.equipped.weapon || 'hero_sword']?.tier || 1,
      equippedArmourId: this.equipped.armour,
      armourTier: this.ownedArmour[this.equipped.armour || 'hero_armour']?.tier || 1,
      equippedGlovesId: this.equipped.gloves,
      equippedRingId: this.equipped.ring,
      equippedNecklaceId: this.equipped.necklace,
      equippedAccessoryId: this.equipped.accessory,
      weaponSpec,
      armourSpec,
      glovesSpec,
      ringSpec,
      necklaceSpec,
      accSpec: crownSpec,
    };
  }

  /**
   * Inspect manual evolution eligibility for an owned weapon or armour piece without mutating state.
   * @param {string} itemId
   */
  getEvolutionPreview(itemId) {
    const isWeapon = Boolean(RPG_WEAPONS_CATALOG[itemId]);
    const isArmour = Boolean(RPG_ARMOUR_CATALOG[itemId]);
    if (!isWeapon && !isArmour) return null;

    const ownedMap = isWeapon ? this.ownedWeapons : this.ownedArmour;
    const catalog = isWeapon ? RPG_WEAPONS_CATALOG[itemId] : RPG_ARMOUR_CATALOG[itemId];
    const ownedEntry = ownedMap[itemId];
    if (!ownedEntry) {
      return { owned: false, itemId, category: isWeapon ? InventoryCategory.WEAPONS : InventoryCategory.ARMOUR };
    }

    const currentTier = ownedEntry.tier;
    const currentSpec = catalog.tiers[currentTier - 1];
    const nextSpec = currentTier < catalog.maxTier ? catalog.tiers[currentTier] : null;
    if (!nextSpec) {
      return {
        owned: true,
        itemId,
        category: isWeapon ? InventoryCategory.WEAPONS : InventoryCategory.ARMOUR,
        isEquipped: (isWeapon ? this.equipped.weapon : this.equipped.armour) === itemId,
        isMaxTier: true,
        currentSpec,
        nextSpec: null,
        hasResources: false,
        challengeCompleted: false,
        missingCoins: 0,
        missingMaterials: [],
      };
    }

    const reqCoins = nextSpec.upgradeCost?.coins || 0;
    const missingCoins = Math.max(0, reqCoins - this.coins);
    const reqMats = nextSpec.upgradeCost?.materials || {};
    const missingMaterials = [];
    const requirementRows = [
      {
        id: 'coins',
        name: 'Gold Coins',
        icon: resolveAssetUrl('/assets/rpg-items/Icons/Coin.png'),
        required: reqCoins,
        owned: this.coins,
        missing: missingCoins,
      },
    ];

    for (const [matId, needed] of Object.entries(reqMats)) {
      if (!needed || needed <= 0) continue;
      const have = this.materials[matId] || 0;
      const deficit = Math.max(0, needed - have);
      const def = RPG_MATERIALS_CATALOG[matId];
      if (deficit > 0) {
        missingMaterials.push({ id: matId, name: def?.name || matId, missing: deficit });
      }
      requirementRows.push({
        id: matId,
        name: def?.name || matId,
        icon: def?.icon || '',
        required: needed,
        owned: have,
        missing: deficit,
      });
    }

    const hasResources = missingCoins === 0 && missingMaterials.length === 0;
    const chalSpec = nextSpec.challengeId ? PYTHON_UPGRADE_CHALLENGES[nextSpec.challengeId] : null;
    const challengeConfigured = isUpgradeChallengeConfigured(chalSpec);
    const challengeCompleted = Boolean(
      challengeConfigured &&
        nextSpec.challengeId &&
        this.completedUpgradeChallenges.includes(nextSpec.challengeId)
    );

    return {
      owned: true,
      itemId,
      category: isWeapon ? InventoryCategory.WEAPONS : InventoryCategory.ARMOUR,
      isEquipped: (isWeapon ? this.equipped.weapon : this.equipped.armour) === itemId,
      isMaxTier: false,
      currentSpec,
      nextSpec,
      requirementRows,
      hasResources,
      challengeConfigured,
      challengeCompleted,
      missingCoins,
      missingMaterials,
    };
  }

  /**
   * Record that the player passed the Python coding challenge for an upgrade step.
   * Does NOT deduct resources or upgrade equipment — awaits manual Confirm Upgrade.
   */
  markChallengePassed(itemId, challengeId) {
    const preview = this.getEvolutionPreview(itemId);
    if (!preview?.owned || preview.isMaxTier || !preview.nextSpec || !preview.challengeConfigured) {
      return false;
    }
    if (preview.nextSpec.challengeId !== challengeId) return false;

    if (!this.completedUpgradeChallenges.includes(challengeId)) {
      this.completedUpgradeChallenges.push(challengeId);
      this.save();
      this._notify();
    }
    return true;
  }

  /**
   * Final manual confirmation step: verifies ownership, configured challenge completion,
   * and sufficient resources atomically, then deducts coins + materials and upgrades tier once.
   */
  confirmManualEvolution(itemId, expectedNextTier = null) {
    if (this._inFlightEvolution) {
      return { ok: false, reason: 'Upgrade transaction already in progress.' };
    }
    this._inFlightEvolution = true;
    try {
      const preview = this.getEvolutionPreview(itemId);
      if (!preview?.owned || preview.isMaxTier || !preview.nextSpec) {
        return { ok: false, reason: 'Item cannot evolve further or is not owned.' };
      }
      if (expectedNextTier !== null && preview.nextSpec.tier !== expectedNextTier) {
        return { ok: false, reason: 'Upgrade already applied.' };
      }
      if (!preview.challengeConfigured) {
        return { ok: false, reason: 'Upgrade Python challenge is not configured yet.' };
      }
      if (!preview.challengeCompleted) {
        return { ok: false, reason: 'Complete the Python coding challenge first.' };
      }
      if (!preview.hasResources) {
        return { ok: false, reason: 'Insufficient coins or evolution materials.' };
      }

      const reqCoins = Math.max(0, preview.nextSpec.upgradeCost?.coins || 0);
      const reqMats = preview.nextSpec.upgradeCost?.materials || {};
      if (this.coins < reqCoins) {
        return { ok: false, reason: 'Insufficient gold coins.' };
      }
      for (const [matId, needed] of Object.entries(reqMats)) {
        if (needed > 0 && (this.materials[matId] || 0) < needed) {
          return { ok: false, reason: 'Insufficient evolution materials.' };
        }
      }

      const rollback = this._createStateSnapshot();
      this.coins = Math.max(0, this.coins - reqCoins);
      for (const [matId, needed] of Object.entries(reqMats)) {
        if (!needed || needed <= 0) continue;
        this.materials[matId] = Math.max(0, (this.materials[matId] || 0) - Math.round(needed));
      }

      if (preview.category === InventoryCategory.WEAPONS) {
        this.ownedWeapons[itemId].tier = preview.nextSpec.tier;
      } else {
        this.ownedArmour[itemId].tier = preview.nextSpec.tier;
      }

      if (!this.save()) {
        this._restoreStateSnapshot(rollback);
        return { ok: false, reason: 'Failed to save upgrade transaction. Changes rolled back.' };
      }
      this._notify();
      return {
        ok: true,
        itemId,
        newTier: preview.nextSpec.tier,
        newSpec: preview.nextSpec,
        wasEquipped: preview.isEquipped,
        coinsSpent: reqCoins,
        materialsSpent: { ...reqMats },
      };
    } finally {
      this._inFlightEvolution = false;
    }
  }

  _resolveAccessorySlot(itemId) {
    const spec = RPG_ACCESSORIES_CATALOG[itemId];
    if (!spec) return null;
    if (spec.slotType === 'gloves' || spec.slotType === 'ring' || spec.slotType === 'necklace') {
      return spec.slotType;
    }
    return 'accessory';
  }

  isItemEquipped(category, itemId) {
    if (category === InventoryCategory.WEAPONS) return this.equipped.weapon === itemId;
    if (category === InventoryCategory.ARMOUR) return this.equipped.armour === itemId;
    if (category === InventoryCategory.ACCESSORIES) {
      const slot = this._resolveAccessorySlot(itemId);
      return Boolean(slot && this.equipped[slot] === itemId);
    }
    return false;
  }

  equipItem(category, itemId) {
    if (category === InventoryCategory.WEAPONS) {
      if (!this.ownedWeapons[itemId] || RPG_ACCESSORIES_CATALOG[itemId] || RPG_ARMOUR_CATALOG[itemId]) {
        return false;
      }
      if (this.equipped.weapon === itemId) return true;
      this.equipped.weapon = itemId;
    } else if (category === InventoryCategory.ARMOUR) {
      if (!this.ownedArmour[itemId] || RPG_WEAPONS_CATALOG[itemId] || RPG_ACCESSORIES_CATALOG[itemId]) {
        return false;
      }
      if (this.equipped.armour === itemId) return true;
      this.equipped.armour = itemId;
    } else if (category === InventoryCategory.ACCESSORIES) {
      if (!this.ownedAccessories[itemId]) return false;
      const slot = this._resolveAccessorySlot(itemId);
      if (!slot) return false;
      if (this.equipped[slot] === itemId) return true;
      this.equipped[slot] = itemId;
    } else {
      return false;
    }
    this.save();
    this._notify();
    return true;
  }

  unequipSlot(category, itemId = null) {
    if (category === InventoryCategory.WEAPONS) {
      if (this.equipped.weapon === null) return false;
      this.equipped.weapon = null;
    } else if (category === InventoryCategory.ARMOUR) {
      if (this.equipped.armour === null) return false;
      this.equipped.armour = null;
    } else if (category === InventoryCategory.ACCESSORIES) {
      const slot = itemId ? this._resolveAccessorySlot(itemId) : 'accessory';
      if (!slot || this.equipped[slot] === null) return false;
      this.equipped[slot] = null;
    } else {
      return false;
    }
    this.save();
    this._notify();
    return true;
  }

  /**
   * Atomically add positive gold coins.
   * @param {number} amount
   */
  addCoins(amount) {
    const val = Number(amount);
    if (!Number.isFinite(val) || val <= 0) {
      return { ok: false, reason: 'Invalid coin amount.' };
    }
    const amt = Math.round(val);
    if (amt <= 0) return { ok: false, reason: 'Invalid coin amount.' };
    const rollback = this._createStateSnapshot();
    this.coins = Math.max(0, this.coins + amt);
    if (!this.save()) {
      this._restoreStateSnapshot(rollback);
      return { ok: false, reason: 'Failed to save coin balance. Rolled back.' };
    }
    this._notify();
    return { ok: true, amount: amt, balance: this.coins };
  }

  /**
   * Atomically spend gold coins with negative-balance, re-entrancy, and rollback guards.
   * @param {number} amount
   */
  spendCoins(amount) {
    if (this._inFlightCurrency) {
      return { ok: false, reason: 'Currency transaction already in progress.' };
    }
    const val = Number(amount);
    if (!Number.isFinite(val) || val <= 0) {
      return { ok: false, reason: 'Invalid coin amount.' };
    }
    const cost = Math.round(val);
    if (cost <= 0) return { ok: false, reason: 'Invalid coin amount.' };
    if (this.coins < cost) {
      return {
        ok: false,
        reason: `Insufficient gold coins (need ${cost}, have ${this.coins}).`,
        missing: cost - this.coins,
      };
    }
    this._inFlightCurrency = true;
    const rollback = this._createStateSnapshot();
    try {
      this.coins = Math.max(0, this.coins - cost);
      if (!this.save()) {
        this._restoreStateSnapshot(rollback);
        return { ok: false, reason: 'Failed to save coin deduction. Rolled back.' };
      }
      this._notify();
      return { ok: true, spent: cost, balance: this.coins };
    } finally {
      this._inFlightCurrency = false;
    }
  }

  /**
   * Atomically deduct materials (all-or-nothing check + rollback on save failure).
   * @param {Record<string, number>} materialsMap
   */
  consumeMaterials(materialsMap = {}) {
    if (!materialsMap || typeof materialsMap !== 'object') {
      return { ok: false, reason: 'Invalid material requirements.' };
    }
    const entries = [];
    for (const [matId, rawQty] of Object.entries(materialsMap)) {
      if (!RPG_MATERIALS_CATALOG[matId]) {
        return { ok: false, reason: `Unknown material: ${matId}.` };
      }
      const qty = Math.round(Number(rawQty));
      if (!Number.isFinite(qty) || qty < 0) {
        return { ok: false, reason: `Invalid quantity for ${matId}.` };
      }
      if (qty === 0) continue;
      const have = Math.max(0, this.materials[matId] || 0);
      if (have < qty) {
        return {
          ok: false,
          reason: `Insufficient ${RPG_MATERIALS_CATALOG[matId].name} (need ${qty}, have ${have}).`,
        };
      }
      entries.push([matId, qty]);
    }
    if (entries.length === 0) return { ok: true, consumed: {} };

    const rollback = this._createStateSnapshot();
    const consumed = {};
    for (const [matId, qty] of entries) {
      this.materials[matId] = Math.max(0, (this.materials[matId] || 0) - qty);
      consumed[matId] = qty;
    }
    if (!this.save()) {
      this._restoreStateSnapshot(rollback);
      return { ok: false, reason: 'Failed to save material deduction. Rolled back.' };
    }
    this._notify();
    return { ok: true, consumed };
  }

  useConsumable(consumableId, applyEffectFn) {
    if (this._inFlightConsumable) {
      return { ok: false, reason: 'Consumable action already in progress.' };
    }
    const spec = RPG_CONSUMABLES_CATALOG[consumableId];
    const count = Math.max(0, Math.round(this.consumables[consumableId] || 0));
    if (!spec || count <= 0) return { ok: false, reason: 'No item remaining.' };

    this._inFlightConsumable = true;
    const rollback = this._createStateSnapshot();
    try {
      let didApply = false;
      try {
        didApply = Boolean(applyEffectFn?.(spec));
      } catch (err) {
        this._restoreStateSnapshot(rollback);
        return { ok: false, reason: err?.message || 'Consumable effect failed. Item not consumed.' };
      }
      if (!didApply) {
        return { ok: false, reason: 'Party health is already full.' };
      }

      this.consumables[consumableId] = Math.max(0, count - 1);
      if (!this.save()) {
        this._restoreStateSnapshot(rollback);
        return { ok: false, reason: 'Failed to save consumable usage. Rolled back.' };
      }
      this._notify();
      return { ok: true, spec, remaining: this.consumables[consumableId] };
    } finally {
      this._inFlightConsumable = false;
    }
  }

  hasClaimedChest(chestId) {
    return this.claimedChestIds.includes(chestId);
  }

  claimChest(chestId, reward = {}) {
    if (!chestId || this.claimedChestIds.includes(chestId)) {
      return null;
    }
    this.claimedChestIds.push(chestId);
    const summary = this._grantRewardBundle(reward);
    this.save();
    this._notify();
    return summary;
  }

  awardEnemyLoot(enemy) {
    if (!enemy || enemy._lootAwarded) return null;
    if (enemy.id && this._awardedEnemyKeys.has(enemy.id)) return null;

    enemy._lootAwarded = true;
    if (enemy.id) this._awardedEnemyKeys.add(enemy.id);

    const drop = getEnemyLootReward(enemy);
    const summary = this._grantRewardBundle(drop);
    this.save();
    this._notify();
    return summary;
  }

  hasAwardedMissionLoot(missionId) {
    return Boolean(missionId && this.awardedMissionLootIds.includes(missionId));
  }

  awardMissionLoot(missionId) {
    if (!missionId || this.awardedMissionLootIds.includes(missionId)) return null;
    const drop = getMissionCompletionReward(missionId);
    if (!drop) return null;

    const rollback = this._createStateSnapshot();
    this.awardedMissionLootIds.push(missionId);
    const summary = this._grantRewardBundle(drop);
    if (!this.save()) {
      this._restoreStateSnapshot(rollback);
      return null;
    }
    this._notify();
    return {
      missionId,
      label: drop.label,
      ...summary,
      upgradePoints: Math.max(0, Math.round(drop.upgradePoints || 0)),
    };
  }

  _grantRewardBundle({ coins = 0, materials = {}, consumables = {}, accessories = [] } = {}) {
    const granted = {
      coins: 0,
      materials: {},
      consumables: {},
      accessories: [],
      alreadyOwnedAccessories: [],
    };
    const safeCoins = Number(coins);
    if (Number.isFinite(safeCoins) && safeCoins > 0) {
      const amt = Math.round(safeCoins);
      this.coins = Math.max(0, this.coins + amt);
      granted.coins = amt;
    }
    if (materials && typeof materials === 'object') {
      for (const [mId, rawQty] of Object.entries(materials)) {
        const qty = Math.round(Number(rawQty));
        if (Number.isFinite(qty) && qty > 0 && RPG_MATERIALS_CATALOG[mId]) {
          this.materials[mId] = Math.max(0, (this.materials[mId] || 0) + qty);
          granted.materials[mId] = qty;
        }
      }
    }
    if (consumables && typeof consumables === 'object') {
      for (const [cId, rawQty] of Object.entries(consumables)) {
        const qty = Math.round(Number(rawQty));
        if (Number.isFinite(qty) && qty > 0 && RPG_CONSUMABLES_CATALOG[cId]) {
          this.consumables[cId] = Math.max(0, (this.consumables[cId] || 0) + qty);
          granted.consumables[cId] = qty;
        }
      }
    }
    if (Array.isArray(accessories)) {
      for (const accId of accessories) {
        if (!RPG_ACCESSORIES_CATALOG[accId]) continue;
        if (!this.ownedAccessories[accId]) {
          this.ownedAccessories[accId] = { owned: true };
          granted.accessories.push(accId);
        } else if (!granted.alreadyOwnedAccessories.includes(accId)) {
          granted.alreadyOwnedAccessories.push(accId);
        }
      }
    }
    return granted;
  }

  clearSessionEnemyCache() {
    this._awardedEnemyKeys.clear();
  }

  reset() {
    this._awardedEnemyKeys.clear();
    this._initDefaults();
    this.save();
    this._notify();
  }

  exportState() {
    return {
      coins: this.coins,
      ownedWeapons: Object.fromEntries(
        Object.entries(this.ownedWeapons).map(([k, v]) => [k, { tier: v.tier }])
      ),
      ownedArmour: Object.fromEntries(
        Object.entries(this.ownedArmour).map(([k, v]) => [k, { tier: v.tier }])
      ),
      ownedAccessories: Object.fromEntries(
        Object.keys(this.ownedAccessories).map((k) => [k, { owned: true }])
      ),
      equipped: { ...this.equipped },
      materials: { ...this.materials },
      consumables: { ...this.consumables },
      completedUpgradeChallenges: [...new Set(this.completedUpgradeChallenges)],
      claimedChestIds: [...new Set(this.claimedChestIds)],
      awardedMissionLootIds: [...new Set(this.awardedMissionLootIds)],
    };
  }

  importState(rawState, { persist = true } = {}) {
    if (!rawState || typeof rawState !== 'object') return false;
    this._initDefaults();
    this._applyParsedState(rawState);
    if (persist) this.save();
    this._notify();
    return true;
  }

  save() {
    try {
      if (!window.localStorage) return false;
      window.localStorage.setItem(this.storageKey, JSON.stringify(this.exportState()));
      return true;
    } catch {
      return false;
    }
  }

  load() {
    try {
      const raw = window.localStorage?.getItem(this.storageKey);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return;
      this._applyParsedState(p);
    } catch {
      this._initDefaults();
    }
  }

  _applyParsedState(p) {
    this.coins = Math.max(0, Math.round(Number(p.coins) || 0));

    if (p.ownedWeapons && typeof p.ownedWeapons === 'object') {
      for (const [id, v] of Object.entries(p.ownedWeapons)) {
        const cat = RPG_WEAPONS_CATALOG[id];
        if (cat) {
          this.ownedWeapons[id] = {
            tier: Math.max(1, Math.min(cat.maxTier, Number(v?.tier) || 1)),
          };
        }
      }
    }
    if (p.ownedArmour && typeof p.ownedArmour === 'object') {
      for (const [id, v] of Object.entries(p.ownedArmour)) {
        const cat = RPG_ARMOUR_CATALOG[id];
        if (cat) {
          this.ownedArmour[id] = {
            tier: Math.max(1, Math.min(cat.maxTier, Number(v?.tier) || 1)),
          };
        }
      }
    }
    if (p.ownedAccessories && typeof p.ownedAccessories === 'object') {
      for (const id of Object.keys(p.ownedAccessories)) {
        if (RPG_ACCESSORIES_CATALOG[id]) {
          this.ownedAccessories[id] = { owned: true };
        }
      }
    }
    if (p.equipped && typeof p.equipped === 'object') {
      this.equipped.weapon =
        p.equipped.weapon === null
          ? null
          : this.ownedWeapons[p.equipped.weapon]
            ? p.equipped.weapon
            : 'hero_sword';
      this.equipped.armour =
        p.equipped.armour === null
          ? null
          : this.ownedArmour[p.equipped.armour]
            ? p.equipped.armour
            : 'hero_armour';
      this.equipped.gloves =
        p.equipped.gloves &&
        this.ownedAccessories[p.equipped.gloves] &&
        this._resolveAccessorySlot(p.equipped.gloves) === 'gloves'
          ? p.equipped.gloves
          : null;
      this.equipped.ring =
        p.equipped.ring &&
        this.ownedAccessories[p.equipped.ring] &&
        this._resolveAccessorySlot(p.equipped.ring) === 'ring'
          ? p.equipped.ring
          : null;
      this.equipped.necklace =
        p.equipped.necklace &&
        this.ownedAccessories[p.equipped.necklace] &&
        this._resolveAccessorySlot(p.equipped.necklace) === 'necklace'
          ? p.equipped.necklace
          : null;
      const rawAcc = p.equipped.accessory;
      if (rawAcc && this.ownedAccessories[rawAcc]) {
        const migratedSlot = this._resolveAccessorySlot(rawAcc);
        if (migratedSlot === 'accessory') {
          this.equipped.accessory = rawAcc;
        } else if (migratedSlot && !this.equipped[migratedSlot]) {
          this.equipped[migratedSlot] = rawAcc;
          this.equipped.accessory = null;
        } else {
          this.equipped.accessory = null;
        }
      } else {
        this.equipped.accessory = null;
      }
    }
    if (p.materials && typeof p.materials === 'object') {
      for (const id of Object.keys(this.materials)) {
        this.materials[id] = Math.max(0, Math.round(Number(p.materials[id]) || 0));
      }
    }
    if (p.consumables && typeof p.consumables === 'object') {
      for (const id of Object.keys(this.consumables)) {
        this.consumables[id] = Math.max(0, Math.round(Number(p.consumables[id]) || 0));
      }
    }
    if (Array.isArray(p.completedUpgradeChallenges)) {
      this.completedUpgradeChallenges = [
        ...new Set(p.completedUpgradeChallenges.filter((x) => typeof x === 'string')),
      ];
    }
    if (Array.isArray(p.claimedChestIds)) {
      this.claimedChestIds = [
        ...new Set(p.claimedChestIds.filter((x) => typeof x === 'string')),
      ];
    }
    if (Array.isArray(p.awardedMissionLootIds)) {
      this.awardedMissionLootIds = [
        ...new Set(p.awardedMissionLootIds.filter((x) => typeof x === 'string')),
      ];
    }
  }

  getSnapshot() {
    const mods = this.getCombatModifiers();
    return {
      coins: this.coins,
      ownedWeapons: { ...this.ownedWeapons },
      ownedArmour: { ...this.ownedArmour },
      ownedAccessories: { ...this.ownedAccessories },
      equipped: { ...this.equipped },
      materials: { ...this.materials },
      consumables: { ...this.consumables },
      completedUpgradeChallenges: [...this.completedUpgradeChallenges],
      claimedChestIds: [...this.claimedChestIds],
      awardedMissionLootIds: [...this.awardedMissionLootIds],
      combatMods: mods,
    };
  }
}
