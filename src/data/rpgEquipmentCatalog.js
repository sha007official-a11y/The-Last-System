/**
 * Curated Ultimate RPG Items Pack catalog for THE LAST SYSTEM:
 *  - Weapons: 5 manual evolution tiers using Sword, Sword_big, Sword_Golden, Sword_big_Golden
 *  - Armour: 5 manual evolution tiers using Armor_Leather, Armor_Metal, Armor_Metal2, Armor_Black, Armor_Golden
 *  - Accessories: Ring1, Necklace1, Crown
 *  - Consumables: Potion1_Filled (Red), Potion2_Filled, Potion3_Filled, Heart
 *  - Evolution Materials: Crystal1, Crystal2, Crystal3, Mineral
 *  - Currency & Chests: Coin, Chest_Closed, Chest_Open
 */

import { resolveAssetUrl } from '../assets/assetUrl.js';

export const RPG_ITEMS_OBJ_BASE = resolveAssetUrl('/assets/rpg-items/OBJ/');
export const RPG_ITEMS_ICON_BASE = resolveAssetUrl('/assets/rpg-items/Icons/');

export const InventoryCategory = Object.freeze({
  WEAPONS: 'weapons',
  ARMOUR: 'armour',
  ACCESSORIES: 'accessories',
  CONSUMABLES: 'consumables',
  MATERIALS: 'materials',
  CURRENCY: 'currency',
});

export const INVENTORY_CATEGORY_TABS = Object.freeze([
  Object.freeze({ id: InventoryCategory.WEAPONS, label: 'Weapons' }),
  Object.freeze({ id: InventoryCategory.ARMOUR, label: 'Armour' }),
  Object.freeze({ id: InventoryCategory.ACCESSORIES, label: 'Accessories' }),
  Object.freeze({ id: InventoryCategory.CONSUMABLES, label: 'Consumables' }),
  Object.freeze({ id: InventoryCategory.MATERIALS, label: 'Evolution Materials' }),
  Object.freeze({ id: InventoryCategory.CURRENCY, label: 'Currency' }),
]);

