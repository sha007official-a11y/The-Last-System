import crypto from 'node:crypto';
import {
  CAMPAIGN_MISSIONS,
  MISSION_CODE_FRAGMENTS,
  MissionStatus,
  REQUIRED_FRAGMENT_MISSION_IDS,
  isValidFragmentPayload,
} from '../src/data/missionsCatalog.js';
import {
  getHpUpgradeChallenge,
  getMissionPythonChallenge,
  isUpgradeChallengeConfigured,
  PYTHON_UPGRADE_CHALLENGES,
} from '../src/data/pythonChallengesCatalog.js';
import {
  getEnemyLootReward,
  getMissionCompletionReward,
  RPG_ACCESSORIES_CATALOG,
  RPG_ARMOUR_CATALOG,
  RPG_CONSUMABLES_CATALOG,
  RPG_MATERIALS_CATALOG,
  RPG_WEAPONS_CATALOG,
  WORLD_CHEST_MAP,
} from '../src/data/rpgEquipmentCatalog.js';
import {
  CHARACTER_HP_UPGRADE_CONFIG,
  getEnemyXpReward,
  getXpRequiredForNextLevel,
  MAGE_UPGRADE_DEFS,
  MAX_PARTY_LEVEL,
  RUSHER_UPGRADE_DEFS,
  XP_REWARDS,
} from '../src/data/progressionCatalog.js';
import { runChallengeSubmission } from '../src/python/PythonSandbox.js';

const SESSION_COOKIE_NAME = 'tls_team_session';
const MAX_BODY_BYTES = 128 * 1024;
const MAX_CODE_BYTES = 16 * 1024;
const MAX_EVENTS_PER_TEAM = 40;
const MAX_SESSIONS_PER_TEAM = 50;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const VALID_MISSION_IDS = new Set(CAMPAIGN_MISSIONS.map((m) => m.id));
const ALLOWED_EVENT_TYPES = new Set([
  'MISSION_ACTIVE',
  'MISSION_FAILED',
  'MISSION_COMPLETED',
  'RETURN_TO_MISSIONS',
  'PORTAL_ENTERED',
  'RETRY_MISSION',
  'MISSION_REWARD_CLAIMED',
  'FORGED_ECONOMY_BLOCKED',
]);
const MAX_ENEMY_DROP_KEYS = 250;
const MAX_IDEMPOTENCY_KEYS = 128;
const MISSION_MAX_ENEMY_LEVEL = Object.freeze({
  'mission-01': 4,
  'mission-02': 5,
  'mission-03': 6,
  'mission-04': 8,
  'mission-05': 10,
});
const ALLOWED_ENEMY_ARCHETYPES = new Set([
  'puglin',
  'imp',
  'arcane_guardian',
  'forest_stalker',
  'forest_fiend',
  'briar_warden',
  'temple_stalker',
  'temple_acolyte',
  'temple_warden',
  'fortress_goblin_raider',
  'fortress_orc_ravager',
  'fortress_crimson_hornlord',
  'fortress_bloodhorn_tyrant',
  'fortress_king',
  'strong',
  'boss',
]);

export function createDefaultMissionProgress() {
  const statusById = {};
  const bossDefeatedById = {};
  const challengePassedById = {};
  const portalUnlockedById = {};
  const nextMissionEnteredById = {};
  for (const m of CAMPAIGN_MISSIONS) {
    statusById[m.id] = m.id === 'mission-01' ? MissionStatus.AVAILABLE : MissionStatus.LOCKED;
    bossDefeatedById[m.id] = false;
    challengePassedById[m.id] = false;
    portalUnlockedById[m.id] = false;
    nextMissionEnteredById[m.id] = false;
  }
  return {
    statusById,
    rewardRecords: {},
    bossDefeatedById,
    challengePassedById,
    portalUnlockedById,
    nextMissionEnteredById,
    fragmentsById: {},
    campaignCompleted: false,
  };
}

function createDefaultInventoryState() {
  return {
    coins: 0,
    ownedWeapons: { hero_sword: { tier: 1 } },
    ownedArmour: { hero_armour: { tier: 1 } },
    ownedAccessories: {},
    equipped: {
      weapon: 'hero_sword',
      armour: 'hero_armour',
      gloves: null,
      ring: null,
      necklace: null,
      accessory: null,
    },
    materials: {
      mat_crystal_arc: 0,
      mat_crystal_crimson: 0,
      mat_crystal_emerald: 0,
      mat_iron_ore: 0,
    },
    consumables: {
      pot_crimson: 2,
      pot_sunburst: 0,
      pot_emerald: 0,
      item_heart: 0,
    },
    completedUpgradeChallenges: [],
    claimedChestIds: [],
    awardedMissionLootIds: [],
  };
}

function createDefaultProgressionState() {
  return {
    level: 1,
    totalXp: 0,
    xpIntoLevel: 0,
    upgradePoints: 0,
    swordUpgrades: {
      edgeTempering: 0,
      breakerForce: 0,
      vanguardSurge: 0,
      runebladeMastery: 0,
    },
    magicUpgrades: {
      boltFocus: 0,
      spearPierce: 0,
      thunderTempest: 0,
      barrierAegis: 0,
    },
    hpUpgrades: {
      male_ranger: 0,
      female_ranger: 0,
    },
    validatedHpRank: {
      male_ranger: null,
      female_ranger: null,
    },
    savedCurrentHp: {
      male_ranger: null,
      female_ranger: null,
    },
    awardedMissionIds: [],
    awardedBonusPointMissionIds: [],
  };
}

function createDefaultRpgState() {
  return {
    initialized: false,
    updatedAt: 0,
    awardedMissionRewardIds: [],
    inventory: createDefaultInventoryState(),
    progression: createDefaultProgressionState(),
  };
}

export function ensureTeamRpgState(team) {
  if (!team.rpgState || typeof team.rpgState !== 'object') {
    team.rpgState = createDefaultRpgState();
  }
  const rs = team.rpgState;
  if (!rs.inventory || typeof rs.inventory !== 'object') {
    rs.inventory = createDefaultInventoryState();
  }
  if (!rs.progression || typeof rs.progression !== 'object') {
    rs.progression = createDefaultProgressionState();
  }
  const invDef = createDefaultInventoryState();
  if (!rs.inventory.ownedWeapons || typeof rs.inventory.ownedWeapons !== 'object') {
    rs.inventory.ownedWeapons = invDef.ownedWeapons;
  }
  if (!rs.inventory.ownedArmour || typeof rs.inventory.ownedArmour !== 'object') {
    rs.inventory.ownedArmour = invDef.ownedArmour;
  }
  if (!rs.inventory.ownedAccessories || typeof rs.inventory.ownedAccessories !== 'object') {
    rs.inventory.ownedAccessories = {};
  }
  if (!rs.inventory.equipped || typeof rs.inventory.equipped !== 'object') {
    rs.inventory.equipped = invDef.equipped;
  }
  if (!rs.inventory.materials || typeof rs.inventory.materials !== 'object') {
    rs.inventory.materials = invDef.materials;
  }
  if (!rs.inventory.consumables || typeof rs.inventory.consumables !== 'object') {
    rs.inventory.consumables = invDef.consumables;
  }
  if (!Array.isArray(rs.inventory.completedUpgradeChallenges)) {
    rs.inventory.completedUpgradeChallenges = [];
  }
  if (!Array.isArray(rs.inventory.claimedChestIds)) {
    rs.inventory.claimedChestIds = [];
  }
  if (!Array.isArray(rs.inventory.awardedMissionLootIds)) {
    rs.inventory.awardedMissionLootIds = [];
  }
  const progDef = createDefaultProgressionState();
  if (!rs.progression.swordUpgrades || typeof rs.progression.swordUpgrades !== 'object') {
    rs.progression.swordUpgrades = progDef.swordUpgrades;
  }
  if (!rs.progression.magicUpgrades || typeof rs.progression.magicUpgrades !== 'object') {
    rs.progression.magicUpgrades = progDef.magicUpgrades;
  }
  if (!rs.progression.hpUpgrades || typeof rs.progression.hpUpgrades !== 'object') {
    rs.progression.hpUpgrades = progDef.hpUpgrades;
  }
  if (!rs.progression.validatedHpRank || typeof rs.progression.validatedHpRank !== 'object') {
    rs.progression.validatedHpRank = progDef.validatedHpRank;
  }
  if (!rs.progression.savedCurrentHp || typeof rs.progression.savedCurrentHp !== 'object') {
    rs.progression.savedCurrentHp = progDef.savedCurrentHp;
  }
  if (!Array.isArray(rs.progression.awardedMissionIds)) {
    rs.progression.awardedMissionIds = [];
  }
  if (!Array.isArray(rs.progression.awardedBonusPointMissionIds)) {
    rs.progression.awardedBonusPointMissionIds = [];
  }
  if (!Array.isArray(rs.awardedMissionRewardIds)) {
    rs.awardedMissionRewardIds = [];
  }
  if (!Array.isArray(rs.awardedEnemyDropKeys)) {
    rs.awardedEnemyDropKeys = [];
  }
  if (!Array.isArray(rs.awardedBossDropMissionIds)) {
    rs.awardedBossDropMissionIds = [];
  }
  if (!Array.isArray(rs.usedIdempotencyKeys)) {
    rs.usedIdempotencyKeys = [];
  }
  if (typeof rs.initialized !== 'boolean') rs.initialized = false;
  if (typeof rs.updatedAt !== 'number') rs.updatedAt = 0;
  return rs;
}

export function ensureTeamDefaults(team) {
  if (!team.missionProgress || typeof team.missionProgress !== 'object') {
    team.missionProgress = createDefaultMissionProgress();
  }
  ensureTeamRpgState(team);
}

function getServerCharacterMaxHp(prog, characterId) {
  const rank = Math.max(
    0,
    Math.min(CHARACTER_HP_UPGRADE_CONFIG.maxRank, Math.round(Number(prog?.hpUpgrades?.[characterId]) || 0))
  );
  return Math.min(
    CHARACTER_HP_UPGRADE_CONFIG.capMaxHp,
    CHARACTER_HP_UPGRADE_CONFIG.baseMaxHp + rank * CHARACTER_HP_UPGRADE_CONFIG.hpIncrementPerUpgrade
  );
}

