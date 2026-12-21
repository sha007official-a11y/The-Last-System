import { resolveAssetUrl } from '../assets/assetUrl.js';

export const EnemySize = Object.freeze({
  Small: 0.75,
  Medium: 1.0,
  Large: 1.6,
  Boss: 2.5,
});

/**
 * Authoritative mission-based HP ranges and tier/archetype allocations across Missions 01-05.
 * Ensures clear progressive scaling without inflating Large/Elite HP past Boss HP.
 */
export const MISSION_HP_BALANCE = Object.freeze({
  'mission-01': Object.freeze({
    normalRange: Object.freeze([55, 90]),
    eliteRange: Object.freeze([140, 200]),
    bossHp: 680,
    damageMultiplier: 0.78,
    baseLevel: 1,
    byArchetype: Object.freeze({
      puglin: Object.freeze({ base: 55, perLevel: 10 }),
      imp: Object.freeze({ base: 76, perLevel: 12 }),
    }),
    eliteDefault: Object.freeze({ base: 165, perLevel: 15 }),
  }),
  'mission-02': Object.freeze({
    normalRange: Object.freeze([95, 140]),
    eliteRange: Object.freeze([210, 290]),
    bossHp: 920,
    damageMultiplier: 1.0,
    baseLevel: 2,
    byArchetype: Object.freeze({
      puglin: Object.freeze({ base: 95, perLevel: 13 }),
      imp: Object.freeze({ base: 120, perLevel: 16 }),
      arcane_guardian: Object.freeze({ base: 245, perLevel: 10 }),
    }),
    eliteDefault: Object.freeze({ base: 245, perLevel: 15 }),
  }),
  'mission-03': Object.freeze({
    normalRange: Object.freeze([140, 200]),
    eliteRange: Object.freeze([300, 400]),
    bossHp: 1200,
    damageMultiplier: 1.06,
    baseLevel: 4,
    byArchetype: Object.freeze({
      forest_stalker: Object.freeze({ base: 142, perLevel: 16 }),
      forest_fiend: Object.freeze({ base: 175, perLevel: 20 }),
      briar_warden: Object.freeze({ base: 345, perLevel: 15 }),
    }),
    eliteDefault: Object.freeze({ base: 345, perLevel: 15 }),
  }),
  'mission-04': Object.freeze({
    normalRange: Object.freeze([195, 265]),
    eliteRange: Object.freeze([410, 530]),
    bossHp: 1520,
    damageMultiplier: 1.08,
    baseLevel: 5,
    byArchetype: Object.freeze({
      temple_stalker: Object.freeze({ base: 195, perLevel: 20 }),
      temple_acolyte: Object.freeze({ base: 235, perLevel: 25 }),
      temple_warden: Object.freeze({ base: 440, perLevel: 35 }),
    }),
    eliteDefault: Object.freeze({ base: 440, perLevel: 35 }),
  }),
  'mission-05': Object.freeze({
    normalRange: Object.freeze([260, 355]),
    eliteRange: Object.freeze([540, 680]),
    bossHp: 1950,
    damageMultiplier: 1.08,
    baseLevel: 7,
    byArchetype: Object.freeze({
      fortress_goblin_raider: Object.freeze({ base: 260, perLevel: 20 }),
      fortress_orc_ravager: Object.freeze({ base: 295, perLevel: 20 }),
      fortress_crimson_hornlord: Object.freeze({ base: 330, perLevel: 15 }),
      fortress_bloodhorn_tyrant: Object.freeze({ base: 570, perLevel: 40 }),
    }),
    eliteDefault: Object.freeze({ base: 570, perLevel: 40 }),
  }),
});

/**
 * Compute an enemy's attack damage scaled cleanly by mission progression.
 *
 * @param {string | null} missionId
 * @param {object} archetypeSpec
 * @returns {number}
 */
export function calculateMissionEnemyAttackDamage(missionId, archetypeSpec) {
  const baseDamage = archetypeSpec?.attackDamage ?? 12;
  const missionCfg = missionId ? MISSION_HP_BALANCE[missionId] : null;
  if (!missionCfg || typeof missionCfg.damageMultiplier !== 'number') {
    return baseDamage;
  }
  return Math.max(1, Math.round(baseDamage * missionCfg.damageMultiplier));
}