export const SWORD_EVOLUTION_TIERS = Object.freeze([
  Object.freeze({
    tier: 1,
    rankName: 'Basic Sword',
    name: 'Ranger Iron Blade',
    rarity: 'Common',
    rarityColor: '#94a3b8',
    objName: 'Sword',
    icon: `${RPG_ITEMS_ICON_BASE}Sword.png`,
    attackBonus: 8,
    critNote: '+8 Attack Damage',
    scale: 0.49,
    emissiveHex: 0x000000,
    emissiveIntensity: 0,
    tintHex: null,
    description: 'Forged iron broadsword issued to Vanguard Rangers.',
    upgradeCost: null,
  }),
  Object.freeze({
    tier: 2,
    rankName: 'Advanced Sword',
    name: 'Heavy Steel Greatsword',
    rarity: 'Uncommon',
    rarityColor: '#38bdf8',
    objName: 'Sword_big',
    icon: `${RPG_ITEMS_ICON_BASE}Sword_Big.png`,
    attackBonus: 18,
    critNote: '+18 Attack Damage',
    scale: 0.48,
    emissiveHex: 0x0ea5e9,
    emissiveIntensity: 0.25,
    tintHex: null,
    description: 'Tempered heavy steel blade with extended striking balance.',
    upgradeCost: Object.freeze({
      coins: 50,
      materials: Object.freeze({ mat_crystal_arc: 2, mat_iron_ore: 1 }),
    }),
    challengeId: 'sword_t2',
  }),
  Object.freeze({
    tier: 3,
    rankName: 'Rare Sword',
    name: 'Auric Runesword',
    rarity: 'Rare',
    rarityColor: '#a78bfa',
    objName: 'Sword_Golden',
    icon: `${RPG_ITEMS_ICON_BASE}Sword_Golden.png`,
    attackBonus: 31,
    critNote: '+31 Attack Damage',
    scale: 0.51,
    emissiveHex: 0xf59e0b,
    emissiveIntensity: 0.35,
    tintHex: null,
    description: 'Gilded royal-alloy sword inlaid with resonance channels.',
    upgradeCost: Object.freeze({
      coins: 125,
      materials: Object.freeze({ mat_crystal_arc: 3, mat_crystal_crimson: 2, mat_iron_ore: 2 }),
    }),
    challengeId: 'sword_t3',
  }),
  Object.freeze({
    tier: 4,
    rankName: 'Epic Sword',
    name: 'Eclipse Obsidian Claymore',
    rarity: 'Epic',
    rarityColor: '#c084fc',
    objName: 'Sword_big',
    icon: `${RPG_ITEMS_ICON_BASE}Sword_Big.png`,
    attackBonus: 48,
    critNote: '+48 Attack Damage',
    scale: 0.51,
    emissiveHex: 0x9333ea,
    emissiveIntensity: 0.95,
    tintHex: 0x3b2d5e,
    description: 'Heavy claymore infused with dark amethyst System energy.',
    upgradeCost: Object.freeze({
      coins: 240,
      materials: Object.freeze({ mat_crystal_crimson: 4, mat_crystal_emerald: 3, mat_iron_ore: 4 }),
    }),
    challengeId: 'sword_t4',
  }),
  Object.freeze({
    tier: 5,
    rankName: 'Legendary Sword',
    name: 'Sovereign Aurelia Greatsword',
    rarity: 'Legendary',
    rarityColor: '#fbbf24',
    objName: 'Sword_big_Golden',
    icon: `${RPG_ITEMS_ICON_BASE}Sword_Big_Golden.png`,
    attackBonus: 72,
    critNote: '+72 Attack Damage',
    scale: 0.53,
    emissiveHex: 0xa855f7,
    emissiveIntensity: 0.72,
    tintHex: null,
    description: 'Pinnacle royal golden greatsword radiating sovereign power.',
    upgradeCost: Object.freeze({
      coins: 420,
      materials: Object.freeze({ mat_crystal_crimson: 5, mat_crystal_emerald: 5, mat_iron_ore: 5 }),
    }),
    challengeId: 'sword_t5',
  }),
]);