function addServerXp(prog, amount) {
  const xpAmt = Math.max(0, Math.round(Number(amount) || 0));
  if (xpAmt <= 0) return { xpGained: 0, levelsGained: 0 };
  const prevLevel = Math.max(1, Math.min(MAX_PARTY_LEVEL, Math.round(Number(prog.level) || 1)));
  prog.level = prevLevel;
  prog.totalXp = Math.max(0, (Number(prog.totalXp) || 0) + xpAmt);
  prog.xpIntoLevel = Math.max(0, (Number(prog.xpIntoLevel) || 0) + xpAmt);
  let levelsGained = 0;
  while (prog.level < MAX_PARTY_LEVEL) {
    const req = getXpRequiredForNextLevel(prog.level);
    if (prog.xpIntoLevel < req) break;
    prog.xpIntoLevel -= req;
    prog.level += 1;
    prog.upgradePoints = Math.max(0, (Number(prog.upgradePoints) || 0) + 1);
    levelsGained += 1;
  }
  return { xpGained: xpAmt, levelsGained };
}

function grantServerRewardBundle(inv, { coins = 0, materials = {}, consumables = {}, accessories = [] } = {}) {
  const granted = {
    coins: 0,
    materials: {},
    consumables: {},
    accessories: [],
    alreadyOwnedAccessories: [],
  };
  const safeCoins = Math.max(0, Math.round(Number(coins) || 0));
  if (safeCoins > 0) {
    inv.coins = Math.max(0, (Number(inv.coins) || 0) + safeCoins);
    granted.coins = safeCoins;
  }
  for (const [mId, rawQty] of Object.entries(materials || {})) {
    const qty = Math.max(0, Math.round(Number(rawQty) || 0));
    if (qty > 0 && RPG_MATERIALS_CATALOG[mId]) {
      inv.materials[mId] = Math.max(0, (Number(inv.materials[mId]) || 0) + qty);
      granted.materials[mId] = qty;
    }
  }
  for (const [cId, rawQty] of Object.entries(consumables || {})) {
    const qty = Math.max(0, Math.round(Number(rawQty) || 0));
    if (qty > 0 && RPG_CONSUMABLES_CATALOG[cId]) {
      inv.consumables[cId] = Math.max(0, (Number(inv.consumables[cId]) || 0) + qty);
      granted.consumables[cId] = qty;
    }
  }
  for (const accId of accessories || []) {
    if (!RPG_ACCESSORIES_CATALOG[accId]) continue;
    if (!inv.ownedAccessories[accId]) {
      inv.ownedAccessories[accId] = { owned: true };
      granted.accessories.push(accId);
    } else if (!granted.alreadyOwnedAccessories.includes(accId)) {
      granted.alreadyOwnedAccessories.push(accId);
    }
  }
  return granted;
}

function recordIdempotencyKey(rs, rawKey) {
  if (typeof rawKey !== 'string') return { ok: true, duplicate: false };
  const key = rawKey.trim().slice(0, 80);
  if (!key) return { ok: true, duplicate: false };
  if (rs.usedIdempotencyKeys.includes(key)) {
    return { ok: true, duplicate: true };
  }
  rs.usedIdempotencyKeys.push(key);
  if (rs.usedIdempotencyKeys.length > MAX_IDEMPOTENCY_KEYS) {
    rs.usedIdempotencyKeys = rs.usedIdempotencyKeys.slice(-MAX_IDEMPOTENCY_KEYS);
  }
  return { ok: true, duplicate: false };
}

function resolveAccessorySlotServer(itemId) {
  const spec = RPG_ACCESSORIES_CATALOG[itemId];
  if (!spec) return null;
  if (spec.slotType === 'gloves' || spec.slotType === 'ring' || spec.slotType === 'necklace') {
    return spec.slotType;
  }
  return 'accessory';
}

function detectForgedEconomyFields(rs, body) {
  const forged = [];
  const inv = body?.inventory;
  const curInv = rs.inventory;
  if (inv && typeof inv === 'object') {
    if (inv.coins !== undefined && Math.round(Number(inv.coins)) !== Math.round(Number(curInv.coins) || 0)) {
      forged.push('inventory.coins');
    }
    if (inv.materials && typeof inv.materials === 'object') {
      for (const [mId, val] of Object.entries(inv.materials)) {
        if (Math.round(Number(val)) !== Math.round(Number(curInv.materials?.[mId]) || 0)) {
          forged.push(`inventory.materials.${mId}`);
        }
      }
    }
    if (inv.consumables && typeof inv.consumables === 'object') {
      for (const [cId, val] of Object.entries(inv.consumables)) {
        if (Math.round(Number(val)) !== Math.round(Number(curInv.consumables?.[cId]) || 0)) {
          forged.push(`inventory.consumables.${cId}`);
        }
      }
    }
    if (inv.ownedWeapons && typeof inv.ownedWeapons === 'object') {
      for (const [wId, entry] of Object.entries(inv.ownedWeapons)) {
        const curTier = curInv.ownedWeapons?.[wId]?.tier;
        if (curTier === undefined || Math.round(Number(entry?.tier)) !== Math.round(Number(curTier))) {
          forged.push(`inventory.ownedWeapons.${wId}`);
        }
      }
    }
    if (inv.ownedArmour && typeof inv.ownedArmour === 'object') {
      for (const [aId, entry] of Object.entries(inv.ownedArmour)) {
        const curTier = curInv.ownedArmour?.[aId]?.tier;
        if (curTier === undefined || Math.round(Number(entry?.tier)) !== Math.round(Number(curTier))) {
          forged.push(`inventory.ownedArmour.${aId}`);
        }
      }
    }
    if (inv.ownedAccessories && typeof inv.ownedAccessories === 'object') {
      for (const accId of Object.keys(inv.ownedAccessories)) {
        if (!curInv.ownedAccessories?.[accId]) {
          forged.push(`inventory.ownedAccessories.${accId}`);
        }
      }
    }
    if (Array.isArray(inv.completedUpgradeChallenges)) {
      const curSet = new Set(curInv.completedUpgradeChallenges || []);
      for (const cid of inv.completedUpgradeChallenges) {
        if (!curSet.has(cid)) forged.push(`inventory.completedUpgradeChallenges.${cid}`);
      }
    }
    if (Array.isArray(inv.claimedChestIds)) {
      const curSet = new Set(curInv.claimedChestIds || []);
      for (const cid of inv.claimedChestIds) {
        if (!curSet.has(cid)) forged.push(`inventory.claimedChestIds.${cid}`);
      }
    }
    if (Array.isArray(inv.awardedMissionLootIds)) {
      const curSet = new Set(curInv.awardedMissionLootIds || []);
      if (
        inv.awardedMissionLootIds.some((id) => !curSet.has(id)) ||
        (curInv.awardedMissionLootIds || []).some((id) => !inv.awardedMissionLootIds.includes(id))
      ) {
        forged.push('inventory.awardedMissionLootIds');
      }
    }
  }

  const prog = body?.progression;
  const curProg = rs.progression;
  if (prog && typeof prog === 'object') {
    for (const field of ['level', 'totalXp', 'xpIntoLevel', 'upgradePoints']) {
      if (prog[field] !== undefined && Math.round(Number(prog[field])) !== Math.round(Number(curProg[field]) || 0)) {
        forged.push(`progression.${field}`);
      }
    }
    if (prog.swordUpgrades && typeof prog.swordUpgrades === 'object') {
      for (const [k, v] of Object.entries(prog.swordUpgrades)) {
        if (Math.round(Number(v)) !== Math.round(Number(curProg.swordUpgrades?.[k]) || 0)) {
          forged.push(`progression.swordUpgrades.${k}`);
        }
      }
    }
    if (prog.magicUpgrades && typeof prog.magicUpgrades === 'object') {
      for (const [k, v] of Object.entries(prog.magicUpgrades)) {
        if (Math.round(Number(v)) !== Math.round(Number(curProg.magicUpgrades?.[k]) || 0)) {
          forged.push(`progression.magicUpgrades.${k}`);
        }
      }
    }
    if (prog.hpUpgrades && typeof prog.hpUpgrades === 'object') {
      for (const cid of ['male_ranger', 'female_ranger']) {
        if (
          prog.hpUpgrades[cid] !== undefined &&
          Math.round(Number(prog.hpUpgrades[cid])) !== Math.round(Number(curProg.hpUpgrades?.[cid]) || 0)
        ) {
          forged.push(`progression.hpUpgrades.${cid}`);
        }
      }
    }
    if (prog.validatedHpRank && typeof prog.validatedHpRank === 'object') {
      for (const cid of ['male_ranger', 'female_ranger']) {
        const incomingVal = prog.validatedHpRank[cid] ?? null;
        const curVal = curProg.validatedHpRank?.[cid] ?? null;
        if (incomingVal !== curVal) {
          forged.push(`progression.validatedHpRank.${cid}`);
        }
      }
    }
    if (Array.isArray(prog.awardedMissionIds)) {
      const curSet = new Set(curProg.awardedMissionIds || []);
      if (
        prog.awardedMissionIds.some((id) => !curSet.has(id)) ||
        (curProg.awardedMissionIds || []).some((id) => !prog.awardedMissionIds.includes(id))
      ) {
        forged.push('progression.awardedMissionIds');
      }
    }
    if (Array.isArray(prog.awardedBonusPointMissionIds)) {
      const curSet = new Set(curProg.awardedBonusPointMissionIds || []);
      if (
        prog.awardedBonusPointMissionIds.some((id) => !curSet.has(id)) ||
        (curProg.awardedBonusPointMissionIds || []).some((id) => !prog.awardedBonusPointMissionIds.includes(id))
      ) {
        forged.push('progression.awardedBonusPointMissionIds');
      }
    }
  }
  return forged;
}