/**
 * Compute an enemy's max HP strictly from its mission's balanced HP band and enemy difficulty tier.
 *
 * @param {string | null} missionId
 * @param {object} archetypeSpec
 * @param {number} [level=1]
 * @returns {number}
 */
export function calculateMissionEnemyMaxHp(missionId, archetypeSpec, level = 1) {
  const missionCfg = missionId ? MISSION_HP_BALANCE[missionId] : null;
  if (!missionCfg || !archetypeSpec) {
    return calculateEnemyMaxHp(archetypeSpec?.baseHp ?? 80, level, archetypeSpec?.size ?? 'Medium');
  }

  const isElite = Boolean(archetypeSpec.isEliteGuardian);
  const [minHp, maxHp] = isElite ? missionCfg.eliteRange : missionCfg.normalRange;
  const spec =
    missionCfg.byArchetype[archetypeSpec.archetype] ||
    (isElite
      ? missionCfg.eliteDefault
      : archetypeSpec.size === 'Small'
        ? { base: minHp, perLevel: 12 }
        : archetypeSpec.size === 'Large'
          ? { base: Math.round((minHp + maxHp) * 0.55), perLevel: 15 }
          : { base: Math.round((minHp + maxHp) * 0.48), perLevel: 14 });

  const levelOffset = Math.max(0, Math.round(level) - missionCfg.baseLevel);
  const raw = Math.round(spec.base + levelOffset * spec.perLevel);
  return Math.max(minHp, Math.min(maxHp, raw));
}

/**
 * Legacy fallback formula used only when no mission balancing table applies.
 *
 * @param {number} baseHp
 * @param {number} level
 * @param {keyof typeof EnemySize} size
 * @returns {number}
 */
export function calculateEnemyMaxHp(baseHp, level = 1, size = 'Medium') {
  const sizeMultiplier = EnemySize[size] ?? EnemySize.Medium;
  return Math.max(1, Math.round(baseHp * (1 + 0.25 * (Math.max(1, level) - 1)) * sizeMultiplier));
}

/**
 * Verified Bestiary monster presets compatible with UAL1 55-bone animation retargeting.
 */