export const ARMOUR_EVOLUTION_TIERS = Object.freeze([
  Object.freeze({
    tier: 1,
    rankName: 'Basic Armour',
    name: 'Leather Scout Brigandine',
    rarity: 'Common',
    rarityColor: '#94a3b8',
    objName: 'Armor_Leather',
    icon: `${RPG_ITEMS_ICON_BASE}Armor_Leather.png`,
    defenseBonus: 6,
    healthBonus: 0,
    scale: 0.5,
    emissiveHex: 0x000000,
    emissiveIntensity: 0,
    description: 'Supple reinforced leather chestguard for agile scouts.',
    upgradeCost: null,
  }),
  Object.freeze({
    tier: 2,
    rankName: 'Advanced Armour',
    name: 'Tempered Iron Cuirass',
    rarity: 'Uncommon',
    rarityColor: '#38bdf8',
    objName: 'Armor_Metal',
    icon: `${RPG_ITEMS_ICON_BASE}Armor_Metal.png`,
    defenseBonus: 14,
    healthBonus: 10,
    scale: 0.43,
    emissiveHex: 0x000000,
    emissiveIntensity: 0,
    description: 'Dark-forged steel breastplate and pauldrons.',
    upgradeCost: Object.freeze({
      coins: 60,
      materials: Object.freeze({ mat_crystal_arc: 2, mat_iron_ore: 2 }),
    }),
    challengeId: 'armour_t2',
  }),
  Object.freeze({
    tier: 3,
    rankName: 'Rare Armour',
    name: 'Vanguard Silversteel Plate',
    rarity: 'Rare',
    rarityColor: '#a78bfa',
    objName: 'Armor_Metal2',
    icon: `${RPG_ITEMS_ICON_BASE}Armor_Metal2.png`,
    defenseBonus: 24,
    healthBonus: 20,
    scale: 0.42,
    emissiveHex: 0x38bdf8,
    emissiveIntensity: 0.16,
    description: 'Fluted knightly steel plate engineered to deflect heavy blows.',
    upgradeCost: Object.freeze({
      coins: 140,
      materials: Object.freeze({ mat_crystal_arc: 3, mat_crystal_crimson: 2, mat_iron_ore: 2 }),
    }),
    challengeId: 'armour_t3',
  }),
  Object.freeze({
    tier: 4,
    rankName: 'Epic Armour',
    name: 'Obsidian Crimson Warplate',
    rarity: 'Epic',
    rarityColor: '#c084fc',
    objName: 'Armor_Black',
    icon: `${RPG_ITEMS_ICON_BASE}Armor_Black.png`,
    defenseBonus: 36,
    healthBonus: 32,
    scale: 0.43,
    emissiveHex: 0x9333ea,
    emissiveIntensity: 0.35,
    description: 'Midnight-obsidian royal plate inlaid with crimson trim.',
    upgradeCost: Object.freeze({
      coins: 260,
      materials: Object.freeze({ mat_crystal_crimson: 4, mat_crystal_emerald: 3, mat_iron_ore: 4 }),
    }),
    challengeId: 'armour_t4',
  }),
  Object.freeze({
    tier: 5,
    rankName: 'Legendary Armour',
    name: 'Sovereign Golden Aegis',
    rarity: 'Legendary',
    rarityColor: '#fbbf24',
    objName: 'Armor_Golden',
    icon: `${RPG_ITEMS_ICON_BASE}Armor_Golden.png`,
    defenseBonus: 52,
    healthBonus: 45,
    scale: 0.43,
    emissiveHex: 0xf59e0b,
    emissiveIntensity: 0.32,
    description: 'Radiant golden warplate capable of enduring the Ashen King.',
    upgradeCost: Object.freeze({
      coins: 450,
      materials: Object.freeze({ mat_crystal_crimson: 5, mat_crystal_emerald: 5, mat_iron_ore: 6 }),
    }),
    challengeId: 'armour_t5',
  }),
]);

export const RPG_WEAPONS_CATALOG = Object.freeze({
  hero_sword: Object.freeze({
    id: 'hero_sword',
    category: InventoryCategory.WEAPONS,
    defaultTier: 1,
    maxTier: 5,
    tiers: SWORD_EVOLUTION_TIERS,
  }),
});

export const RPG_ARMOUR_CATALOG = Object.freeze({
  hero_armour: Object.freeze({
    id: 'hero_armour',
    category: InventoryCategory.ARMOUR,
    defaultTier: 1,
    maxTier: 5,
    tiers: ARMOUR_EVOLUTION_TIERS,
  }),
});