function applyServerMissionReward(team, missionId) {
  const rs = ensureTeamRpgState(team);
  if (rs.awardedMissionRewardIds.includes(missionId)) {
    return { alreadyClaimed: true, reward: null };
  }
  const drop = getMissionCompletionReward(missionId);
  if (!drop) return { alreadyClaimed: false, reward: null };

  const inv = rs.inventory;
  const prog = rs.progression;
  const granted = {
    missionId,
    label: drop.label,
    coins: 0,
    xp: 0,
    upgradePoints: 0,
    materials: {},
    consumables: {},
    accessories: [],
    alreadyOwnedAccessories: [],
  };

  if (!inv.awardedMissionLootIds.includes(missionId)) {
    inv.awardedMissionLootIds.push(missionId);
    const coins = Math.max(0, Math.round(drop.coins || 0));
    inv.coins = Math.max(0, (inv.coins || 0) + coins);
    granted.coins = coins;

    for (const [mId, qty] of Object.entries(drop.materials || {})) {
      if (qty > 0 && RPG_MATERIALS_CATALOG[mId]) {
        inv.materials[mId] = Math.max(0, (inv.materials[mId] || 0) + Math.round(qty));
        granted.materials[mId] = Math.round(qty);
      }
    }
    for (const [cId, qty] of Object.entries(drop.consumables || {})) {
      if (qty > 0 && RPG_CONSUMABLES_CATALOG[cId]) {
        inv.consumables[cId] = Math.max(0, (inv.consumables[cId] || 0) + Math.round(qty));
        granted.consumables[cId] = Math.round(qty);
      }
    }
    for (const accId of drop.accessories || []) {
      if (!RPG_ACCESSORIES_CATALOG[accId]) continue;
      if (!inv.ownedAccessories[accId]) {
        inv.ownedAccessories[accId] = { owned: true };
        granted.accessories.push(accId);
      } else {
        granted.alreadyOwnedAccessories.push(accId);
      }
    }
  }

  if (!prog.awardedMissionIds.includes(missionId)) {
    const xpAmt = Math.max(0, Math.round(XP_REWARDS.missionCompletion[missionId] || 0));
    if (xpAmt > 0) {
      prog.awardedMissionIds.push(missionId);
      prog.totalXp = Math.max(0, (prog.totalXp || 0) + xpAmt);
      prog.xpIntoLevel = Math.max(0, (prog.xpIntoLevel || 0) + xpAmt);
      while (prog.level < MAX_PARTY_LEVEL) {
        const req = getXpRequiredForNextLevel(prog.level);
        if (prog.xpIntoLevel < req) break;
        prog.xpIntoLevel -= req;
        prog.level += 1;
        prog.upgradePoints = Math.max(0, (prog.upgradePoints || 0) + 1);
      }
      granted.xp = xpAmt;
    }
  }

  if (!prog.awardedBonusPointMissionIds.includes(missionId)) {
    const pts = Math.max(0, Math.round(drop.upgradePoints || 0));
    if (pts > 0) {
      prog.awardedBonusPointMissionIds.push(missionId);
      prog.upgradePoints = Math.max(0, (prog.upgradePoints || 0) + pts);
      granted.upgradePoints = pts;
    }
  }

  rs.awardedMissionRewardIds.push(missionId);
  rs.initialized = true;
  rs.updatedAt = Date.now();
  return { alreadyClaimed: false, reward: granted };
}

function safeEqualDigest(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a ?? ''), 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(String(b ?? ''), 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = decodeURIComponent(part.slice(idx + 1).trim());
    out[k] = v;
  }
  return out;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
  });
  res.end(body);
}

function readJsonBody(req) {
  // Support pre-parsed bodies provided by some serverless runtimes while preserving raw streams.
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return Promise.resolve(req.body);
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body || '{}');
      return Promise.resolve(parsed && typeof parsed === 'object' ? parsed : {});
    } catch {
      return Promise.reject(new Error('INVALID_JSON'));
    }
  }
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function hasAllCanonicalFragments(mp) {
  if (!mp?.fragmentsById) return false;
  if (Object.prototype.hasOwnProperty.call(mp.fragmentsById, 'mission-05')) return false;
  return REQUIRED_FRAGMENT_MISSION_IDS.every((mid) =>
    isValidFragmentPayload(mid, mp.fragmentsById[mid])
  );
}

function isMissionPlayableOnServer(mp, missionId) {
  const st = mp?.statusById?.[missionId];
  return st === MissionStatus.AVAILABLE || st === MissionStatus.COMPLETED;
}

function detectForgedProgressFields(currentMp, incoming) {
  if (!incoming || typeof incoming !== 'object') return [];
  const forged = [];
  if (incoming.campaignCompleted === true && !currentMp.campaignCompleted) {
    forged.push('campaignCompleted');
  }
  if (incoming.fragmentsById && typeof incoming.fragmentsById === 'object') {
    for (const [mid, val] of Object.entries(incoming.fragmentsById)) {
      if (val !== undefined && val !== null && currentMp.fragmentsById?.[mid] !== val) {
        forged.push(`fragmentsById.${mid}`);
      }
    }
  }
  if (incoming.rewardRecords && typeof incoming.rewardRecords === 'object') {
    for (const [mid, rec] of Object.entries(incoming.rewardRecords)) {
      if (!rec) continue;
      const existing = currentMp.rewardRecords?.[mid];
      if (!existing || existing.payload !== rec.payload) {
        forged.push(`rewardRecords.${mid}`);
      }
    }
  }
  if (incoming.challengePassedById && typeof incoming.challengePassedById === 'object') {
    for (const [mid, val] of Object.entries(incoming.challengePassedById)) {
      if (val === true && !currentMp.challengePassedById?.[mid]) {
        forged.push(`challengePassedById.${mid}`);
      }
    }
  }
  if (incoming.portalUnlockedById && typeof incoming.portalUnlockedById === 'object') {
    for (const [mid, val] of Object.entries(incoming.portalUnlockedById)) {
      if (val === true && !currentMp.portalUnlockedById?.[mid]) {
        forged.push(`portalUnlockedById.${mid}`);
      }
    }
  }
  if (incoming.bossDefeatedById && typeof incoming.bossDefeatedById === 'object') {
    for (const [mid, val] of Object.entries(incoming.bossDefeatedById)) {
      if (val === true && !currentMp.bossDefeatedById?.[mid]) {
        forged.push(`bossDefeatedById.${mid}`);
      }
    }
  }
  if (incoming.statusById && typeof incoming.statusById === 'object') {
    for (const [mid, val] of Object.entries(incoming.statusById)) {
      const cur = currentMp.statusById?.[mid];
      if (val === MissionStatus.COMPLETED && cur !== MissionStatus.COMPLETED) {
        forged.push(`statusById.${mid}:COMPLETED`);
      }
      if (val === MissionStatus.AVAILABLE && cur === MissionStatus.LOCKED) {
        forged.push(`statusById.${mid}:AVAILABLE`);
      }
    }
  }
  if (incoming.nextMissionEnteredById && typeof incoming.nextMissionEnteredById === 'object') {
    for (const [mid, val] of Object.entries(incoming.nextMissionEnteredById)) {
      if (val === true && !currentMp.portalUnlockedById?.[mid]) {
        forged.push(`nextMissionEnteredById.${mid}`);
      }
    }
  }
  return forged;
}

function validateTeamName(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'Team name is required.' };
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 2 || cleaned.length > 32) {
    return { ok: false, error: 'Team name must be between 2 and 32 characters.' };
  }
  if (!/^[A-Za-z0-9 _\-'.]+$/.test(cleaned)) {
    return { ok: false, error: 'Team name may only contain letters, numbers, spaces, -, _, \', or .' };
  }
  return { ok: true, teamName: cleaned, teamNameKey: cleaned.toLowerCase() };
}

function appendTeamEvent(team, type, detail = {}) {
  if (!Array.isArray(team.events)) team.events = [];
  team.events.push({
    type: String(type).slice(0, 48),
    missionId: typeof detail.missionId === 'string' ? detail.missionId : null,
    note: typeof detail.note === 'string' ? detail.note.slice(0, 140) : '',
    at: Date.now(),
  });
  if (team.events.length > MAX_EVENTS_PER_TEAM) {
    team.events = team.events.slice(-MAX_EVENTS_PER_TEAM);
  }
}

function getTeamSessionRecord(team, sessionId) {
  if (!Array.isArray(team.sessions) || !sessionId) return null;
  return team.sessions.find((s) => s.sessionId === sessionId) || null;
}

function touchActiveSession(team, sessionId, now = Date.now()) {
  team.lastActivityAt = now;
  const s = getTeamSessionRecord(team, sessionId);
  if (s && s.status === 'active') {
    s.lastActivityAt = now;
  }
}

function startNewTeamSession(team, now = Date.now()) {
  if (!Array.isArray(team.sessions)) team.sessions = [];
  for (const prev of team.sessions) {
    if (prev && prev.status === 'active') {
      prev.status = 'interrupted';
      prev.endedAt = null;
      prev.durationMs = null;
    }
  }
  const previousSession =
    team.sessions.length > 0 ? { ...team.sessions[team.sessions.length - 1] } : null;

  const sessionRecord = {
    sessionId: crypto.randomUUID(),
    teamId: team.teamId,
    startedAt: now,
    endedAt: null,
    lastActivityAt: now,
    durationMs: null,
    status: 'active',
  };
  team.sessions.push(sessionRecord);
  if (team.sessions.length > MAX_SESSIONS_PER_TEAM) {
    team.sessions = team.sessions.slice(-MAX_SESSIONS_PER_TEAM);
  }
  return { currentSession: { ...sessionRecord }, previousSession };
}