export const ENEMY_ARCHETYPES = Object.freeze({
  puglin: Object.freeze({
    archetype: 'puglin',
    name: 'Puglin Fiend',
    modelUrl: resolveAssetUrl('/assets/monsters/bestiary/Puglin.glb'),
    size: 'Small',
    baseHp: 60,
    scale: 1.08,
    colliderRadius: 0.5,
    moveSpeed: 3.65,
    aggroRadius: 28.0,
    leashRadius: 48.0,
    attackRange: 1.95,
    strikeReach: 2.45,
    windupDuration: 0.38,
    recoverDuration: 0.88,
    attackCooldown: 0.45,
    attackDamage: 10,
  }),
  imp: Object.freeze({
    archetype: 'imp',
    name: 'Void Imp',
    modelUrl: resolveAssetUrl('/assets/monsters/bestiary/Imp.glb'),
    size: 'Medium',
    baseHp: 85,
    scale: 1.0,
    colliderRadius: 0.58,
    moveSpeed: 3.9,
    aggroRadius: 30.0,
    leashRadius: 50.0,
    attackRange: 2.2,
    strikeReach: 2.75,
    windupDuration: 0.42,
    recoverDuration: 0.92,
    attackCooldown: 0.52,
    attackDamage: 13,
  }),
  arcane_guardian: Object.freeze({
    archetype: 'arcane_guardian',
    name: 'Arcane Guardian',
    modelUrl: resolveAssetUrl('/assets/monsters/bestiary/Imp.glb'),
    size: 'Large',
    baseHp: 180,
    scale: 1.52,
    colliderRadius: 0.88,
    moveSpeed: 3.45,
    aggroRadius: 32.0,
    leashRadius: 52.0,
    attackRange: 2.75,
    strikeReach: 3.35,
    windupDuration: 0.54,
    recoverDuration: 1.02,
    attackCooldown: 0.65,
    attackDamage: 18,
    isEliteGuardian: true,
  }),
  forest_stalker: Object.freeze({
    archetype: 'forest_stalker',
    name: 'Forest Stalker',
    modelUrl: resolveAssetUrl('/assets/monsters/bestiary/Puglin.glb'),
    materialVariant: 'forestStalker',
    size: 'Small',
    baseHp: 82,
    scale: 1.14,
    colliderRadius: 0.52,
    moveSpeed: 4.05,
    aggroRadius: 28.0,
    leashRadius: 52.0,
    attackRange: 2.0,
    strikeReach: 2.5,
    windupDuration: 0.38,
    recoverDuration: 0.86,
    attackCooldown: 0.45,
    attackDamage: 12,
  }),
  forest_fiend: Object.freeze({
    archetype: 'forest_fiend',
    name: 'Blighted Fiend',
    modelUrl: resolveAssetUrl('/assets/monsters/bestiary/Imp.glb'),
    materialVariant: 'forestFiend',
    size: 'Medium',
    baseHp: 112,
    scale: 1.06,
    colliderRadius: 0.6,
    moveSpeed: 4.1,
    aggroRadius: 30.0,
    leashRadius: 54.0,
    attackRange: 2.25,
    strikeReach: 2.8,
    windupDuration: 0.42,
    recoverDuration: 0.9,
    attackCooldown: 0.52,
    attackDamage: 16,
  }),
  briar_warden: Object.freeze({
    archetype: 'briar_warden',
    name: 'Briar Warden',
    modelUrl: resolveAssetUrl('/assets/monsters/bestiary/Imp.glb'),
    materialVariant: 'briarWarden',
    size: 'Large',
    baseHp: 215,
    scale: 1.56,
    colliderRadius: 0.9,
    moveSpeed: 3.55,
    aggroRadius: 32.0,
    leashRadius: 54.0,
    attackRange: 2.75,
    strikeReach: 3.4,
    windupDuration: 0.54,
    recoverDuration: 1.02,
    attackCooldown: 0.68,
    attackDamage: 21,
    isEliteGuardian: true,
  }),
  temple_stalker: Object.freeze({
    archetype: 'temple_stalker',
    name: 'Ruins Skirmisher',
    modelUrl: resolveAssetUrl('/assets/monsters/bestiary/Puglin.glb'),
    materialVariant: 'templeStalker',
    size: 'Small',
    baseHp: 94,
    scale: 1.16,
    colliderRadius: 0.54,
    moveSpeed: 4.15,
    aggroRadius: 28.0,
    leashRadius: 52.0,
    attackRange: 2.0,
    strikeReach: 2.55,
    windupDuration: 0.37,
    recoverDuration: 0.84,
    attackCooldown: 0.42,
    attackDamage: 14,
  }),
  temple_acolyte: Object.freeze({
    archetype: 'temple_acolyte',
    name: 'Sanctum Sentinel',
    modelUrl: resolveAssetUrl('/assets/monsters/bestiary/Imp.glb'),
    materialVariant: 'templeAcolyte',
    size: 'Medium',
    baseHp: 132,
    scale: 1.08,
    colliderRadius: 0.62,
    moveSpeed: 4.2,
    aggroRadius: 31.0,
    leashRadius: 56.0,
    attackRange: 2.3,
    strikeReach: 2.85,
    windupDuration: 0.41,
    recoverDuration: 0.88,
    attackCooldown: 0.5,
    attackDamage: 18,
  }),
  temple_warden: Object.freeze({
    archetype: 'temple_warden',
    name: 'Cipher Warden',
    modelUrl: resolveAssetUrl('/assets/monsters/bestiary/Imp.glb'),
    materialVariant: 'templeWarden',
    size: 'Large',
    baseHp: 245,
    scale: 1.62,
    colliderRadius: 0.92,
    moveSpeed: 3.65,
    aggroRadius: 34.0,
    leashRadius: 56.0,
    attackRange: 2.85,
    strikeReach: 3.5,
    windupDuration: 0.52,
    recoverDuration: 1.0,
    attackCooldown: 0.65,
    attackDamage: 24,
    isEliteGuardian: true,
  }),
  // --- Mission 05: Royal Fortress Roster (Zero reuse from Missions 1-4) ---
  fortress_goblin_raider: Object.freeze({
    archetype: 'fortress_goblin_raider',
    name: 'Goblin Raider',
    modelUrl: resolveAssetUrl('/assets/monsters/mission5/Goblin_Raider.glb'),
    materialVariant: 'fortressEnemy',
    size: 'Small',
    baseHp: 112,
    scale: 0.78,
    colliderRadius: 0.52,
    moveSpeed: 4.55,
    aggroRadius: 28.0,
    leashRadius: 56.0,
    attackRange: 1.95,
    strikeReach: 2.5,
    windupDuration: 0.36,
    recoverDuration: 0.82,
    attackCooldown: 0.4,
    attackDamage: 16,
  }),
  fortress_orc_ravager: Object.freeze({
    archetype: 'fortress_orc_ravager',
    name: 'Orc Ravager',
    modelUrl: resolveAssetUrl('/assets/monsters/mission5/Orc_Ravager.glb'),
    materialVariant: 'fortressEnemy',
    size: 'Medium',
    baseHp: 168,
    scale: 1.06,
    colliderRadius: 0.66,
    moveSpeed: 3.85,
    aggroRadius: 30.0,
    leashRadius: 58.0,
    attackRange: 2.3,
    strikeReach: 2.9,
    windupDuration: 0.44,
    recoverDuration: 0.9,
    attackCooldown: 0.52,
    attackDamage: 20,
  }),
  fortress_crimson_hornlord: Object.freeze({
    archetype: 'fortress_crimson_hornlord',
    name: 'Crimson Hornlord',
    modelUrl: resolveAssetUrl('/assets/monsters/mission5/Crimson_Hornlord.glb'),
    materialVariant: 'fortressEnemy',
    size: 'Large',
    baseHp: 245,
    scale: 1.24,
    colliderRadius: 0.82,
    moveSpeed: 3.55,
    aggroRadius: 32.0,
    leashRadius: 60.0,
    attackRange: 2.55,
    strikeReach: 3.2,
    windupDuration: 0.5,
    recoverDuration: 0.98,
    attackCooldown: 0.62,
    attackDamage: 25,
  }),
  fortress_bloodhorn_tyrant: Object.freeze({
    archetype: 'fortress_bloodhorn_tyrant',
    name: 'Bloodhorn Tyrant',
    modelUrl: resolveAssetUrl('/assets/monsters/mission5/Bloodhorn_Tyrant.glb'),
    materialVariant: 'fortressElite',
    size: 'Large',
    baseHp: 340,
    scale: 1.42,
    colliderRadius: 0.98,
    moveSpeed: 3.45,
    aggroRadius: 34.0,
    leashRadius: 64.0,
    attackRange: 2.85,
    strikeReach: 3.55,
    windupDuration: 0.54,
    recoverDuration: 1.06,
    attackCooldown: 0.72,
    attackDamage: 30,
    isEliteGuardian: true,
  }),
});