export const RPG_ACCESSORIES_CATALOG = Object.freeze({
  gloves_vanguard: Object.freeze({
    id: 'gloves_vanguard',
    category: InventoryCategory.ACCESSORIES,
    slotType: 'gloves',
    slotLabel: 'Gloves',
    name: 'Vanguard Combat Gauntlets',
    rarity: 'Uncommon',
    rarityColor: '#38bdf8',
    objName: 'Glove',
    icon: `${RPG_ITEMS_ICON_BASE}Glove.png`,
    attackBonus: 4,
    defenseBonus: 4,
    healthBonus: 15,
    description: 'Reinforced gauntlets sharpening sword grip, spell precision, and durability.',
  }),
  ring_vanguard: Object.freeze({
    id: 'ring_vanguard',
    category: InventoryCategory.ACCESSORIES,
    slotType: 'ring',
    slotLabel: 'Ring',
    name: 'Vanguard Signet Ring',
    rarity: 'Uncommon',
    rarityColor: '#38bdf8',
    objName: 'Ring1',
    icon: `${RPG_ITEMS_ICON_BASE}Ring1.png`,
    attackBonus: 5,
    defenseBonus: 4,
    healthBonus: 15,
    description: 'Golden signet enhancing focus, vitality, and physical poise.',
  }),
  ring_eclipse: Object.freeze({
    id: 'ring_eclipse',
    category: InventoryCategory.ACCESSORIES,
    slotType: 'ring',
    slotLabel: 'Ring',
    name: 'Eclipse Ruby Band',
    rarity: 'Rare',
    rarityColor: '#c084fc',
    objName: 'Ring2',
    icon: `${RPG_ITEMS_ICON_BASE}Ring2.png`,
    attackBonus: 10,
    defenseBonus: 6,
    healthBonus: 25,
    description: 'Crimson-violet band amplifying strike potency and vitality resonance.',
  }),
  amulet_arcane: Object.freeze({
    id: 'amulet_arcane',
    category: InventoryCategory.ACCESSORIES,
    slotType: 'necklace',
    slotLabel: 'Necklace',
    name: 'Lilac Resonance Amulet',
    rarity: 'Rare',
    rarityColor: '#a78bfa',
    objName: 'Necklace1',
    icon: `${RPG_ITEMS_ICON_BASE}Necklace1.png`,
    attackBonus: 8,
    defenseBonus: 8,
    healthBonus: 25,
    description: 'Amethyst pendant amplifying offensive resonance, ward defense, and vitality.',
  }),
  crown_sovereign: Object.freeze({
    id: 'crown_sovereign',
    category: InventoryCategory.ACCESSORIES,
    slotType: 'accessory',
    slotLabel: 'Crown',
    name: 'Sovereign War Crown',
    rarity: 'Legendary',
    rarityColor: '#fbbf24',
    objName: 'Crown',
    icon: `${RPG_ITEMS_ICON_BASE}Crown.png`,
    attackBonus: 14,
    defenseBonus: 14,
    healthBonus: 40,
    description: 'Royal diadem granting unmatched battle authority and resilience.',
  }),
});

export const RPG_CONSUMABLES_CATALOG = Object.freeze({
  pot_crimson: Object.freeze({
    id: 'pot_crimson',
    category: InventoryCategory.CONSUMABLES,
    name: 'Crimson Health Potion',
    rarity: 'Common',
    rarityColor: '#f87171',
    objName: 'Potion1_Filled',
    icon: `${RPG_ITEMS_ICON_BASE}Potion1_Filled_Red.png`,
    healAmount: 45,
    partyWide: false,
    reviveFallen: false,
    description: 'Restores 45 HP to the active party member.',
  }),
  pot_sunburst: Object.freeze({
    id: 'pot_sunburst',
    category: InventoryCategory.CONSUMABLES,
    name: 'Sunburst Elixir',
    rarity: 'Uncommon',
    rarityColor: '#fbbf24',
    objName: 'Potion2_Filled',
    icon: `${RPG_ITEMS_ICON_BASE}Potion2_Filled.png`,
    healAmount: 85,
    partyWide: false,
    reviveFallen: false,
    description: 'Restores 85 HP to the active party member.',
  }),
  pot_emerald: Object.freeze({
    id: 'pot_emerald',
    category: InventoryCategory.CONSUMABLES,
    name: 'Party Vitality Draught',
    rarity: 'Rare',
    rarityColor: '#34d399',
    objName: 'Potion3_Filled',
    icon: `${RPG_ITEMS_ICON_BASE}Potion3_Filled.png`,
    healAmount: 65,
    partyWide: true,
    reviveFallen: false,
    description: 'Restores 65 HP to every living Hero and companion.',
  }),
  item_heart: Object.freeze({
    id: 'item_heart',
    category: InventoryCategory.CONSUMABLES,
    name: 'Sacred Heart Crystal',
    rarity: 'Epic',
    rarityColor: '#f472b6',
    objName: 'Heart',
    icon: `${RPG_ITEMS_ICON_BASE}Heart.png`,
    healAmount: 999,
    partyWide: true,
    reviveFallen: true,
    description: 'Fully heals and revives the entire party.',
  }),
});

