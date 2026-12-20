/**
 * Central configurable XP, Leveling, Sword Evolution, and Magic Evolution catalog
 * for THE LAST SYSTEM. All rewards, thresholds, and upgrade scaling live here.
 */

export const XP_REWARDS = Object.freeze({
  enemyByArchetype: Object.freeze({
    puglin: 25,
    imp: 40,
    arcane_guardian: 95,
    forest_stalker: 34,
    forest_fiend: 52,
    briar_warden: 105,
    temple_stalker: 40,
    temple_acolyte: 60,
    temple_warden: 120,
    fortress_goblin_raider: 48,
    fortress_orc_ravager: 72,
    fortress_crimson_hornlord: 105,
    fortress_bloodhorn_tyrant: 155,
    fortress_king: 350,
    strong: 85,
    boss: 220,
  }),
  xpPerEnemyLevelBonus: 6,
  missionCompletion: Object.freeze({
    'mission-01': 150,
    'mission-02': 220,
    'mission-03': 300,
    'mission-04': 400,
    'mission-05': 550,
  }),
});

export const MAX_PARTY_LEVEL = 20;

export const CHARACTER_HP_UPGRADE_CONFIG = Object.freeze({
  baseMaxHp: 100,
  capMaxHp: 400,
  hpIncrementPerUpgrade: 50,
  maxRank: 6,
  pointCost: 1,
});

/**
 * Compute XP required to advance from `level` to `level + 1`.
 * Smoothly curves from approachable early levels (80 XP for Lv 1->2) to deeper tiers.
 * @param {number} level
 * @returns {number}
 */
export function getXpRequiredForNextLevel(level) {
  const lv = Math.max(1, Math.floor(level));
  return Math.round(80 + (lv - 1) * 55 + Math.pow(lv - 1, 2) * 15);
}

/**
 * Compute XP awarded for defeating a single hostile enemy.
 * @param {{ archetype?: string, level?: number, size?: string, isBoss?: boolean }} enemy
 * @returns {number}
 */
export function getEnemyXpReward(enemy = {}) {
  if (enemy.isBoss) {
    return XP_REWARDS.enemyByArchetype.boss + Math.max(0, (enemy.level || 1) - 1) * 20;
  }
  const arch = enemy.archetype && XP_REWARDS.enemyByArchetype[enemy.archetype];
  const base =
    typeof arch === 'number'
      ? arch
      : enemy.size === 'Large'
        ? XP_REWARDS.enemyByArchetype.strong
        : 30;
  const levelBonus = Math.max(0, (enemy.level || 1) - 1) * XP_REWARDS.xpPerEnemyLevelBonus;
  return base + levelBonus;
}

/**
 * 5 visual & power evolution stages for Male Ranger's Runeblade.
 */
export const SWORD_EVOLUTION_STAGES = Object.freeze([
  Object.freeze({
    stage: 1,
    name: 'Dormant Runeblade',
    edgeColor: 0x60a5fa,
    emissiveColor: 0x3b82f6,
    emissiveIntensity: 1.0,
    hiltColor: 0x1e293b,
    scale: 1.0,
    auraOpacity: 0.0,
  }),
  Object.freeze({
    stage: 2,
    name: 'Resonant Runeblade',
    edgeColor: 0x38bdf8,
    emissiveColor: 0x0ea5e9,
    emissiveIntensity: 1.55,
    hiltColor: 0x283548,
    scale: 1.04,
    auraOpacity: 0.14,
  }),
  Object.freeze({
    stage: 3,
    name: 'Violet Edge Runeblade',
    edgeColor: 0xc084fc,
    emissiveColor: 0x9333ea,
    emissiveIntensity: 2.05,
    hiltColor: 0x312e81,
    scale: 1.08,
    auraOpacity: 0.24,
  }),
  Object.freeze({
    stage: 4,
    name: 'Astral Eclipse Runeblade',
    edgeColor: 0xa78bfa,
    emissiveColor: 0x7c3aed,
    emissiveIntensity: 2.55,
    hiltColor: 0x3b0764,
    scale: 1.12,
    auraOpacity: 0.34,
  }),
  Object.freeze({
    stage: 5,
    name: 'Sovereign System Runeblade',
    edgeColor: 0xe9d5ff,
    emissiveColor: 0xa855f7,
    emissiveIntensity: 3.1,
    hiltColor: 0x4c1d95,
    scale: 1.16,
    auraOpacity: 0.45,
  }),
]);

/**
 * Permanent upgrade definitions for P1 — Male Ranger (Rusher / Sword Fighter).
 */
export const RUSHER_UPGRADE_DEFS = Object.freeze([
  Object.freeze({
    id: 'edgeTempering',
    track: 'sword',
    name: 'Edge Tempering',
    description: 'Increases Light & Mid Sword Combo damage by +18% per rank.',
    minLevel: 1,
    maxRank: 4,
    perRankBonusPct: 18,
    statLabel: 'Combo Slash',
  }),
  Object.freeze({
    id: 'breakerForce',
    track: 'sword',
    name: 'Breaker Force',
    description: 'Increases Heavy Strike & Finishing Cleave damage by +20% per rank.',
    minLevel: 2,
    maxRank: 4,
    perRankBonusPct: 20,
    statLabel: 'Heavy / Finisher',
  }),
  Object.freeze({
    id: 'vanguardSurge',
    track: 'sword',
    name: 'Vanguard Surge',
    description: 'Boosts Vanguard Rush damage (+22%/rank) and dash reach.',
    minLevel: 3,
    maxRank: 4,
    perRankBonusPct: 22,
    statLabel: 'Vanguard Rush',
  }),
  Object.freeze({
    id: 'runebladeMastery',
    track: 'sword',
    name: 'Runeblade Evolution',
    description: 'Unlocks higher Runeblade stages & +14% all sword damage per rank.',
    minLevel: 4,
    maxRank: 4,
    perRankBonusPct: 14,
    statLabel: 'Runeblade Aura',
  }),
]);

/**
 * Permanent upgrade definitions for P2 — Female Ranger (Mage / Arcane & Lightning).
 */
export const MAGE_UPGRADE_DEFS = Object.freeze([
  Object.freeze({
    id: 'boltFocus',
    track: 'magic',
    name: 'Arcane Bolt Focus',
    description: 'Increases Arcane Bolt damage by +20% and projectile velocity per rank.',
    minLevel: 1,
    maxRank: 4,
    perRankBonusPct: 20,
    statLabel: 'Arcane Bolt',
  }),
  Object.freeze({
    id: 'spearPierce',
    track: 'magic',
    name: 'Lightning Spear Surge',
    description: 'Increases Lightning Spear damage (+22%/rank) and impact shockwaves.',
    minLevel: 2,
    maxRank: 4,
    perRankBonusPct: 22,
    statLabel: 'Lightning Spear',
  }),
  Object.freeze({
    id: 'thunderTempest',
    track: 'magic',
    name: 'Thunder Burst Tempest',
    description: 'Expands Thunder Burst AoE (+1.1m radius) & +22% storm damage per rank.',
    minLevel: 3,
    maxRank: 4,
    perRankBonusPct: 22,
    perRankRadiusBonus: 1.1,
    statLabel: 'Thunder Burst',
  }),
  Object.freeze({
    id: 'barrierAegis',
    track: 'magic',
    name: 'Arcane Barrier Aegis',
    description: 'Upgrades shield damage reduction (+6%/rank) and duration (+0.8s/rank).',
    minLevel: 4,
    maxRank: 3,
    perRankReductionPct: 6,
    perRankDuration: 0.8,
    statLabel: 'Arcane Barrier',
  }),
]);