/**
 * City District spawn anchors around West Avenue Magic Gate & Central Crossroads.
 * Verified clear of landmark building AABBs and raised Conduit steps.
 */
export const CITY_WAVE_SPAWN_POINTS = Object.freeze([
  Object.freeze({ x: -13.2, z: -2.8 }),
  Object.freeze({ x: -13.2, z: 2.8 }),
  Object.freeze({ x: -10.5, z: -4.2 }),
  Object.freeze({ x: -10.5, z: 4.2 }),
  Object.freeze({ x: -3.2, z: -15.0 }),
  Object.freeze({ x: 3.2, z: -15.0 }),
  Object.freeze({ x: -3.2, z: 15.0 }),
  Object.freeze({ x: 15.0, z: -3.2 }),
]);

/**
 * Progressive City Defense ordinary waves for Mission 01 (Invasion Leader deferred to future phase).
 */
export const MISSION_01_WAVES = Object.freeze([
  Object.freeze({
    waveNumber: 1,
    title: 'Breach Vanguard',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'puglin', level: 1 }),
      Object.freeze({ archetype: 'puglin', level: 1 }),
      Object.freeze({ archetype: 'puglin', level: 1 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 2,
    title: 'Abyssal Swarm',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'puglin', level: 2 }),
      Object.freeze({ archetype: 'puglin', level: 2 }),
      Object.freeze({ archetype: 'imp', level: 1 }),
      Object.freeze({ archetype: 'imp', level: 1 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 3,
    title: 'Gate Assault Force',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'puglin', level: 2 }),
      Object.freeze({ archetype: 'puglin', level: 2 }),
      Object.freeze({ archetype: 'imp', level: 2 }),
      Object.freeze({ archetype: 'imp', level: 2 }),
    ]),
  }),
]);