export const RPG_MATERIALS_CATALOG = Object.freeze({
  mat_crystal_arc: Object.freeze({
    id: 'mat_crystal_arc',
    category: InventoryCategory.MATERIALS,
    name: 'Arcstone Crystal',
    rarity: 'Uncommon',
    rarityColor: '#a855f7',
    objName: 'Crystal1',
    icon: `${RPG_ITEMS_ICON_BASE}Crystal1.png`,
    description: 'Condensed violet crystal shard used for weapon & armour tempering.',
  }),
  mat_crystal_crimson: Object.freeze({
    id: 'mat_crystal_crimson',
    category: InventoryCategory.MATERIALS,
    name: 'Crimson Ruby Crystal',
    rarity: 'Rare',
    rarityColor: '#f472b6',
    objName: 'Crystal2',
    icon: `${RPG_ITEMS_ICON_BASE}Crystal2.png`,
    description: 'High-energy rose crystal needed for Rare & Epic forging.',
  }),
  mat_crystal_emerald: Object.freeze({
    id: 'mat_crystal_emerald',
    category: InventoryCategory.MATERIALS,
    name: 'Mystic Emerald Crystal',
    rarity: 'Epic',
    rarityColor: '#34d399',
    objName: 'Crystal3',
    icon: `${RPG_ITEMS_ICON_BASE}Crystal3.png`,
    description: 'Luminous emerald catalyst required for pinnacle Legendary gear.',
  }),
  mat_iron_ore: Object.freeze({
    id: 'mat_iron_ore',
    category: InventoryCategory.MATERIALS,
    name: 'Dark Iron Mineral',
    rarity: 'Common',
    rarityColor: '#94a3b8',
    objName: 'Mineral',
    icon: `${RPG_ITEMS_ICON_BASE}Mineral.png`,
    description: 'Dense metallic ore mined from monster-forged rifts.',
  }),
});

export const RPG_CURRENCY_DEF = Object.freeze({
  id: 'coins',
  category: InventoryCategory.CURRENCY,
  name: 'System Gold Coins',
  icon: `${RPG_ITEMS_ICON_BASE}Coin.png`,
  ingotsIcon: `${RPG_ITEMS_ICON_BASE}Gold_Ingots.png`,
  description: 'Awarded by defeated monsters, bosses, treasure chests, and verified mission completions.',
});

/**
 * Balanced, configurable mission-completion reward table across Missions 01-05.
 * Uses ONLY existing catalog items (coins, materials, consumables, accessories).
 * Code fragments remain strictly governed by Phase 6 MISSION_CODE_FRAGMENTS (no 5th fragment).
 * Rewards are granted ONLY after the full mission completion flow (boss defeated + Python challenge passed).
 */