function deriveOwnTeamSummary(team, currentSessionId = null) {
  const mp = team.missionProgress || createDefaultMissionProgress();
  const completedMissions = CAMPAIGN_MISSIONS.filter((m) => mp.statusById[m.id] === MissionStatus.COMPLETED).map(
    (m) => m.id
  );
  const collectedFragments = REQUIRED_FRAGMENT_MISSION_IDS.filter((mid) =>
    isValidFragmentPayload(mid, mp.fragmentsById?.[mid])
  ).map((mid) => {
    const canon = MISSION_CODE_FRAGMENTS[mid];
    return {
      id: canon.id,
      number: canon.number,
      missionId: mid,
      name: canon.name,
      challengeTitle: canon.challengeTitle,
    };
  });

  let currentMissionId = 'mission-01';
  if (mp.campaignCompleted) {
    currentMissionId = 'COMPLETED';
  } else if (team.activeMissionId && VALID_MISSION_IDS.has(team.activeMissionId)) {
    currentMissionId = team.activeMissionId;
  } else {
    const firstIncomplete = CAMPAIGN_MISSIONS.find((m) => mp.statusById[m.id] !== MissionStatus.COMPLETED);
    currentMissionId = firstIncomplete ? firstIncomplete.id : 'mission-05';
  }

  const currentLevelLabel = mp.campaignCompleted
    ? 'Campaign Complete'
    : `Mission ${Number(currentMissionId.split('-')[1]) || 1}`;

  const sessions = Array.isArray(team.sessions) ? team.sessions : [];
  const currentSession = currentSessionId
    ? sessions.find((s) => s.sessionId === currentSessionId) || null
    : null;
  const previousCandidates = currentSessionId
    ? sessions.filter((s) => s.sessionId !== currentSessionId)
    : sessions;
  const previousSession =
    previousCandidates.length > 0 ? { ...previousCandidates[previousCandidates.length - 1] } : null;

  return {
    teamId: team.teamId,
    teamName: team.teamName,
    currentMissionId,
    currentLevelLabel,
    completedMissions,
    completedCount: completedMissions.length,
    totalMissions: CAMPAIGN_MISSIONS.length,
    fragmentsCount: collectedFragments.length,
    fragmentsLabel: `${collectedFragments.length}/4`,
    collectedFragments,
    campaignCompleted: Boolean(mp.campaignCompleted),
    createdAt: team.createdAt,
    lastActivityAt: team.lastActivityAt,
    currentSession: currentSession ? { ...currentSession } : null,
    previousSession,
  };
}

function rejectForgedTeamId(body, auth, res) {
  if (body?.teamId !== undefined && body.teamId !== null && String(body.teamId) !== auth.teamId) {
    sendJson(res, 403, {
      error: 'Forbidden: team identity is determined strictly by the active team session.',
      code: 'TEAM_ID_MISMATCH',
    });
    return true;
  }
  return false;
}

/**
 * Creates the storage-agnostic HTTP request handler for THE LAST SYSTEM API.
 * Used by both standalone `server/index.mjs` (JSON or Postgres) and Vercel `api/index.js`.
 */