/**
 * Progressive multi-stage Dungeon exploration & combat encounters for Mission 02.
 * Spaced across the Upper Crossroads, Sanctum Hall, Ruined Vault Junction, and Shattered Underhalls.
 */
export const MISSION_02_WAVES = Object.freeze([
  Object.freeze({
    waveNumber: 1,
    title: 'Corridor Vanguard',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'puglin', level: 2, x: -1.8, z: -1.5 }),
      Object.freeze({ archetype: 'puglin', level: 2, x: 1.8, z: -3.5 }),
      Object.freeze({ archetype: 'imp', level: 2, x: 0.0, z: -9.0 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 2,
    title: 'Sanctum Guardians',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'puglin', level: 3, x: -3.2, z: -22.5 }),
      Object.freeze({ archetype: 'puglin', level: 3, x: 3.2, z: -22.5 }),
      Object.freeze({ archetype: 'imp', level: 2, x: -6.2, z: -28.0 }),
      Object.freeze({ archetype: 'imp', level: 2, x: 6.2, z: -28.0 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 3,
    title: 'Crypt Ambushers',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'puglin', level: 3, x: 0.0, z: -53.5 }),
      Object.freeze({ archetype: 'imp', level: 3, x: -5.8, z: -55.0 }),
      Object.freeze({ archetype: 'imp', level: 3, x: 5.8, z: -55.0 }),
      Object.freeze({ archetype: 'imp', level: 3, x: 0.0, z: -58.5 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 4,
    title: 'Underhall Wardens',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'arcane_guardian', level: 4, x: 0.0, z: -88.0 }),
      Object.freeze({ archetype: 'imp', level: 3, x: -5.4, z: -82.0 }),
      Object.freeze({ archetype: 'imp', level: 3, x: 5.4, z: -82.0 }),
      Object.freeze({ archetype: 'puglin', level: 3, x: -2.6, z: -78.0 }),
      Object.freeze({ archetype: 'puglin', level: 3, x: 2.6, z: -78.0 }),
    ]),
  }),
]);

/**
 * Progressive Open-World Dark Forest encounters for Mission 03.
 * Activated by exploration zone across Forest Entrance, Abandoned Village,
 * Destroyed Outpost & Ruined Gate, Ancient Ruins, and Deep Forest Pathways.
 */