export const MISSION_COMPLETION_REWARDS = Object.freeze({
  'mission-01': Object.freeze({
    missionId: 'mission-01',
    label: 'Mission 1 Starter Cache',
    coins: 90,
    upgradePoints: 1,
    materials: Object.freeze({
      mat_crystal_arc: 2,
      mat_iron_ore: 2,
    }),
    consumables: Object.freeze({
      pot_crimson: 2,
    }),
    accessories: Object.freeze([]),
  }),
  'mission-02': Object.freeze({
    missionId: 'mission-02',
    label: 'Mission 2 Arcane Cache',
    coins: 145,
    upgradePoints: 1,
    materials: Object.freeze({
      mat_crystal_arc: 3,
      mat_crystal_crimson: 1,
      mat_iron_ore: 3,
    }),
    consumables: Object.freeze({
      pot_crimson: 1,
      pot_sunburst: 1,
    }),
    accessories: Object.freeze([]),
  }),
  'mission-03': Object.freeze({
    missionId: 'mission-03',
    label: 'Mission 3 Grove Relic Cache',
    coins: 220,
    upgradePoints: 1,
    materials: Object.freeze({
      mat_crystal_arc: 3,
      mat_crystal_crimson: 2,
      mat_crystal_emerald: 1,
      mat_iron_ore: 4,
    }),
    consumables: Object.freeze({
      pot_sunburst: 1,
      pot_emerald: 1,
    }),
    accessories: Object.freeze(['ring_vanguard']),
  }),
  'mission-04': Object.freeze({
    missionId: 'mission-04',
    label: 'Mission 4 Sanctum Vault Cache',
    coins: 310,
    upgradePoints: 1,
    materials: Object.freeze({
      mat_crystal_crimson: 3,
      mat_crystal_emerald: 3,
      mat_iron_ore: 5,
    }),
    consumables: Object.freeze({
      pot_emerald: 1,
      item_heart: 1,
    }),
    accessories: Object.freeze(['amulet_arcane']),
  }),
  'mission-05': Object.freeze({
    missionId: 'mission-05',
    label: 'Mission 5 Sovereign Victory Cache',
    coins: 450,
    upgradePoints: 2,
    materials: Object.freeze({
      mat_crystal_crimson: 5,
      mat_crystal_emerald: 5,
      mat_iron_ore: 6,
    }),
    consumables: Object.freeze({
      pot_sunburst: 2,
      item_heart: 2,
    }),
    accessories: Object.freeze(['crown_sovereign']),
  }),
});

/**
 * Look up the configured completion reward bundle for a mission ID.
 * @param {string} missionId
 * @returns {object | null}
 */
export function getMissionCompletionReward(missionId) {
  return MISSION_COMPLETION_REWARDS[missionId] || null;
}

/**
 * Compute coin + material + consumable loot drops for defeating an enemy.
 * Ensures elites and bosses award substantially richer evolution resources.
 */
export function getEnemyLootReward(enemy = {}) {
  const arch = enemy.archetype || '';
  const lv = Math.max(1, enemy.level || 1);
  if (enemy.isBoss) {
    return {
      coins: 110 + lv * 14,
      materials: {
        mat_crystal_arc: 2,
        mat_crystal_crimson: 2,
        mat_crystal_emerald: arch === 'fortress_king' || enemy.level >= 7 ? 2 : 1,
        mat_iron_ore: 3,
      },
      consumables: { pot_sunburst: 1, item_heart: 1 },
    };
  }
  if (enemy.isEliteGuardian || enemy.size === 'Large') {
    return {
      coins: 36 + lv * 5,
      materials: {
        mat_crystal_arc: 1,
        mat_crystal_crimson: lv >= 5 ? 1 : 0,
        mat_iron_ore: 2,
      },
      consumables: { pot_crimson: 1 },
    };
  }
  return {
    coins: 14 + lv * 3,
    materials: {
      mat_crystal_arc: 1,
      mat_iron_ore: 1,
    },
    consumables: {},
  };
}

/**
 * Shared canonical definitions of world treasure chests (single source of truth for
 * both Three.js spawning in TreasureChestManager and server-authoritative claims).
 */