export function createApp({
  store,
  env = process.env,
  isServerless = false,
  hostBinding = env.HOST || '127.0.0.1',
} = {}) {
  if (!store) {
    throw new Error('createApp requires a storage adapter instance.');
  }

  const rawSecret = String(env.SESSION_SECRET || '').trim();
  if ((isServerless || store.mode === 'postgres') && !rawSecret) {
    throw new Error(
      'SESSION_SECRET is required in PostgreSQL / serverless mode. Set a strong random secret in environment variables.'
    );
  }
  const sessionSecret = rawSecret || crypto.randomBytes(32).toString('hex');
  const sessionTtlMs = Number(env.SESSION_TTL_MS || 24 * 60 * 60 * 1000);
  const cookieSecureEnv = env.COOKIE_SECURE === '1';
  const allowedOrigins = new Set(
    String(env.ALLOWED_ORIGIN || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  function mintCookieToken() {
    const token = crypto.randomBytes(32).toString('base64url');
    const sig = crypto.createHmac('sha256', sessionSecret).update(token).digest('base64url');
    const signedToken = `${token}.${sig}`;
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    return { signedToken, tokenHash };
  }

  async function getAuthSession(req) {
    const cookies = parseCookies(req);
    const signed = cookies[SESSION_COOKIE_NAME];
    if (!signed || !signed.includes('.')) return null;
    const dotIdx = signed.indexOf('.');
    const token = signed.slice(0, dotIdx);
    const sig = signed.slice(dotIdx + 1);
    if (!token || !sig) return null;
    const expectedSig = crypto.createHmac('sha256', sessionSecret).update(token).digest('base64url');
    if (!safeEqualDigest(sig, expectedSig)) return null;
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const rec = await store.getSession(tokenHash, Date.now());
    if (!rec) return null;
    return { key: tokenHash, teamId: rec.teamId, sessionId: rec.sessionId };
  }

  async function requireTeamAuth(req, res) {
    const auth = await getAuthSession(req);
    if (!auth) {
      sendJson(res, 401, { error: 'No active team session. Enter your team name to start.' });
      return null;
    }
    return auth;
  }

  function setSessionCookie(res, req, signedToken) {
    const isHttps =
      Boolean(req.socket?.encrypted) ||
      String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
    const secureFlag = cookieSecureEnv || isHttps ? '; Secure' : '';
    const maxAge = Math.max(1, Math.floor(sessionTtlMs / 1000));
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(signedToken)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secureFlag}`
    );
  }

  function clearSessionCookie(res, req = null) {
    const isHttps =
      Boolean(req?.socket?.encrypted) ||
      String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
    const secureFlag = cookieSecureEnv || isHttps ? '; Secure' : '';
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureFlag}`
    );
  }

  async function checkRateLimit(req, bucketName, maxRequests) {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const ip = forwarded || req.socket?.remoteAddress || 'unknown';
    return store.checkRateLimit(`${bucketName}:${ip}`, maxRequests, RATE_LIMIT_WINDOW_MS, Date.now());
  }

  function checkRequestOrigin(req) {
    const method = req.method || 'GET';
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return { ok: true };

    const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
    if (secFetchSite === 'cross-site') {
      return { ok: false, error: 'Cross-site request blocked.' };
    }

    const origin = req.headers.origin;
    if (origin) {
      if (allowedOrigins.has(origin)) return { ok: true };
      try {
        const originHost = new URL(origin).host;
        const reqHost = String(req.headers.host || '');
        if (originHost && reqHost && originHost === reqHost) return { ok: true };
        return { ok: false, error: 'Cross-origin request rejected.' };
      } catch {
        return { ok: false, error: 'Invalid Origin header.' };
      }
    }

    const referer = req.headers.referer;
    if (referer) {
      try {
        const refUrl = new URL(referer);
        if (allowedOrigins.has(refUrl.origin)) return { ok: true };
        const reqHost = String(req.headers.host || '');
        if (refUrl.host && reqHost && refUrl.host === reqHost) return { ok: true };
        return { ok: false, error: 'Cross-origin referer rejected.' };
      } catch {
        return { ok: false, error: 'Invalid Referer header.' };
      }
    }

    return { ok: true };
  }

  async function runAuthTx(req, res, fn) {
    const auth = await requireTeamAuth(req, res);
    if (!auth) return;
    const txResult = await store.withTeamTransaction(
      auth.teamId,
      (team, tx) => fn(auth, team, tx),
      { requireActiveSessionTokenHash: auth.key }
    );
    if (!txResult.found) {
      if (txResult.reason === 'SESSION_INVALID') {
        clearSessionCookie(res, req);
      }
      return sendJson(res, 401, { error: 'No active team session. Enter your team name to start.' });
    }
    const out = txResult.result;
    if (out && typeof out.status === 'number') {
      if (out.clearCookie) clearSessionCookie(res, req);
      return sendJson(res, out.status, out.body);
    }
  }

  async function handleRequest(req, res) {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;
    const method = req.method || 'GET';

    const reqOrigin = req.headers.origin;
    if (reqOrigin && allowedOrigins.has(reqOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
    }
    if (method === 'OPTIONS') {
      if (reqOrigin && !allowedOrigins.has(reqOrigin)) {
        res.writeHead(403);
        res.end();
        return;
      }
      res.writeHead(204);
      res.end();
      return;
    }

    const originCheck = checkRequestOrigin(req);
    if (!originCheck.ok) {
      return sendJson(res, 403, { error: originCheck.error, code: 'CSRF_ORIGIN_REJECTED' });
    }

    try {
      // Lightweight DB-free health check (does not wake Neon from scale-to-zero)
      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          service: 'the-last-system-backend',
          hostBinding: isServerless ? 'serverless' : hostBinding,
          storageMode: store.mode,
          schemaVersion: 2,
        });
      }

      const generalLimit = await checkRateLimit(req, 'api', 300);
      if (!generalLimit.ok) {
        res.setHeader('Retry-After', String(generalLimit.retryAfterSec));
        return sendJson(res, 429, { error: 'Too many requests. Please slow down and try again.' });
      }

      // Team-Name-Only Entry (creates new team or resumes existing team)
      if (pathname === '/api/team/enter' && method === 'POST') {
        const enterLimit = await checkRateLimit(req, 'enter', 30);
        if (!enterLimit.ok) {
          res.setHeader('Retry-After', String(enterLimit.retryAfterSec));
          return sendJson(res, 429, { error: 'Too many login attempts. Please wait a moment.' });
        }
        const body = await readJsonBody(req);
        const nameCheck = validateTeamName(body.teamName);
        if (!nameCheck.ok) {
          return sendJson(res, 400, { error: nameCheck.error });
        }

        const now = Date.now();
        const { signedToken, tokenHash } = mintCookieToken();

        const { team, isNewTeam, currentSession, previousSession } = await store.enterTeam({
          teamNameKey: nameCheck.teamNameKey,
          now,
          sessionTtlMs,
          tokenHash,
          createTeam: () => {
            const newTeam = {
              teamId: crypto.randomUUID(),
              teamName: nameCheck.teamName,
              teamNameKey: nameCheck.teamNameKey,
              createdAt: now,
              lastActivityAt: now,
              loginCount: 1,
              activeMissionId: null,
              activeMissionState: null,
              missionProgress: createDefaultMissionProgress(),
              rpgState: createDefaultRpgState(),
              sessions: [],
              events: [],
            };
            appendTeamEvent(newTeam, 'TEAM_CREATED', { note: 'New team created.' });
            return newTeam;
          },
          onExistingTeam: (existing) => {
            existing.loginCount = (existing.loginCount || 1) + 1;
            existing.lastActivityAt = now;
            ensureTeamRpgState(existing);
            appendTeamEvent(existing, 'TEAM_RESUMED', { note: 'Team resumed saved progress.' });
          },
          startSession: (targetTeam) => startNewTeamSession(targetTeam, now),
        });

        setSessionCookie(res, req, signedToken);
        return sendJson(res, isNewTeam ? 201 : 200, {
          ok: true,
          isNewTeam,
          team: deriveOwnTeamSummary(team, currentSession.sessionId),
          session: currentSession,
          previousSession,
          missionProgress: team.missionProgress,
          rpgState: ensureTeamRpgState(team),
        });
      }

      // Current team's own saved progress & session info (never lists other teams)
      if (pathname === '/api/team/me' && method === 'GET') {
        return await runAuthTx(req, res, async (auth, team) => {
          const summary = deriveOwnTeamSummary(team, auth.sessionId);
          return {
            status: 200,
            body: {
              ok: true,
              team: summary,
              session: summary.currentSession,
              previousSession: summary.previousSession,
              missionProgress: team.missionProgress,
              rpgState: ensureTeamRpgState(team),
            },
          };
        });
      }

      // Heartbeat
      if (pathname === '/api/team/session/heartbeat' && method === 'POST') {
        return await runAuthTx(req, res, async (auth, team, tx) => {
          const now = Date.now();
          touchActiveSession(team, auth.sessionId, now);
          tx.touchSession(auth.key, now);
          return { status: 200, body: { ok: true, lastActivityAt: now } };
        });
      }

      // Explicit END SESSION
      if (pathname === '/api/team/session/end' && method === 'POST') {
        return await runAuthTx(req, res, async (auth, team, tx) => {
          const now = Date.now();
          const s = getTeamSessionRecord(team, auth.sessionId);
          let endedSession = null;
          if (s && s.status === 'active') {
            s.endedAt = now;
            s.lastActivityAt = now;
            s.durationMs = Math.max(0, now - s.startedAt);
            s.status = 'ended';
            endedSession = { ...s };
          }
          team.lastActivityAt = now;
          team.activeMissionId = null;
          team.activeMissionState = null;
          appendTeamEvent(team, 'SESSION_ENDED', { note: 'Team explicitly ended session.' });
          tx.endSession(auth.key, now);
          return { status: 200, clearCookie: true, body: { ok: true, session: endedSession } };
        });
      }

      // Best-effort unload / disconnect handler
      if (pathname === '/api/team/session/interrupt' && method === 'POST') {
        const auth = await getAuthSession(req);
        if (!auth) return sendJson(res, 200, { ok: true, ignored: true });
        const txResult = await store.withTeamTransaction(
          auth.teamId,
          async (team, tx) => {
            const now = Date.now();
            const s = getTeamSessionRecord(team, auth.sessionId);
            if (s && s.status === 'active') {
              s.lastActivityAt = now;
              s.endedAt = null;
              s.durationMs = null;
              s.status = 'interrupted';
            }
            team.lastActivityAt = now;
            appendTeamEvent(team, 'SESSION_INTERRUPTED', { note: 'Browser closed or connection interrupted.' });
            tx.interruptSession(auth.key, now);
          },
          { requireActiveSessionTokenHash: auth.key }
        );
        if (!txResult.found) return sendJson(res, 200, { ok: true, ignored: true });
        return sendJson(res, 200, { ok: true, status: 'interrupted' });
      }

      // Authoritative boss-defeat / mission-completion endpoint
      if (pathname === '/api/team/mission/complete' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const missionId = String(body.missionId || '');
          const mission = CAMPAIGN_MISSIONS.find((m) => m.id === missionId);
          if (!mission) return { status: 400, body: { error: 'Invalid mission ID.' } };

          const mp = team.missionProgress;
          if (!isMissionPlayableOnServer(mp, missionId)) {
            return {
              status: 403,
              body: {
                error: `${mission.label} is locked. Defeat the previous boss and pass its Python challenge first.`,
                code: 'MISSION_LOCKED',
              },
            };
          }

          const now = Date.now();
          mp.statusById[missionId] = MissionStatus.COMPLETED;
          mp.bossDefeatedById[missionId] = true;
          team.activeMissionId = missionId;
          team.activeMissionState = MissionStatus.COMPLETED;
          touchActiveSession(team, auth.sessionId, now);
          appendTeamEvent(team, 'BOSS_DEFEATED', {
            missionId,
            note: `${mission.label} boss defeated; awaiting Python challenge validation.`,
          });
          tx.touchSession(auth.key, now);
          return {
            status: 200,
            body: {
              ok: true,
              missionProgress: mp,
              summary: deriveOwnTeamSummary(team, auth.sessionId),
            },
          };
        });
      }

      // Authoritative server-side Python challenge validation
      if (pathname === '/api/team/challenge/submit' && method === 'POST') {
        const chalLimit = await checkRateLimit(req, 'challenge', 40);
        if (!chalLimit.ok) {
          res.setHeader('Retry-After', String(chalLimit.retryAfterSec));
          return sendJson(res, 429, { error: 'Too many code submissions. Please wait a moment.' });
        }
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const missionId = String(body.missionId || '');
          const mission = CAMPAIGN_MISSIONS.find((m) => m.id === missionId);
          if (!mission) return { status: 400, body: { error: 'Invalid mission ID.' } };
          if (typeof body.code !== 'string' || body.code.length > MAX_CODE_BYTES) {
            return { status: 400, body: { error: 'Invalid Python submission.' } };
          }

          const mp = team.missionProgress;
          if (!isMissionPlayableOnServer(mp, missionId)) {
            return { status: 403, body: { error: `${mission.label} is locked.`, code: 'MISSION_LOCKED' } };
          }
          if (!mp.bossDefeatedById[missionId]) {
            return {
              status: 403,
              body: {
                error: `Defeat the ${mission.label} boss before submitting its Python challenge.`,
                code: 'BOSS_NOT_DEFEATED',
              },
            };
          }
          if (missionId === 'mission-05' && !hasAllCanonicalFragments(mp)) {
            return {
              status: 403,
              body: {
                error: 'All four canonical code fragments are required before attempting the Final Code Assembly Challenge.',
                code: 'MISSING_FRAGMENTS',
              },
            };
          }

          const challenge = getMissionPythonChallenge(missionId);
          if (!challenge || !Array.isArray(challenge.testCases) || challenge.testCases.length === 0) {
            return { status: 503, body: { error: 'Challenge is not configured on the server.' } };
          }

          const result = runChallengeSubmission(challenge, body.code);
          result.engine = 'ServerPythonSandbox';

          const now = Date.now();
          let fragment = null;
          let rewardNewlyGranted = false;
          if (result.allPassed && result.passedCount === result.totalCount && result.totalCount > 0) {
            mp.challengePassedById[missionId] = true;
            const canon = MISSION_CODE_FRAGMENTS[missionId];
            if (mission.hasRewardHook && canon) {
              if (!isValidFragmentPayload(missionId, mp.fragmentsById[missionId])) {
                mp.fragmentsById[missionId] = canon.code;
                mp.rewardRecords[missionId] = {
                  missionId,
                  fragmentId: canon.id,
                  name: canon.name,
                  payload: canon.code,
                  challengeId: challenge.id,
                  engine: 'ServerPythonSandbox',
                  grantedAt: now,
                };
                rewardNewlyGranted = true;
              }
              fragment = mp.fragmentsById[missionId];
            }
            if (mission.nextMissionId) {
              mp.portalUnlockedById[missionId] = true;
              if (mp.statusById[mission.nextMissionId] === MissionStatus.LOCKED) {
                mp.statusById[mission.nextMissionId] = MissionStatus.AVAILABLE;
              }
            }
            appendTeamEvent(team, 'CHALLENGE_PASSED', {
              missionId,
              note: rewardNewlyGranted
                ? `Passed server validation; awarded ${canon.name}.`
                : missionId === 'mission-05'
                  ? 'Passed Final Code Assembly server validation.'
                  : 'Challenge re-verified on server.',
            });
          } else {
            appendTeamEvent(team, 'CHALLENGE_FAILED', {
              missionId,
              note: `Server validation failed (${result.passedCount}/${result.totalCount}).`,
            });
          }

          touchActiveSession(team, auth.sessionId, now);
          tx.touchSession(auth.key, now);
          return {
            status: 200,
            body: {
              ok: true,
              result,
              fragment,
              rewardNewlyGranted,
              missionProgress: mp,
              summary: deriveOwnTeamSummary(team, auth.sessionId),
            },
          };
        });
      }

      // Authoritative mission completion RPG reward claim
      if (pathname === '/api/team/economy/reward' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const missionId = String(body.missionId || '');
          const mission = CAMPAIGN_MISSIONS.find((m) => m.id === missionId);
          if (!mission) return { status: 400, body: { error: 'Invalid mission ID.' } };

          const mp = team.missionProgress;
          if (!mp.bossDefeatedById?.[missionId]) {
            return {
              status: 403,
              body: { error: `${mission.label} boss has not been defeated.`, code: 'BOSS_NOT_DEFEATED' },
            };
          }
          if (!mp.challengePassedById?.[missionId]) {
            return {
              status: 403,
              body: {
                error: `Pass the ${mission.label} Python challenge before claiming mission rewards.`,
                code: 'CHALLENGE_NOT_PASSED',
              },
            };
          }

          const { alreadyClaimed, reward } = applyServerMissionReward(team, missionId);
          if (!alreadyClaimed && reward) {
            appendTeamEvent(team, 'MISSION_REWARD_CLAIMED', {
              missionId,
              note: `Claimed ${reward.coins} coins, ${reward.xp} XP, ${reward.upgradePoints} pts.`,
            });
          }
          const now = Date.now();
          touchActiveSession(team, auth.sessionId, now);
          tx.touchSession(auth.key, now);
          return {
            status: 200,
            body: { ok: true, alreadyClaimed, reward, rpgState: ensureTeamRpgState(team) },
          };
        });
      }

      // Strictly locked-down RPG economy sync
      if (pathname === '/api/team/economy/sync' && method === 'PUT') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const rs = ensureTeamRpgState(team);
          const forgedFields = detectForgedEconomyFields(rs, body);
          if (forgedFields.length > 0) {
            appendTeamEvent(team, 'FORGED_ECONOMY_BLOCKED', {
              note: `Rejected client economy mutation: ${forgedFields.slice(0, 4).join(', ')}`,
            });
            tx.markDirty();
            return {
              status: 403,
              body: {
                error:
                  'Forbidden: coins, XP, upgrade points, materials, consumables, equipment ownership/tiers, HP ranks, and reward history are server-authoritative and cannot be modified directly.',
                code: 'FORBIDDEN_ECONOMY_MUTATION',
                rejectedFields: forgedFields,
                rpgState: rs,
              },
            };
          }

          const eq = body.inventory?.equipped;
          if (eq && typeof eq === 'object') {
            if (eq.weapon === null) {
              rs.inventory.equipped.weapon = null;
            } else if (typeof eq.weapon === 'string' && rs.inventory.ownedWeapons[eq.weapon]) {
              rs.inventory.equipped.weapon = eq.weapon;
            }
            if (eq.armour === null) {
              rs.inventory.equipped.armour = null;
            } else if (typeof eq.armour === 'string' && rs.inventory.ownedArmour[eq.armour]) {
              rs.inventory.equipped.armour = eq.armour;
            }
            for (const slot of ['gloves', 'ring', 'necklace', 'accessory']) {
              if (eq[slot] === null) {
                rs.inventory.equipped[slot] = null;
              } else if (
                typeof eq[slot] === 'string' &&
                rs.inventory.ownedAccessories[eq[slot]] &&
                resolveAccessorySlotServer(eq[slot]) === slot
              ) {
                rs.inventory.equipped[slot] = eq[slot];
              }
            }
          }

          const hpMap = body.progression?.savedCurrentHp;
          if (hpMap && typeof hpMap === 'object') {
            for (const cid of ['male_ranger', 'female_ranger']) {
              if (!Object.prototype.hasOwnProperty.call(hpMap, cid)) continue;
              const val = hpMap[cid];
              if (val === null) {
                rs.progression.savedCurrentHp[cid] = null;
              } else if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
                const cap = getServerCharacterMaxHp(rs.progression, cid);
                rs.progression.savedCurrentHp[cid] = Math.min(cap, Math.round(val));
              }
            }
          }

          rs.initialized = true;
          rs.updatedAt = Date.now();
          touchActiveSession(team, auth.sessionId, rs.updatedAt);
          tx.touchSession(auth.key, rs.updatedAt);
          return { status: 200, body: { ok: true, rpgState: rs } };
        });
      }

      // World treasure chest claim
      if (pathname === '/api/team/economy/chest/claim' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const chestId = String(body.chestId || '');
          const chestDef = WORLD_CHEST_MAP[chestId];
          if (!chestDef) return { status: 400, body: { error: 'Unknown treasure chest ID.' } };
          const rs = ensureTeamRpgState(team);
          if (rs.inventory.claimedChestIds.includes(chestId)) {
            return { status: 200, body: { ok: true, alreadyClaimed: true, reward: null, rpgState: rs } };
          }
          rs.inventory.claimedChestIds.push(chestId);
          const reward = grantServerRewardBundle(rs.inventory, chestDef.reward);
          rs.initialized = true;
          rs.updatedAt = Date.now();
          touchActiveSession(team, auth.sessionId, rs.updatedAt);
          tx.touchSession(auth.key, rs.updatedAt);
          return { status: 200, body: { ok: true, alreadyClaimed: false, reward, rpgState: rs } };
        });
      }

      // Enemy defeat drop + XP
      if (pathname === '/api/team/economy/enemy/drop' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const missionId = String(body.missionId || '');
          if (!VALID_MISSION_IDS.has(missionId) || !isMissionPlayableOnServer(team.missionProgress, missionId)) {
            return { status: 403, body: { error: 'Mission is locked or invalid.', code: 'MISSION_LOCKED' } };
          }
          const enemyKey = String(body.enemyKey || '').trim().slice(0, 80);
          if (!enemyKey) return { status: 400, body: { error: 'enemyKey is required.' } };
          const rs = ensureTeamRpgState(team);
          const dedupKey = `${missionId}:${enemyKey}`;
          if (rs.awardedEnemyDropKeys.includes(dedupKey)) {
            return {
              status: 200,
              body: { ok: true, alreadyClaimed: true, xpGained: 0, reward: null, rpgState: rs },
            };
          }

          const rawArch = String(body.archetype || 'puglin');
          const archetype = ALLOWED_ENEMY_ARCHETYPES.has(rawArch) ? rawArch : 'puglin';
          const maxLv = MISSION_MAX_ENEMY_LEVEL[missionId] || 4;
          const level = Math.max(1, Math.min(maxLv, Math.round(Number(body.level) || 1)));
          const size = body.size === 'Large' ? 'Large' : 'Medium';
          const isBoss = Boolean(body.isBoss);
          const isEliteGuardian = Boolean(body.isEliteGuardian);

          if (isBoss) {
            if (rs.awardedBossDropMissionIds.includes(missionId)) {
              return {
                status: 200,
                body: { ok: true, alreadyClaimed: true, xpGained: 0, reward: null, rpgState: rs },
              };
            }
            rs.awardedBossDropMissionIds.push(missionId);
          }

          rs.awardedEnemyDropKeys.push(dedupKey);
          if (rs.awardedEnemyDropKeys.length > MAX_ENEMY_DROP_KEYS) {
            rs.awardedEnemyDropKeys = rs.awardedEnemyDropKeys.slice(-MAX_ENEMY_DROP_KEYS);
          }

          const xpAmt = getEnemyXpReward({ archetype, level, size, isBoss });
          const { xpGained } = addServerXp(rs.progression, xpAmt);
          const drop = getEnemyLootReward({ archetype, level, size, isBoss, isEliteGuardian });
          const reward = grantServerRewardBundle(rs.inventory, drop);
          rs.initialized = true;
          rs.updatedAt = Date.now();
          touchActiveSession(team, auth.sessionId, rs.updatedAt);
          tx.touchSession(auth.key, rs.updatedAt);
          return { status: 200, body: { ok: true, alreadyClaimed: false, xpGained, reward, rpgState: rs } };
        });
      }

      // Currency spend
      if (pathname === '/api/team/economy/coins/spend' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const amount = Math.round(Number(body.amount));
          if (!Number.isFinite(amount) || amount <= 0) {
            return { status: 400, body: { error: 'Invalid coin amount.' } };
          }
          const rs = ensureTeamRpgState(team);
          const idem = recordIdempotencyKey(rs, body.idempotencyKey);
          if (idem.duplicate) {
            return {
              status: 200,
              body: { ok: true, duplicate: true, spent: 0, balance: rs.inventory.coins, rpgState: rs },
            };
          }
          if ((rs.inventory.coins || 0) < amount) {
            return {
              status: 400,
              body: {
                error: `Insufficient gold coins (need ${amount}, have ${rs.inventory.coins || 0}).`,
                code: 'INSUFFICIENT_FUNDS',
                rpgState: rs,
              },
            };
          }
          rs.inventory.coins = Math.max(0, rs.inventory.coins - amount);
          rs.initialized = true;
          rs.updatedAt = Date.now();
          touchActiveSession(team, auth.sessionId, rs.updatedAt);
          tx.touchSession(auth.key, rs.updatedAt);
          return { status: 200, body: { ok: true, spent: amount, balance: rs.inventory.coins, rpgState: rs } };
        });
      }

      // Material consumption
      if (pathname === '/api/team/economy/materials/consume' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const mats = body.materials;
          if (!mats || typeof mats !== 'object') {
            return { status: 400, body: { error: 'Invalid materials payload.' } };
          }
          const rs = ensureTeamRpgState(team);
          const idem = recordIdempotencyKey(rs, body.idempotencyKey);
          if (idem.duplicate) {
            return { status: 200, body: { ok: true, duplicate: true, consumed: {}, rpgState: rs } };
          }
          const entries = [];
          for (const [mId, rawQty] of Object.entries(mats)) {
            if (!RPG_MATERIALS_CATALOG[mId]) {
              return { status: 400, body: { error: `Unknown material: ${mId}` } };
            }
            const qty = Math.round(Number(rawQty));
            if (!Number.isFinite(qty) || qty < 0) {
              return { status: 400, body: { error: `Invalid quantity for ${mId}` } };
            }
            if (qty === 0) continue;
            if ((rs.inventory.materials[mId] || 0) < qty) {
              return {
                status: 400,
                body: {
                  error: `Insufficient ${RPG_MATERIALS_CATALOG[mId].name}.`,
                  code: 'INSUFFICIENT_MATERIALS',
                  rpgState: rs,
                },
              };
            }
            entries.push([mId, qty]);
          }
          const consumed = {};
          for (const [mId, qty] of entries) {
            rs.inventory.materials[mId] = Math.max(0, (rs.inventory.materials[mId] || 0) - qty);
            consumed[mId] = qty;
          }
          rs.initialized = true;
          rs.updatedAt = Date.now();
          touchActiveSession(team, auth.sessionId, rs.updatedAt);
          tx.touchSession(auth.key, rs.updatedAt);
          return { status: 200, body: { ok: true, consumed, rpgState: rs } };
        });
      }

      // Consumable usage
      if (pathname === '/api/team/economy/consumable/use' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const consumableId = String(body.consumableId || '');
          const spec = RPG_CONSUMABLES_CATALOG[consumableId];
          if (!spec) return { status: 400, body: { error: 'Unknown consumable ID.' } };

          const rs = ensureTeamRpgState(team);
          const idem = recordIdempotencyKey(rs, body.idempotencyKey);
          if (idem.duplicate) {
            return {
              status: 200,
              body: {
                ok: true,
                duplicate: true,
                consumableId,
                remaining: rs.inventory.consumables[consumableId] || 0,
                rpgState: rs,
              },
            };
          }
          const have = Math.max(0, Math.round(Number(rs.inventory.consumables[consumableId]) || 0));
          if (have <= 0) {
            return {
              status: 400,
              body: { error: 'No consumable remaining.', code: 'INSUFFICIENT_CONSUMABLES', rpgState: rs },
            };
          }
          rs.inventory.consumables[consumableId] = have - 1;
          rs.initialized = true;
          rs.updatedAt = Date.now();
          touchActiveSession(team, auth.sessionId, rs.updatedAt);
          tx.touchSession(auth.key, rs.updatedAt);
          return { status: 200, body: { ok: true, consumableId, remaining: have - 1, rpgState: rs } };
        });
      }

      // Equip / unequip
      if (pathname === '/api/team/economy/equip' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const { category, itemId, action } = body;
          const rs = ensureTeamRpgState(team);
          const isUnequip = action === 'unequip';
          if (category === 'weapons') {
            if (isUnequip) {
              rs.inventory.equipped.weapon = null;
            } else {
              if (!rs.inventory.ownedWeapons[itemId]) {
                return { status: 403, body: { error: 'Weapon not owned on server.', code: 'ITEM_NOT_OWNED' } };
              }
              rs.inventory.equipped.weapon = itemId;
            }
          } else if (category === 'armour') {
            if (isUnequip) {
              rs.inventory.equipped.armour = null;
            } else {
              if (!rs.inventory.ownedArmour[itemId]) {
                return { status: 403, body: { error: 'Armour not owned on server.', code: 'ITEM_NOT_OWNED' } };
              }
              rs.inventory.equipped.armour = itemId;
            }
          } else if (category === 'accessories') {
            const slot = resolveAccessorySlotServer(itemId);
            if (!slot) return { status: 400, body: { error: 'Unknown accessory.' } };
            if (isUnequip) {
              rs.inventory.equipped[slot] = null;
            } else {
              if (!rs.inventory.ownedAccessories[itemId]) {
                return { status: 403, body: { error: 'Accessory not owned on server.', code: 'ITEM_NOT_OWNED' } };
              }
              rs.inventory.equipped[slot] = itemId;
            }
          } else {
            return { status: 400, body: { error: 'Invalid equipment category.' } };
          }
          rs.initialized = true;
          rs.updatedAt = Date.now();
          touchActiveSession(team, auth.sessionId, rs.updatedAt);
          tx.touchSession(auth.key, rs.updatedAt);
          return { status: 200, body: { ok: true, rpgState: rs } };
        });
      }

      // Equipment evolution Python challenge validation
      if (pathname === '/api/team/economy/equipment/challenge/submit' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const itemId = String(body.itemId || '');
          const challengeId = String(body.challengeId || '');
          if (typeof body.code !== 'string' || body.code.length > MAX_CODE_BYTES) {
            return { status: 400, body: { error: 'Invalid Python submission.' } };
          }
          const rs = ensureTeamRpgState(team);
          const isWeapon = Boolean(RPG_WEAPONS_CATALOG[itemId]);
          const isArmour = Boolean(RPG_ARMOUR_CATALOG[itemId]);
          if (!isWeapon && !isArmour) return { status: 400, body: { error: 'Invalid equipment item ID.' } };
          const catalog = isWeapon ? RPG_WEAPONS_CATALOG[itemId] : RPG_ARMOUR_CATALOG[itemId];
          const ownedEntry = isWeapon ? rs.inventory.ownedWeapons[itemId] : rs.inventory.ownedArmour[itemId];
          if (!ownedEntry) return { status: 403, body: { error: 'Item not owned on server.' } };
          const nextSpec = ownedEntry.tier < catalog.maxTier ? catalog.tiers[ownedEntry.tier] : null;
          if (!nextSpec || nextSpec.challengeId !== challengeId) {
            return { status: 400, body: { error: 'Challenge does not match next upgrade tier.' } };
          }
          const chal = PYTHON_UPGRADE_CHALLENGES[challengeId];
          if (!isUpgradeChallengeConfigured(chal)) {
            return { status: 503, body: { error: 'Upgrade challenge is not configured on the server.' } };
          }
          const result = runChallengeSubmission(chal, body.code);
          result.engine = 'ServerPythonSandbox';
          if (result.allPassed && result.passedCount === result.totalCount && result.totalCount > 0) {
            if (!rs.inventory.completedUpgradeChallenges.includes(challengeId)) {
              rs.inventory.completedUpgradeChallenges.push(challengeId);
            }
            rs.initialized = true;
            rs.updatedAt = Date.now();
            touchActiveSession(team, auth.sessionId, rs.updatedAt);
            tx.touchSession(auth.key, rs.updatedAt);
          }
          return { status: 200, body: { ok: true, result, rpgState: rs } };
        });
      }

      // Equipment evolution transaction (atomic via store transaction)
      if (pathname === '/api/team/economy/equipment/evolve' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const itemId = String(body.itemId || '');
          const expectedNextTier =
            body.expectedNextTier !== undefined && body.expectedNextTier !== null
              ? Math.round(Number(body.expectedNextTier))
              : null;

          const rs = ensureTeamRpgState(team);
          const isWeapon = Boolean(RPG_WEAPONS_CATALOG[itemId]);
          const isArmour = Boolean(RPG_ARMOUR_CATALOG[itemId]);
          if (!isWeapon && !isArmour) return { status: 400, body: { error: 'Invalid equipment item ID.' } };
          const catalog = isWeapon ? RPG_WEAPONS_CATALOG[itemId] : RPG_ARMOUR_CATALOG[itemId];
          const ownedEntry = isWeapon ? rs.inventory.ownedWeapons[itemId] : rs.inventory.ownedArmour[itemId];
          if (!ownedEntry) return { status: 403, body: { error: 'Item not owned on server.' } };
          const nextSpec = ownedEntry.tier < catalog.maxTier ? catalog.tiers[ownedEntry.tier] : null;
          if (!nextSpec) return { status: 400, body: { error: 'Item is already at max tier.' } };
          if (expectedNextTier !== null && expectedNextTier !== nextSpec.tier) {
            return {
              status: 409,
              body: { error: 'Upgrade already applied or tier mismatch.', code: 'TIER_MISMATCH', rpgState: rs },
            };
          }
          const chal = nextSpec.challengeId ? PYTHON_UPGRADE_CHALLENGES[nextSpec.challengeId] : null;
          if (!isUpgradeChallengeConfigured(chal)) {
            return { status: 503, body: { error: 'Upgrade Python challenge not configured yet.' } };
          }
          if (!rs.inventory.completedUpgradeChallenges.includes(nextSpec.challengeId)) {
            return {
              status: 403,
              body: { error: 'Complete the server-verified Python challenge first.', code: 'CHALLENGE_NOT_PASSED', rpgState: rs },
            };
          }

          const reqCoins = Math.max(0, Math.round(nextSpec.upgradeCost?.coins || 0));
          const reqMats = nextSpec.upgradeCost?.materials || {};
          if ((rs.inventory.coins || 0) < reqCoins) {
            return { status: 400, body: { error: 'Insufficient gold coins.', code: 'INSUFFICIENT_FUNDS', rpgState: rs } };
          }
          for (const [mId, needed] of Object.entries(reqMats)) {
            if (needed > 0 && (rs.inventory.materials[mId] || 0) < needed) {
              return { status: 400, body: { error: 'Insufficient evolution materials.', code: 'INSUFFICIENT_MATERIALS', rpgState: rs } };
            }
          }

          rs.inventory.coins = Math.max(0, rs.inventory.coins - reqCoins);
          for (const [mId, needed] of Object.entries(reqMats)) {
            if (needed > 0) {
              rs.inventory.materials[mId] = Math.max(0, (rs.inventory.materials[mId] || 0) - Math.round(needed));
            }
          }
          ownedEntry.tier = nextSpec.tier;
          rs.initialized = true;
          rs.updatedAt = Date.now();
          touchActiveSession(team, auth.sessionId, rs.updatedAt);
          tx.touchSession(auth.key, rs.updatedAt);

          return {
            status: 200,
            body: {
              ok: true,
              itemId,
              newTier: nextSpec.tier,
              coinsSpent: reqCoins,
              materialsSpent: { ...reqMats },
              rpgState: rs,
            },
          };
        });
      }

      // HP upgrade Python challenge validation
      if (pathname === '/api/team/economy/hp/challenge/submit' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const characterId = String(body.characterId || '');
          if (characterId !== 'male_ranger' && characterId !== 'female_ranger') {
            return { status: 400, body: { error: 'Invalid characterId.' } };
          }
          if (typeof body.code !== 'string' || body.code.length > MAX_CODE_BYTES) {
            return { status: 400, body: { error: 'Invalid Python submission.' } };
          }
          const rs = ensureTeamRpgState(team);
          const curRank = Math.max(0, Math.round(Number(rs.progression.hpUpgrades[characterId]) || 0));
          if (curRank >= CHARACTER_HP_UPGRADE_CONFIG.maxRank) {
            return { status: 400, body: { error: 'Character already at 400 / 400 MAX HP.' } };
          }
          const nextRank = curRank + 1;
          const chal = getHpUpgradeChallenge(characterId, nextRank);
          if (!isUpgradeChallengeConfigured(chal)) {
            return { status: 503, body: { error: 'HP Python challenge not configured on server.' } };
          }
          const result = runChallengeSubmission(chal, body.code);
          result.engine = 'ServerPythonSandbox';
          if (result.allPassed && result.passedCount === result.totalCount && result.totalCount > 0) {
            rs.progression.validatedHpRank[characterId] = nextRank;
            rs.initialized = true;
            rs.updatedAt = Date.now();
            touchActiveSession(team, auth.sessionId, rs.updatedAt);
            tx.touchSession(auth.key, rs.updatedAt);
          }
          return { status: 200, body: { ok: true, result, rpgState: rs } };
        });
      }

      // Character HP upgrade
      if (pathname === '/api/team/economy/hp/upgrade' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const characterId = String(body.characterId || '');
          if (characterId !== 'male_ranger' && characterId !== 'female_ranger') {
            return { status: 400, body: { error: 'Invalid characterId.' } };
          }
          const rs = ensureTeamRpgState(team);
          const curRank = Math.max(0, Math.round(Number(rs.progression.hpUpgrades[characterId]) || 0));
          const curMaxHp = getServerCharacterMaxHp(rs.progression, characterId);
          if (curRank >= CHARACTER_HP_UPGRADE_CONFIG.maxRank || curMaxHp >= CHARACTER_HP_UPGRADE_CONFIG.capMaxHp) {
            return { status: 400, body: { error: 'Character already reached 400 / 400 MAX HP.', rpgState: rs } };
          }
          const nextRank = curRank + 1;
          if (body.expectedNextRank !== undefined && Math.round(Number(body.expectedNextRank)) !== nextRank) {
            return { status: 409, body: { error: 'HP upgrade already applied.', code: 'RANK_MISMATCH', rpgState: rs } };
          }
          if (rs.progression.validatedHpRank[characterId] !== nextRank) {
            return {
              status: 403,
              body: { error: 'Complete server-verified Python HP challenge first.', code: 'CHALLENGE_NOT_PASSED', rpgState: rs },
            };
          }
          const cost = CHARACTER_HP_UPGRADE_CONFIG.pointCost;
          if ((rs.progression.upgradePoints || 0) < cost) {
            return { status: 400, body: { error: 'Insufficient upgrade points.', code: 'INSUFFICIENT_POINTS', rpgState: rs } };
          }
          const gain = Math.min(CHARACTER_HP_UPGRADE_CONFIG.hpIncrementPerUpgrade, CHARACTER_HP_UPGRADE_CONFIG.capMaxHp - curMaxHp);
          const newMaxHp = Math.min(CHARACTER_HP_UPGRADE_CONFIG.capMaxHp, curMaxHp + gain);
          rs.progression.upgradePoints = Math.max(0, rs.progression.upgradePoints - cost);
          rs.progression.hpUpgrades[characterId] = nextRank;
          rs.progression.validatedHpRank[characterId] = null;
          if (typeof rs.progression.savedCurrentHp[characterId] === 'number' && rs.progression.savedCurrentHp[characterId] > 0) {
            rs.progression.savedCurrentHp[characterId] = Math.min(newMaxHp, rs.progression.savedCurrentHp[characterId] + gain);
          }
          rs.initialized = true;
          rs.updatedAt = Date.now();
          touchActiveSession(team, auth.sessionId, rs.updatedAt);
          tx.touchSession(auth.key, rs.updatedAt);
          return {
            status: 200,
            body: { ok: true, characterId, previousMaxHp: curMaxHp, newMaxHp, gain, pointCost: cost, rpgState: rs },
          };
        });
      }

      // Skill-track upgrade
      if (pathname === '/api/team/economy/skill/upgrade' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const { track, upgradeId } = body;
          if (track !== 'sword' && track !== 'magic') {
            return { status: 400, body: { error: 'Invalid upgrade track.' } };
          }
          const defs = track === 'sword' ? RUSHER_UPGRADE_DEFS : MAGE_UPGRADE_DEFS;
          const spec = defs.find((d) => d.id === upgradeId);
          if (!spec) return { status: 400, body: { error: 'Unknown upgrade ID.' } };

          const rs = ensureTeamRpgState(team);
          const map = track === 'sword' ? rs.progression.swordUpgrades : rs.progression.magicUpgrades;
          const curRank = Math.max(0, Math.round(Number(map[upgradeId]) || 0));
          if ((rs.progression.upgradePoints || 0) < 1) {
            return { status: 400, body: { error: 'Insufficient upgrade points.', code: 'INSUFFICIENT_POINTS', rpgState: rs } };
          }
          if ((rs.progression.level || 1) < spec.minLevel || curRank >= spec.maxRank) {
            return { status: 400, body: { error: 'Upgrade locked or already at max rank.', rpgState: rs } };
          }
          rs.progression.upgradePoints = Math.max(0, rs.progression.upgradePoints - 1);
          map[upgradeId] = curRank + 1;
          rs.initialized = true;
          rs.updatedAt = Date.now();
          touchActiveSession(team, auth.sessionId, rs.updatedAt);
          tx.touchSession(auth.key, rs.updatedAt);
          return { status: 200, body: { ok: true, track, upgradeId, newRank: curRank + 1, rpgState: rs } };
        });
      }

      // Portal entry record
      if (pathname === '/api/team/portal/enter' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const missionId = String(body.missionId || '');
          const mp = team.missionProgress;
          if (!mp.portalUnlockedById?.[missionId]) {
            return {
              status: 403,
              body: { error: 'Exit portal is locked until the Python challenge is passed on the server.', code: 'PORTAL_LOCKED' },
            };
          }
          const now = Date.now();
          mp.nextMissionEnteredById[missionId] = true;
          touchActiveSession(team, auth.sessionId, now);
          appendTeamEvent(team, 'PORTAL_ENTERED', { missionId, note: 'Entered unlocked exit portal.' });
          tx.touchSession(auth.key, now);
          return { status: 200, body: { ok: true, missionProgress: mp, summary: deriveOwnTeamSummary(team, auth.sessionId) } };
        });
      }

      // Final campaign completion
      if (pathname === '/api/team/campaign/complete' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const mp = team.missionProgress;
          if (
            !mp.bossDefeatedById['mission-05'] ||
            !hasAllCanonicalFragments(mp) ||
            !mp.challengePassedById['mission-05']
          ) {
            return {
              status: 403,
              body: {
                error: 'Campaign completion requires Malakor defeated, all 4 fragments, and server-verified Final Assembly pass.',
                code: 'VICTORY_GATE_LOCKED',
              },
            };
          }
          const now = Date.now();
          mp.campaignCompleted = true;
          touchActiveSession(team, auth.sessionId, now);
          appendTeamEvent(team, 'CAMPAIGN_COMPLETED', { missionId: 'mission-05', note: 'THE LAST SYSTEM restored.' });
          tx.touchSession(auth.key, now);
          return { status: 200, body: { ok: true, missionProgress: mp, summary: deriveOwnTeamSummary(team, auth.sessionId) } };
        });
      }

      // Locked-down general progress endpoint
      if (pathname === '/api/team/progress' && method === 'PUT') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          const mp = team.missionProgress;
          const forgedFields = detectForgedProgressFields(mp, body.missionProgress);
          if (forgedFields.length > 0) {
            appendTeamEvent(team, 'FORGED_PROGRESS_BLOCKED', {
              note: `Rejected client mutation: ${forgedFields.slice(0, 4).join(', ')}`,
            });
            tx.markDirty();
            return {
              status: 403,
              body: {
                error:
                  'Forbidden: mission completions, Python challenge passes, fragments, portal unlocks, and campaign victory must be validated through their authoritative server endpoints.',
                code: 'FORBIDDEN_PROGRESS_MUTATION',
                rejectedFields: forgedFields,
              },
            };
          }

          if (body.activeMissionId === null) {
            team.activeMissionId = null;
            team.activeMissionState = null;
          } else if (typeof body.activeMissionId === 'string') {
            if (!VALID_MISSION_IDS.has(body.activeMissionId) || !isMissionPlayableOnServer(mp, body.activeMissionId)) {
              return {
                status: 403,
                body: { error: 'Forbidden: cannot set activeMissionId to a locked or invalid mission.', code: 'MISSION_LOCKED' },
              };
            }
            team.activeMissionId = body.activeMissionId;
            team.activeMissionState =
              body.activeMissionState === MissionStatus.FAILED ? MissionStatus.FAILED : MissionStatus.ACTIVE;
          }

          if (body.missionProgress?.nextMissionEnteredById) {
            for (const [mid, val] of Object.entries(body.missionProgress.nextMissionEnteredById)) {
              if (val === true && mp.portalUnlockedById?.[mid]) {
                mp.nextMissionEnteredById[mid] = true;
              }
            }
          }

          const now = Date.now();
          touchActiveSession(team, auth.sessionId, now);
          tx.touchSession(auth.key, now);
          return { status: 200, body: { ok: true, missionProgress: mp, summary: deriveOwnTeamSummary(team, auth.sessionId) } };
        });
      }

      // Allowlisted telemetry events
      if (pathname === '/api/team/event' && method === 'POST') {
        const body = await readJsonBody(req);
        return await runAuthTx(req, res, async (auth, team, tx) => {
          if (rejectForgedTeamId(body, auth, res)) return null;
          if (!ALLOWED_EVENT_TYPES.has(body.type)) {
            return { status: 400, body: { error: 'Unsupported event type.' } };
          }
          const mp = team.missionProgress;
          if (body.activeMissionId === null) {
            team.activeMissionId = null;
            team.activeMissionState = null;
          } else if (typeof body.activeMissionId === 'string') {
            if (!VALID_MISSION_IDS.has(body.activeMissionId) || !isMissionPlayableOnServer(mp, body.activeMissionId)) {
              return {
                status: 403,
                body: { error: 'Cannot log active state for a locked or invalid mission.', code: 'MISSION_LOCKED' },
              };
            }
            team.activeMissionId = body.activeMissionId;
            team.activeMissionState =
              body.activeMissionState === MissionStatus.FAILED
                ? MissionStatus.FAILED
                : body.activeMissionState === MissionStatus.COMPLETED && mp.bossDefeatedById[body.activeMissionId]
                  ? MissionStatus.COMPLETED
                  : MissionStatus.ACTIVE;
          }
          const now = Date.now();
          appendTeamEvent(team, body.type, {
            missionId: VALID_MISSION_IDS.has(body.missionId) ? body.missionId : null,
            note: body.note,
          });
          touchActiveSession(team, auth.sessionId, now);
          tx.touchSession(auth.key, now);
          return { status: 200, body: { ok: true, lastActivityAt: team.lastActivityAt } };
        });
      }

      return sendJson(res, 404, { error: 'Endpoint not found.' });
    } catch (err) {
      if (err?.message === 'PAYLOAD_TOO_LARGE') {
        return sendJson(res, 413, { error: 'Request payload too large.' });
      }
      if (err?.message === 'INVALID_JSON') {
        return sendJson(res, 400, { error: 'Invalid JSON request body.' });
      }
      if (store.isTransientError(err)) {
        res.setHeader('Retry-After', '2');
        console.error('[server] Transient database error:', err?.code || 'DB_TRANSIENT');
        return sendJson(res, 503, {
          error: 'Database temporarily unavailable. Please retry in a moment.',
          code: 'DATABASE_UNAVAILABLE',
          retryable: true,
        });
      }
      console.error('[server] Request error:', err?.message || 'Unknown error');
      return sendJson(res, 500, { error: 'Internal server error.' });
    }
  }

  return { handleRequest, store, mode: store.mode };
}