export const MISSION_03_WAVES = Object.freeze([
  Object.freeze({
    waveNumber: 1,
    title: 'Forest Outskirts',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'forest_stalker', level: 4, x: -3.2, z: 38.0 }),
      Object.freeze({ archetype: 'forest_stalker', level: 4, x: 3.2, z: 37.0 }),
      Object.freeze({ archetype: 'forest_fiend', level: 4, x: 0.0, z: 34.0 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 2,
    title: 'Abandoned Village',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'forest_stalker', level: 4, x: -10.5, z: 23.0 }),
      Object.freeze({ archetype: 'forest_stalker', level: 4, x: 10.5, z: 23.0 }),
      Object.freeze({ archetype: 'forest_fiend', level: 4, x: -12.5, z: 18.0 }),
      Object.freeze({ archetype: 'forest_fiend', level: 4, x: 12.5, z: 18.5 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 3,
    title: 'Ruined Gate Outpost',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'forest_fiend', level: 5, x: -3.6, z: 9.5 }),
      Object.freeze({ archetype: 'forest_fiend', level: 5, x: 3.6, z: 9.5 }),
      Object.freeze({ archetype: 'forest_stalker', level: 5, x: 0.0, z: 4.8 }),
      Object.freeze({ archetype: 'briar_warden', level: 5, x: 8.4, z: 11.5 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 4,
    title: 'Ancient Ruins Sentinels',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'briar_warden', level: 5, x: 0.0, z: -24.0 }),
      Object.freeze({ archetype: 'forest_fiend', level: 5, x: -7.8, z: -22.5 }),
      Object.freeze({ archetype: 'forest_fiend', level: 5, x: 7.8, z: -22.5 }),
      Object.freeze({ archetype: 'forest_stalker', level: 5, x: 0.0, z: -29.0 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 5,
    title: 'Deepwood Stalkers',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'briar_warden', level: 5, x: 0.0, z: -41.5 }),
      Object.freeze({ archetype: 'forest_stalker', level: 5, x: -4.4, z: -39.0 }),
      Object.freeze({ archetype: 'forest_stalker', level: 5, x: 4.4, z: -39.0 }),
      Object.freeze({ archetype: 'forest_fiend', level: 5, x: -3.4, z: -43.5 }),
      Object.freeze({ archetype: 'forest_fiend', level: 5, x: 3.4, z: -43.5 }),
    ]),
  }),
]);

/**
 * Progressive Ancient Civilization & Temple encounters for Mission 04 (THE HIDDEN TRUTH).
 * Spans Entrance -> Broken Bridge & Outer Ruins -> Temple Courtyard -> Ancient Chambers
 * -> Hidden Central Chamber -> Final Boss Arena Vanguard.
 */
export const MISSION_04_WAVES = Object.freeze([
  Object.freeze({
    waveNumber: 1,
    title: 'Ancient Entrance',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'temple_stalker', level: 5, x: -3.0, z: 41.5 }),
      Object.freeze({ archetype: 'temple_stalker', level: 5, x: 3.0, z: 41.5 }),
      Object.freeze({ archetype: 'temple_acolyte', level: 5, x: 0.0, z: 38.5 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 2,
    title: 'Broken Bridge & Outer Ruins',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'temple_stalker', level: 6, x: -2.2, z: 26.0 }),
      Object.freeze({ archetype: 'temple_stalker', level: 6, x: 2.2, z: 25.0 }),
      Object.freeze({ archetype: 'temple_acolyte', level: 5, x: -2.0, z: 17.5 }),
      Object.freeze({ archetype: 'temple_acolyte', level: 5, x: 2.0, z: 15.0 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 3,
    title: 'Temple Courtyard',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'temple_warden', level: 6, x: 0.0, z: -9.5 }),
      Object.freeze({ archetype: 'temple_acolyte', level: 6, x: -5.5, z: -5.0 }),
      Object.freeze({ archetype: 'temple_acolyte', level: 6, x: 5.5, z: -5.0 }),
      Object.freeze({ archetype: 'temple_stalker', level: 6, x: 0.0, z: -16.5 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 4,
    title: 'Ancient Chambers',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'temple_acolyte', level: 6, x: -7.5, z: -38.0 }),
      Object.freeze({ archetype: 'temple_acolyte', level: 6, x: 7.5, z: -38.0 }),
      Object.freeze({ archetype: 'temple_warden', level: 6, x: 0.0, z: -42.5 }),
      Object.freeze({ archetype: 'temple_stalker', level: 6, x: 0.0, z: -49.0 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 5,
    title: 'Hidden Central Chamber',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'temple_warden', level: 6, x: 0.0, z: -89.5 }),
      Object.freeze({ archetype: 'temple_acolyte', level: 6, x: -7.2, z: -73.0 }),
      Object.freeze({ archetype: 'temple_acolyte', level: 6, x: 7.2, z: -73.0 }),
      Object.freeze({ archetype: 'temple_stalker', level: 6, x: -7.0, z: -84.0 }),
      Object.freeze({ archetype: 'temple_stalker', level: 6, x: 7.0, z: -84.0 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 6,
    title: 'Final Boss Arena Vanguard',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'temple_warden', level: 7, x: 0.0, z: -123.0 }),
      Object.freeze({ archetype: 'temple_acolyte', level: 6, x: -4.5, z: -118.0 }),
      Object.freeze({ archetype: 'temple_acolyte', level: 6, x: 4.5, z: -118.0 }),
      Object.freeze({ archetype: 'temple_stalker', level: 6, x: 0.0, z: -128.0 }),
    ]),
  }),
]);