export const WORLD_CHEST_DEFINITIONS = Object.freeze({
  city: Object.freeze([
    Object.freeze({
      id: 'city-chest-01',
      x: 16.5,
      z: 10.5,
      rotY: -0.45,
      reward: Object.freeze({
        coins: 55,
        materials: Object.freeze({ mat_crystal_arc: 2, mat_iron_ore: 2 }),
        consumables: Object.freeze({ pot_crimson: 1 }),
        accessories: Object.freeze(['ring_vanguard']),
      }),
    }),
    Object.freeze({
      id: 'city-chest-02',
      x: -3.5,
      z: -15.0,
      rotY: 0.35,
      reward: Object.freeze({
        coins: 65,
        materials: Object.freeze({ mat_crystal_arc: 2, mat_crystal_crimson: 1, mat_iron_ore: 2 }),
        consumables: Object.freeze({ pot_sunburst: 1 }),
        accessories: Object.freeze(['gloves_vanguard']),
      }),
    }),
  ]),
  dungeon: Object.freeze([
    Object.freeze({
      id: 'dungeon-chest-01',
      x: 4.6,
      z: -24.5,
      rotY: -1.2,
      reward: Object.freeze({
        coins: 80,
        materials: Object.freeze({ mat_crystal_arc: 3, mat_crystal_crimson: 2, mat_iron_ore: 2 }),
        consumables: Object.freeze({ pot_emerald: 1 }),
      }),
    }),
    Object.freeze({
      id: 'dungeon-chest-02',
      x: -5.2,
      z: -78.0,
      rotY: 1.2,
      reward: Object.freeze({
        coins: 100,
        materials: Object.freeze({ mat_crystal_crimson: 3, mat_iron_ore: 3 }),
        accessories: Object.freeze(['amulet_arcane']),
      }),
    }),
  ]),
  darkForest: Object.freeze([
    Object.freeze({
      id: 'forest-chest-01',
      x: -11.5,
      z: 22.0,
      rotY: 0.5,
      reward: Object.freeze({
        coins: 95,
        materials: Object.freeze({ mat_crystal_arc: 3, mat_crystal_crimson: 2, mat_iron_ore: 2 }),
        consumables: Object.freeze({ pot_sunburst: 1 }),
        accessories: Object.freeze(['ring_eclipse']),
      }),
    }),
    Object.freeze({
      id: 'forest-chest-02',
      x: 8.5,
      z: -25.0,
      rotY: -0.6,
      reward: Object.freeze({
        coins: 125,
        materials: Object.freeze({ mat_crystal_crimson: 3, mat_crystal_emerald: 2, mat_iron_ore: 3 }),
        consumables: Object.freeze({ item_heart: 1 }),
      }),
    }),
  ]),
  ancientTemple: Object.freeze([
    Object.freeze({
      id: 'temple-chest-01',
      x: -12.8,
      z: -36.0,
      rotY: 1.4,
      reward: Object.freeze({
        coins: 120,
        materials: Object.freeze({ mat_crystal_crimson: 3, mat_crystal_emerald: 3, mat_iron_ore: 3 }),
        consumables: Object.freeze({ pot_emerald: 1 }),
      }),
    }),
    Object.freeze({
      id: 'temple-chest-02',
      x: 11.2,
      z: -80.0,
      rotY: -1.4,
      reward: Object.freeze({
        coins: 150,
        materials: Object.freeze({ mat_crystal_crimson: 4, mat_crystal_emerald: 3, mat_iron_ore: 4 }),
        accessories: Object.freeze(['crown_sovereign']),
      }),
    }),
  ]),
  fortress: Object.freeze([
    Object.freeze({
      id: 'fortress-chest-01',
      x: 11.0,
      z: 52.5,
      rotY: -0.75,
      reward: Object.freeze({
        coins: 160,
        materials: Object.freeze({ mat_crystal_crimson: 4, mat_crystal_emerald: 4, mat_iron_ore: 4 }),
        consumables: Object.freeze({ item_heart: 1 }),
      }),
    }),
    Object.freeze({
      id: 'fortress-chest-02',
      x: -14.2,
      z: -45.5,
      rotY: 1.2,
      reward: Object.freeze({
        coins: 200,
        materials: Object.freeze({ mat_crystal_crimson: 5, mat_crystal_emerald: 5, mat_iron_ore: 5 }),
        consumables: Object.freeze({ pot_sunburst: 1 }),
      }),
    }),
  ]),
});

export const WORLD_CHEST_MAP = Object.freeze(
  Object.fromEntries(
    Object.entries(WORLD_CHEST_DEFINITIONS).flatMap(([worldId, chests]) =>
      chests.map((c) => [c.id, Object.freeze({ ...c, worldId })])
    )
  )
);
