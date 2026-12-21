/**
 * Client for THE LAST SYSTEM team-name-only backend API (`/api/team/*`).
 * Uses HttpOnly session cookies issued by the server; no passwords or admin APIs exist.
 * Defaults to same-origin relative `/api/*` paths (local dev, Windows release, and proxy rewrites).
 * Optional `VITE_API_BASE_URL` allows pointing at a separate HTTPS backend origin when needed.
 */
const API_BASE_URL = String(import.meta?.env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');

function apiUrl(path) {
  return API_BASE_URL ? `${API_BASE_URL}${path}` : path;
}

async function requestJson(url, options = {}) {
  const res = await fetch(apiUrl(url), {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const TeamApiClient = {
  getHealth() {
    return requestJson('/api/health', { method: 'GET' });
  },

  getTeamSession() {
    return requestJson('/api/team/me', { method: 'GET' });
  },

  enterTeam(teamName) {
    return requestJson('/api/team/enter', {
      method: 'POST',
      body: JSON.stringify({ teamName }),
    });
  },

  heartbeatSession() {
    return requestJson('/api/team/session/heartbeat', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  /**
   * Best-effort pagehide activity beacon.
   * Updates lastActivityAt WITHOUT interrupting the active session so normal
   * browser reloads, bfcache transitions, and tab switches preserve login state.
   */
  heartbeatSessionBeacon() {
    try {
      if (typeof navigator?.sendBeacon === 'function') {
        const blob = new Blob([JSON.stringify({})], { type: 'application/json' });
        return navigator.sendBeacon(apiUrl('/api/team/session/heartbeat'), blob);
      }
    } catch {
      // Ignore pagehide beacon failures
    }
    return false;
  },

  endSession() {
    return requestJson('/api/team/session/end', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  /**
   * Best-effort tab-close / navigation interrupt beacon.
   * Marks the session interrupted server-side without fabricating an exact end time.
   */
  interruptSessionBeacon() {
    try {
      if (typeof navigator?.sendBeacon === 'function') {
        const blob = new Blob([JSON.stringify({})], { type: 'application/json' });
        return navigator.sendBeacon(apiUrl('/api/team/session/interrupt'), blob);
      }
    } catch {
      // Ignore unload beacon failures
    }
    return false;
  },

  saveTeamProgress({ missionProgress, activeMissionId, activeMissionState }) {
    return requestJson('/api/team/progress', {
      method: 'PUT',
      body: JSON.stringify({
        missionProgress,
        activeMissionId,
        activeMissionState,
      }),
    });
  },

  completeMission(missionId) {
    return requestJson('/api/team/mission/complete', {
      method: 'POST',
      body: JSON.stringify({ missionId }),
    });
  },

  submitChallenge({ missionId, code }) {
    return requestJson('/api/team/challenge/submit', {
      method: 'POST',
      body: JSON.stringify({ missionId, code }),
    });
  },

  enterPortal(missionId) {
    return requestJson('/api/team/portal/enter', {
      method: 'POST',
      body: JSON.stringify({ missionId }),
    });
  },

  completeCampaign() {
    return requestJson('/api/team/campaign/complete', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  claimMissionReward(missionId) {
    return requestJson('/api/team/economy/reward', {
      method: 'POST',
      body: JSON.stringify({ missionId }),
    });
  },

  claimChest(chestId) {
    return requestJson('/api/team/economy/chest/claim', {
      method: 'POST',
      body: JSON.stringify({ chestId }),
    });
  },

  claimEnemyDrop({ missionId, enemyKey, archetype, level, size, isEliteGuardian, isBoss }) {
    return requestJson('/api/team/economy/enemy/drop', {
      method: 'POST',
      body: JSON.stringify({
        missionId,
        enemyKey,
        archetype,
        level,
        size,
        isEliteGuardian,
        isBoss,
      }),
    });
  },

  spendCoins({ amount, idempotencyKey }) {
    return requestJson('/api/team/economy/coins/spend', {
      method: 'POST',
      body: JSON.stringify({ amount, idempotencyKey }),
    });
  },

  consumeMaterials({ materials, idempotencyKey }) {
    return requestJson('/api/team/economy/materials/consume', {
      method: 'POST',
      body: JSON.stringify({ materials, idempotencyKey }),
    });
  },

  useConsumable({ consumableId, idempotencyKey }) {
    return requestJson('/api/team/economy/consumable/use', {
      method: 'POST',
      body: JSON.stringify({ consumableId, idempotencyKey }),
    });
  },

  setEquipped({ category, itemId, action = 'equip' }) {
    return requestJson('/api/team/economy/equip', {
      method: 'POST',
      body: JSON.stringify({ category, itemId, action }),
    });
  },

  submitEvolutionChallenge({ itemId, challengeId, code }) {
    return requestJson('/api/team/economy/equipment/challenge/submit', {
      method: 'POST',
      body: JSON.stringify({ itemId, challengeId, code }),
    });
  },

  confirmEquipmentEvolution({ itemId, expectedNextTier }) {
    return requestJson('/api/team/economy/equipment/evolve', {
      method: 'POST',
      body: JSON.stringify({ itemId, expectedNextTier }),
    });
  },

  submitHpChallenge({ characterId, code }) {
    return requestJson('/api/team/economy/hp/challenge/submit', {
      method: 'POST',
      body: JSON.stringify({ characterId, code }),
    });
  },

  confirmHpUpgrade({ characterId, expectedNextRank }) {
    return requestJson('/api/team/economy/hp/upgrade', {
      method: 'POST',
      body: JSON.stringify({ characterId, expectedNextRank }),
    });
  },

  purchaseSkillUpgrade({ track, upgradeId }) {
    return requestJson('/api/team/economy/skill/upgrade', {
      method: 'POST',
      body: JSON.stringify({ track, upgradeId }),
    });
  },

  /**
   * Sync ONLY non-privileged preferences (equipped slots & clamped savedCurrentHp).
   * Server strictly rejects any client attempt to modify coins, XP, points, materials,
   * consumables, equipment ownership/tiers, HP ranks, or reward claim history.
   */
  syncTeamEconomy({ equipped, savedCurrentHp }) {
    const payload = {};
    if (equipped) payload.inventory = { equipped };
    if (savedCurrentHp) payload.progression = { savedCurrentHp };
    return requestJson('/api/team/economy/sync', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  recordTeamEvent({ type, missionId = null, note = '', activeMissionId, activeMissionState }) {
    const payload = { type, missionId, note };
    if (activeMissionId !== undefined) payload.activeMissionId = activeMissionId;
    if (activeMissionState !== undefined) payload.activeMissionState = activeMissionState;
    return requestJson('/api/team/event', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