/**
 * Progressive Fortress assault encounters for Mission 05 (FINAL CONFRONTATION).
 * Sectors 1-5: Fortress Entrance -> Outer Battlefield -> Royal Courtyard -> Inner Fortress -> Throne Approach.
 * Sector 6 holds the Final King Boss Arena.
 */
export const MISSION_05_WAVES = Object.freeze([
  Object.freeze({
    waveNumber: 1,
    title: 'Fortress Entrance',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'fortress_goblin_raider', level: 7, x: -3.5, z: 48.0 }),
      Object.freeze({ archetype: 'fortress_goblin_raider', level: 7, x: 3.5, z: 48.0 }),
      Object.freeze({ archetype: 'fortress_goblin_raider', level: 7, x: 0.0, z: 49.0 }),
      Object.freeze({ archetype: 'fortress_orc_ravager', level: 7, x: 0.0, z: 45.5 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 2,
    title: 'Outer Battlefield',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'fortress_goblin_raider', level: 7, x: -5.5, z: 33.0 }),
      Object.freeze({ archetype: 'fortress_goblin_raider', level: 7, x: 5.5, z: 33.0 }),
      Object.freeze({ archetype: 'fortress_orc_ravager', level: 8, x: -3.2, z: 24.0 }),
      Object.freeze({ archetype: 'fortress_orc_ravager', level: 8, x: 3.2, z: 24.0 }),
      Object.freeze({ archetype: 'fortress_crimson_hornlord', level: 7, x: 0.0, z: 29.0 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 3,
    title: 'Royal Courtyard',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'fortress_goblin_raider', level: 8, x: 0.0, z: 4.0 }),
      Object.freeze({ archetype: 'fortress_orc_ravager', level: 8, x: -6.5, z: -2.0 }),
      Object.freeze({ archetype: 'fortress_orc_ravager', level: 8, x: -6.0, z: -10.0 }),
      Object.freeze({ archetype: 'fortress_crimson_hornlord', level: 8, x: 6.5, z: -4.0 }),
      Object.freeze({ archetype: 'fortress_crimson_hornlord', level: 8, x: 0.0, z: -12.0 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 4,
    title: 'Inner Fortress',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'fortress_orc_ravager', level: 8, x: -5.5, z: -36.0 }),
      Object.freeze({ archetype: 'fortress_orc_ravager', level: 8, x: 5.5, z: -36.0 }),
      Object.freeze({ archetype: 'fortress_crimson_hornlord', level: 9, x: -4.5, z: -48.0 }),
      Object.freeze({ archetype: 'fortress_bloodhorn_tyrant', level: 9, x: 0.0, z: -43.0 }),
      Object.freeze({ archetype: 'fortress_bloodhorn_tyrant', level: 9, x: 4.5, z: -50.0 }),
    ]),
  }),
  Object.freeze({
    waveNumber: 5,
    title: 'Throne Approach',
    spawns: Object.freeze([
      Object.freeze({ archetype: 'fortress_goblin_raider', level: 9, x: 0.0, z: -71.0 }),
      Object.freeze({ archetype: 'fortress_orc_ravager', level: 9, x: 0.0, z: -79.0 }),
      Object.freeze({ archetype: 'fortress_crimson_hornlord', level: 9, x: -4.5, z: -74.0 }),
      Object.freeze({ archetype: 'fortress_crimson_hornlord', level: 9, x: 4.5, z: -74.0 }),
      Object.freeze({ archetype: 'fortress_bloodhorn_tyrant', level: 10, x: -3.2, z: -86.0 }),
      Object.freeze({ archetype: 'fortress_bloodhorn_tyrant', level: 10, x: 3.2, z: -86.0 }),
    ]),
  }),
]);
