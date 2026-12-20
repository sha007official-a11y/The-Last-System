import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { EnemyController } from '../combat/EnemyController.js';
import { BossMonsterController } from '../combat/BossMonsterController.js';
import { enhanceColossalKingModel } from '../combat/ColossalKingBuilder.js';
import {
  BOSS_UAL1_CLIP_MAP,
  buildElderGroveKeeperClips,
  buildNativeMonsterClips,
  FOREST_BOSS_NATIVE_MAP,
  MISSION5_KING_NATIVE_MAP,
  MISSION5_NATIVE_MAP,
  prepareMonsterMaterials,
  retargetUalClipsToMonster,
  UAL1_MONSTER_GLB_URL,
} from '../combat/MonsterAnimation.js';
import {
  DUNGEON_FINAL_BOSS_CONFIG,
  FOREST_BOSS_CONFIG,
  FORTRESS_KING_BOSS_CONFIG,
  INVASION_LEADER_CONFIG,
  TEMPLE_BOSS_CONFIG,
} from '../data/bossCatalog.js';
import {
  calculateMissionEnemyAttackDamage,
  calculateMissionEnemyMaxHp,
  CITY_WAVE_SPAWN_POINTS,
  ENEMY_ARCHETYPES,
  MISSION_01_WAVES,
  MISSION_02_WAVES,
  MISSION_03_WAVES,
  MISSION_04_WAVES,
  MISSION_05_WAVES,
} from '../data/enemyCatalog.js';

const MISSION_02_ADVANCE_Z = [-10.5, -47.0, -70.5];
const MISSION_02_BOSS_TRIGGER_Z = -114.0;
const MISSION_03_ADVANCE_Z = [29.0, 14.5, -9.5, -33.0];
const MISSION_03_BOSS_TRIGGER_Z = -46.5;
const MISSION_04_ADVANCE_Z = [34.5, 7.0, -26.5, -57.5, -103.5];
const MISSION_04_BOSS_TRIGGER_Z = -112.0;
const MISSION_05_ADVANCE_Z = [42.0, 11.0, -25.0, -64.0];
const MISSION_05_BOSS_TRIGGER_Z = -107.5;

/**
 * Manages progressive enemy waves for Mission 01 and multi-stage Dungeon encounters for Mission 02:
 * - Preloads and caches verified Bestiary monster models + UAL1 retargeted clips
 * - Spawns waves around unobstructed city anchors away from the Hero
 * - Tracks remaining wave enemies and cleans up defeated monsters
 * - Updates MissionManager objectives without marking final Invasion Leader complete prematurely
 */
export class EnemyWaveManager {
  /**
   * @param {object} options
   * @param {THREE.Scene} options.scene
   * @param {{ getGroundHeight: (x: number, z: number) => number, resolveCollision: (pos: THREE.Vector3, radius: number) => void }} options.world
   * @param {import('../combat/DamageSystem.js').DamageSystem} options.damageSystem
   * @param {import('../combat/CombatEffects.js').CombatEffects} options.effects
   * @param {Array<EnemyController>} options.activeEnemies
   * @param {() => THREE.Vector3 | null} options.getPlayerPosition
   * @param {(hudSnapshot: object | null) => void} [options.onFocusEnemyHud]
   * @param {(status: { waveIndex: number, totalWaves: number, waveTitle: string, remainingInWave: number, waveTotal: number, allWavesCleared: boolean }) => void} [options.onWaveProgress]
   */
  constructor({
    scene,
    world,
    damageSystem,
    effects,
    activeEnemies,
    getPlayerPosition,
    cameraShake = null,
    onFocusEnemyHud,
    onFocusBossHud = null,
    onWaveProgress,
    onEnemyKillRecord,
    onBossSpawned = null,
    onBossPhaseChange = null,
    onBossDefeated = null,
    onDungeonGuardianAwaken = null,
  }) {
    this.scene = scene;
    this.world = world;
    this.damageSystem = damageSystem;
    this.effects = effects;
    this.activeEnemies = activeEnemies;
    this.getPlayerPosition = getPlayerPosition;
    this._cameraShake = cameraShake;
    this._onFocusEnemyHud = onFocusEnemyHud;
    this._onFocusBossHud = onFocusBossHud;
    this._onWaveProgress = onWaveProgress;
    this._onEnemyKillRecord = onEnemyKillRecord;
    this._onBossSpawned = onBossSpawned;
    this._onBossPhaseChange = onBossPhaseChange;
    this._onBossDefeated = onBossDefeated;
    this._onDungeonGuardianAwaken = onDungeonGuardianAwaken;

    this._loader = new GLTFLoader();
    this._assetCachePromise = null;
    this._ualPromise = null;
    this._archetypePromises = new Map();
    this._modelUrlPromises = new Map();
    this._fortressKingPromise = null;
    this._forestBossPromise = null;
    this._forestBossGltf = null;
    this._forestBossHybridClips = null;
    this._forestBossNativeClips = null;
    this._ualGltf = null;
    this._fortressKingGltf = null;
    this._mission5KingClips = null;
    this._templates = {};
    this._clipsByArchetype = {};
    this._bossClips = null;

    this._waveDefs = [];
    this._currentWaveIndex = -1;
    this._totalWaves = 0;
    this._waveTotalEnemies = 0;
    this._remainingInWave = 0;
    this._allWavesCleared = false;
    this._awaitingDungeonAdvance = false;
    this._awaitingBossArena = false;
    this._activeMissionId = null;

    this.activeBoss = null;
    this._bossSpawned = false;
    this._bossSpawnDelayTimer = -1;
    this._bossDefeatHandled = false;

    this._startedWaveIndices = new Set();
    this._isSpawningWave = false;
    this._nextWaveDelayTimer = -1;
    this._spawnSeq = 0;
    this._runToken = 0;
    this._focusedEnemyId = null;
    this._corpses = [];
  }

  /**
   * Load and cache a GLB URL once across all archetypes/bosses (prevents duplicate fetches/parses).
   * Never caches rejected promises.
   */
  _loadGlbOnce(encodedUrl) {
    if (this._modelUrlPromises.has(encodedUrl)) {
      return this._modelUrlPromises.get(encodedUrl);
    }
    const p = this._loader
      .loadAsync(encodedUrl)
      .then((gltf) => {
        prepareMonsterMaterials(gltf.scene);
        return gltf;
      })
      .catch((err) => {
        this._modelUrlPromises.delete(encodedUrl);
        throw err;
      });
    this._modelUrlPromises.set(encodedUrl, p);
    return p;
  }

  _loadUalClipsOnce() {
    if (!this._ualPromise) {
      this._ualPromise = this._loader
        .loadAsync(UAL1_MONSTER_GLB_URL)
        .then((gltf) => {
          this._ualGltf = gltf;
          return gltf;
        })
        .catch((err) => {
          this._ualPromise = null;
          throw err;
        });
    }
    return this._ualPromise;
  }

  _loadFortressKingOnce() {
    if (!this._fortressKingPromise) {
      this._fortressKingPromise = this._loadGlbOnce(
        encodeURI(FORTRESS_KING_BOSS_CONFIG.modelUrl)
      )
        .then((gltf) => {
          this._fortressKingGltf = gltf;
          this._mission5KingClips = buildNativeMonsterClips(
            gltf.animations,
            MISSION5_KING_NATIVE_MAP
          );
          return gltf;
        })
        .catch((err) => {
          this._fortressKingPromise = null;
          throw err;
        });
    }
    return this._fortressKingPromise;
  }

  /**
   * Load and retarget a single M1-M4 enemy archetype lazily and cache it for all subsequent waves/replays.
   */
  async _ensureArchetypeReady(archetypeKey) {
    if (this._templates[archetypeKey] && this._clipsByArchetype[archetypeKey]) {
      return;
    }
    if (this._archetypePromises.has(archetypeKey)) {
      return this._archetypePromises.get(archetypeKey);
    }
    const spec = ENEMY_ARCHETYPES[archetypeKey];
    if (!spec || spec.archetype.startsWith('fortress_')) return;

    const p = (async () => {
      const [ualGltf, modelGltf] = await Promise.all([
        this._loadUalClipsOnce(),
        this._loadGlbOnce(encodeURI(spec.modelUrl)),
      ]);
      const templateScene = modelGltf.scene;
      this._templates[spec.archetype] = templateScene;
      const retargetResult = retargetUalClipsToMonster(
        cloneSkinned(templateScene),
        ualGltf.scene,
        ualGltf.animations,
        spec.archetype === 'imp' || spec.archetype === 'arcane_guardian' ? BOSS_UAL1_CLIP_MAP : {}
      );
      this._clipsByArchetype[spec.archetype] = retargetResult.clips;
      if (spec.archetype === 'imp') {
        this._bossClips = retargetResult.clips;
      }
    })().catch((err) => {
      this._archetypePromises.delete(archetypeKey);
      throw err;
    });

    this._archetypePromises.set(archetypeKey, p);
    return p;
  }

  /**
   * Collect the exact enemy & boss archetypes required by a given mission ID.
   */
  getRequiredArchetypesForMission(missionId) {
    const waveDefs =
      missionId === 'mission-01'
        ? MISSION_01_WAVES
        : missionId === 'mission-02'
          ? MISSION_02_WAVES
          : missionId === 'mission-03'
            ? MISSION_03_WAVES
            : missionId === 'mission-04'
              ? MISSION_04_WAVES
              : missionId === 'mission-05'
                ? MISSION_05_WAVES
                : null;
    if (!waveDefs) return [];
    const set = new Set();
    for (const wave of waveDefs) {
      for (const spawn of wave.spawns || []) {
        if (spawn?.archetype) set.add(spawn.archetype);
      }
    }
    // Include mission boss model dependencies where retargeted UAL1 clips are needed
    if (missionId === 'mission-01' || missionId === 'mission-02') {
      set.add('imp');
    }
    if (missionId === 'mission-02' || missionId === 'mission-04') {
      set.add('arcane_guardian');
    }
    return [...set];
  }

  /**
   * Load ONLY the enemy/boss models and animations required for the selected mission.
   * Safe to call concurrently with world environment loading.
   * @param {string} missionId
   */
  async preloadMissionAssets(missionId) {
    if (missionId === 'mission-05') {
      return this.preloadMission5Assets();
    }
    const needed = this.getRequiredArchetypesForMission(missionId).filter(
      (a) => !a.startsWith('fortress_')
    );
    const tasks = needed.map((archetypeKey) => this._ensureArchetypeReady(archetypeKey));
    if (missionId === 'mission-03' || missionId === 'mission-04') {
      tasks.push(this.preloadForestBoss(missionId === 'mission-03'));
    }
    await Promise.all(tasks);
  }

  /**
   * Preload verified Bestiary monster templates and retarget UAL1 clips once.
   */
  async preloadAssets() {
    if (this._assetCachePromise) {
      return this._assetCachePromise;
    }

    this._assetCachePromise = (async () => {
      try {
        const archetypeEntries = Object.values(ENEMY_ARCHETYPES).filter(
          (spec) => !spec.archetype.startsWith('fortress_')
        );
        await Promise.all(archetypeEntries.map((spec) => this._ensureArchetypeReady(spec.archetype)));
      } catch (error) {
        this._assetCachePromise = null;
        throw error;
      }
    })();

    return this._assetCachePromise;
  }

  /**
   * Lazy-load Mission 05 newly prepared Fortress monsters and Final King Boss.
   */
  async preloadMission5Assets() {
    if (this._mission5CachePromise) {
      return this._mission5CachePromise;
    }

    this._mission5CachePromise = (async () => {
      try {
        const m5Archetypes = Object.values(ENEMY_ARCHETYPES).filter((spec) =>
          spec.archetype.startsWith('fortress_')
        );
        const [, ...enemyGltfs] = await Promise.all([
          this._loadFortressKingOnce(),
          ...m5Archetypes.map((spec) => this._loadGlbOnce(encodeURI(spec.modelUrl))),
        ]);

        for (let i = 0; i < m5Archetypes.length; i++) {
          const spec = m5Archetypes[i];
          const gltf = enemyGltfs[i];
          this._templates[spec.archetype] = gltf.scene;
          this._clipsByArchetype[spec.archetype] = buildNativeMonsterClips(
            gltf.animations,
            MISSION5_NATIVE_MAP
          );
        }
      } catch (error) {
        this._mission5CachePromise = null;
        throw error;
      }
    })();

    return this._mission5CachePromise;
  }

  /**
   * Lazy-load verified Forest Boss GLB (arcane_guardian.glb) and build the full
   * Elder Grove Keeper combat animation set (native locomotion/roar/death + retargeted combat clips).
   * @param {boolean} [includeHybridCombat=false]
   */
  async preloadForestBoss(includeHybridCombat = false) {
    if (!this._forestBossPromise) {
      this._forestBossPromise = this._loadGlbOnce(encodeURI(FOREST_BOSS_CONFIG.modelUrl))
        .then((gltf) => {
          this._forestBossGltf = gltf;
          this._forestBossNativeClips = buildNativeMonsterClips(
            gltf.animations,
            FOREST_BOSS_NATIVE_MAP
          );
          return gltf;
        })
        .catch((error) => {
          this._forestBossPromise = null;
          throw error;
        });
    }
    const agGltf = await this._forestBossPromise;

    if (includeHybridCombat && !this._forestBossHybridClips) {
      const [ualGltf, kingGltf] = await Promise.all([
        this._loadUalClipsOnce(),
        this._loadFortressKingOnce(),
      ]);
      this._forestBossHybridClips = buildElderGroveKeeperClips(agGltf, ualGltf, kingGltf);
    }

    return agGltf;
  }

  /**
   * Start wave progression cleanly from Encounter 1 for Missions 01, 02, 03, or 04.
   * @param {string} missionId
   */
  async startMissionWaves(missionId) {
    this.clearAll();
    const waveDefs =
      missionId === 'mission-01'
        ? MISSION_01_WAVES
        : missionId === 'mission-02'
          ? MISSION_02_WAVES
          : missionId === 'mission-03'
            ? MISSION_03_WAVES
            : missionId === 'mission-04'
              ? MISSION_04_WAVES
              : missionId === 'mission-05'
                ? MISSION_05_WAVES
                : null;
    if (!waveDefs) return;

    const myToken = this._runToken;
    this._activeMissionId = missionId;
    this._waveDefs = waveDefs;
    this._totalWaves = this._waveDefs.length;
    this._currentWaveIndex = -1;
    this._allWavesCleared = false;
    this._startedWaveIndices.clear();

    await this.preloadMissionAssets(missionId);
    if (this._runToken !== myToken || this._activeMissionId !== missionId) {
      return;
    }

    this._spawnWave(0);
  }

  /**
   * Stop all wave timers, clear living & dying monsters, and reset HUD enemy focus.
   */
  clearAll() {
    this._runToken += 1;
    this._activeMissionId = null;
    this._waveDefs = [];
    this._currentWaveIndex = -1;
    this._totalWaves = 0;
    this._waveTotalEnemies = 0;
    this._remainingInWave = 0;
    this._allWavesCleared = false;
    this._awaitingDungeonAdvance = false;
    this._awaitingBossArena = false;
    this._startedWaveIndices.clear();
    this._isSpawningWave = false;
    this._nextWaveDelayTimer = -1;
    this._bossSpawned = false;
    this._bossSpawnDelayTimer = -1;
    this._bossDefeatHandled = false;
    if (this.activeBoss) {
      this.activeBoss.dispose?.();
      this.activeBoss = null;
    }
    this._focusedEnemyId = null;

    for (const enemy of this.activeEnemies) {
      enemy.dispose?.();
    }
    this.activeEnemies.length = 0;

    for (const corpse of this._corpses) {
      corpse.dispose?.();
    }
    this._corpses.length = 0;

    this._onFocusEnemyHud?.(null);
    this._onFocusBossHud?.(null);
  }

  /**
   * Advance active wave delays, corpse death-clip cleanup, and HUD enemy targeting.
   * @param {number} delta
   * @param {THREE.Vector3 | null} [playerPos]
   */
  update(delta, playerPos = null) {
    if (!this._activeMissionId) return;

    // Update dying enemies playing Death01 animation, then remove from scene
    for (let i = this._corpses.length - 1; i >= 0; i--) {
      const corpse = this._corpses[i];
      corpse.update(delta, null);
      if (corpse.isFinishedCleanup) {
        corpse.dispose();
        this._corpses.splice(i, 1);
      }
    }

    // Progressive Mission 2 Dungeon, Mission 3 Forest, Mission 4 Temple, & Mission 5 Fortress thresholds
    if (
      this._awaitingDungeonAdvance &&
      (this._activeMissionId === 'mission-02' ||
        this._activeMissionId === 'mission-03' ||
        this._activeMissionId === 'mission-04' ||
        this._activeMissionId === 'mission-05')
    ) {
      const pos = playerPos || this.getPlayerPosition?.();
      if (this._activeMissionId === 'mission-02') {
        const thresholdZ = MISSION_02_ADVANCE_Z[this._currentWaveIndex] ?? -10.5;
        if (pos && pos.z <= thresholdZ) {
          this.triggerNextEncounterIfWaiting();
        }
      } else if (this._activeMissionId === 'mission-04') {
        const thresholdZ = MISSION_04_ADVANCE_Z[this._currentWaveIndex] ?? 34.5;
        if (pos && pos.z <= thresholdZ) {
          this.triggerNextEncounterIfWaiting();
        }
      } else if (this._activeMissionId === 'mission-05') {
        const thresholdZ = MISSION_05_ADVANCE_Z[this._currentWaveIndex] ?? 42.0;
        if (pos && pos.z <= thresholdZ) {
          this.triggerNextEncounterIfWaiting();
        }
      } else if (pos) {
        const thresholdZ = MISSION_03_ADVANCE_Z[this._currentWaveIndex] ?? 29.0;
        const enteredVillageWing =
          this._currentWaveIndex === 0 && Math.abs(pos.x) >= 8.5 && pos.z <= 36.0;
        if (pos.z <= thresholdZ || enteredVillageWing) {
          this.triggerNextEncounterIfWaiting();
        }
      }
    }

    // Spawn Mission 2, Mission 3, Mission 4, or Mission 5 Final Boss once Hero reaches deepest Boss arena
    if (
      this._awaitingBossArena &&
      (this._activeMissionId === 'mission-02' ||
        this._activeMissionId === 'mission-03' ||
        this._activeMissionId === 'mission-04' ||
        this._activeMissionId === 'mission-05') &&
      !this._bossSpawned
    ) {
      const pos = playerPos || this.getPlayerPosition?.();
      const bossZ =
        this._activeMissionId === 'mission-03'
          ? MISSION_03_BOSS_TRIGGER_Z
          : this._activeMissionId === 'mission-04'
            ? MISSION_04_BOSS_TRIGGER_Z
            : this._activeMissionId === 'mission-05'
              ? MISSION_05_BOSS_TRIGGER_Z
              : MISSION_02_BOSS_TRIGGER_Z;
      if (pos && pos.z <= bossZ) {
        this.triggerBossEncounterIfWaiting();
      }
    }

    // Advance inter-wave delay safely
    if (this._nextWaveDelayTimer > 0) {
      this._nextWaveDelayTimer = Math.max(0, this._nextWaveDelayTimer - delta);
      if (this._nextWaveDelayTimer === 0) {
        this._nextWaveDelayTimer = -1;
        this._spawnWave(this._currentWaveIndex + 1);
      }
    }

    // Spawn Mission 1 Invasion Leader or Mission 4 Sanctum Boss after final vanguard wave
    if (this._bossSpawnDelayTimer > 0 && !this._bossSpawned) {
      this._bossSpawnDelayTimer = Math.max(0, this._bossSpawnDelayTimer - delta);
      if (this._bossSpawnDelayTimer === 0) {
        this._bossSpawnDelayTimer = -1;
        if (this._activeMissionId === 'mission-04') {
          this._awaitingBossArena = false;
          this._spawnBossWithConfig(TEMPLE_BOSS_CONFIG);
        } else {
          this._spawnInvasionLeader();
        }
      }
    }

    this._syncNearestHudEnemy();
  }

  /**
   * Trigger next progressive Dungeon, Dark Forest, or Ancient Temple encounter when waiting.
   * @returns {boolean}
   */
  triggerNextEncounterIfWaiting() {
    if (
      !this._awaitingDungeonAdvance ||
      (this._activeMissionId !== 'mission-02' &&
        this._activeMissionId !== 'mission-03' &&
        this._activeMissionId !== 'mission-04' &&
        this._activeMissionId !== 'mission-05')
    ) {
      return false;
    }
    this._awaitingDungeonAdvance = false;
    const nextIdx = this._currentWaveIndex + 1;
    const nextDef = this._waveDefs[nextIdx];
    this._spawnWave(nextIdx);
    this._emitWaveProgress();
    if (nextDef) {
      this._onDungeonGuardianAwaken?.(nextDef);
    }
    return true;
  }

  /**
   * Trigger Mission 2, Mission 3, or Mission 4 Final Boss once all area encounters are cleared.
   * @returns {boolean}
   */
  triggerBossEncounterIfWaiting() {
    if (
      !this._awaitingBossArena ||
      (this._activeMissionId !== 'mission-02' &&
        this._activeMissionId !== 'mission-03' &&
        this._activeMissionId !== 'mission-04' &&
        this._activeMissionId !== 'mission-05') ||
      this._bossSpawned
    ) {
      return false;
    }
    this._awaitingBossArena = false;
    this._bossSpawnDelayTimer = -1;
    const bossCfg =
      this._activeMissionId === 'mission-05'
        ? FORTRESS_KING_BOSS_CONFIG
        : this._activeMissionId === 'mission-04'
          ? TEMPLE_BOSS_CONFIG
          : this._activeMissionId === 'mission-03'
            ? FOREST_BOSS_CONFIG
            : DUNGEON_FINAL_BOSS_CONFIG;
    this._spawnBossWithConfig(bossCfg);
    return true;
  }

  /**
   * Current wave progress snapshot for UI/tests.
   */
  getSnapshot() {
    const waveDef =
      this._currentWaveIndex >= 0 ? this._waveDefs[this._currentWaveIndex] : null;
    return {
      activeMissionId: this._activeMissionId,
      waveNumber: this._currentWaveIndex >= 0 ? this._currentWaveIndex + 1 : 0,
      totalWaves: this._totalWaves,
      waveTitle: waveDef?.title || '',
      remainingInWave: this._remainingInWave,
      waveTotal: this._waveTotalEnemies,
      allWavesCleared: this._allWavesCleared,
      awaitingAdvance: this._awaitingDungeonAdvance,
      awaitingBossArena: this._awaitingBossArena,
      bossSpawned: this._bossSpawned,
      bossAlive: Boolean(this.activeBoss?.isAlive),
      bossDefeated: this._bossDefeatHandled,
      aliveCount: this.activeEnemies.filter((e) => e.isAlive).length,
    };
  }

  _spawnWave(waveIndex) {
    if (this._isSpawningWave || this._startedWaveIndices.has(waveIndex)) return;
    const waveDef = this._waveDefs[waveIndex];
    if (!waveDef) return;

    this._isSpawningWave = true;
    this._startedWaveIndices.add(waveIndex);
    this._currentWaveIndex = waveIndex;
    this._waveTotalEnemies = waveDef.spawns.length;
    this._remainingInWave = waveDef.spawns.length;

    const playerPos = this.getPlayerPosition?.() || new THREE.Vector3(12, 0, 12);
    const chosenAnchors = this._pickSafeSpawnAnchors(waveDef.spawns.length, playerPos);

    for (let i = 0; i < waveDef.spawns.length; i++) {
      const spawnSpec = waveDef.spawns[i];
      const archetype = ENEMY_ARCHETYPES[spawnSpec.archetype];
      const template = this._templates[spawnSpec.archetype];
      if (!archetype || !template) continue;

      const hasExplicitPos = typeof spawnSpec.x === 'number' && typeof spawnSpec.z === 'number';
      let sx = hasExplicitPos ? spawnSpec.x : chosenAnchors[i].x;
      let sz = hasExplicitPos ? spawnSpec.z : chosenAnchors[i].z;
      if (hasExplicitPos) {
        const dxp = sx - playerPos.x;
        const dzp = sz - playerPos.z;
        const distSq = dxp * dxp + dzp * dzp;
        if (distSq < 4.4 * 4.4) {
          const dist = Math.sqrt(distSq) || 0.01;
          const push = 4.8 / dist;
          sx = playerPos.x + (distSq > 0.01 ? dxp * push : 0);
          sz = playerPos.z + (distSq > 0.01 ? dzp * push : -4.8);
        }
      }
      const spawnPos = new THREE.Vector3(sx, this.world.getGroundHeight(sx, sz), sz);
      this.world.resolveCollision(spawnPos, archetype.colliderRadius);

      const model = cloneSkinned(template);
      model.scale.setScalar(archetype.scale);

      const maxHp = calculateMissionEnemyMaxHp(this._activeMissionId, archetype, spawnSpec.level);
      this._spawnSeq += 1;

      const enemy = new EnemyController({
        id: `${this._activeMissionId}-w${waveDef.waveNumber}-${spawnSpec.archetype}-${this._spawnSeq}`,
        name: archetype.name,
        level: spawnSpec.level,
        archetype: spawnSpec.archetype,
        size: archetype.size,
        maxHealth: maxHp,
        colliderRadius: archetype.colliderRadius,
        spawnPosition: spawnPos,
        model,
        animationClips: this._clipsByArchetype[spawnSpec.archetype],
        isRequired: true,
        isBoss: false,
        isEliteGuardian: Boolean(archetype.isEliteGuardian),
        materialVariant: archetype.materialVariant || null,
        scene: this.scene,
        damageSystem: this.damageSystem,
        effects: this.effects,
        world: this.world,
        aiConfig: {
          aggroRadius: archetype.aggroRadius,
          leashRadius: archetype.leashRadius,
          attackRange: archetype.attackRange,
          strikeReach: archetype.strikeReach,
          moveSpeed: archetype.moveSpeed,
          windupDuration: archetype.windupDuration,
          recoverDuration: archetype.recoverDuration,
          attackCooldown: archetype.attackCooldown,
          attackDamage: calculateMissionEnemyAttackDamage(this._activeMissionId, archetype),
        },
        onStateChange: () => {
          this._focusedEnemyId = enemy.id;
          this._syncNearestHudEnemy();
        },
        onDefeated: (defeatedEnemy) => this._handleEnemyDefeated(defeatedEnemy),
      });

      // Face toward the Hero immediately on breach spawn
      enemy.root.rotation.y = Math.atan2(
        playerPos.x - spawnPos.x,
        playerPos.z - spawnPos.z
      );
      this.activeEnemies.push(enemy);
    }

    this._isSpawningWave = false;
    this._emitWaveProgress();
    this._syncNearestHudEnemy();
  }

  _pickSafeSpawnAnchors(count, playerPos) {
    const safeMinDistSq = 9.0 * 9.0;
    const candidates = CITY_WAVE_SPAWN_POINTS.map((pt, idx) => {
      const dx = pt.x - playerPos.x;
      const dz = pt.z - playerPos.z;
      return { pt, idx, distSq: dx * dx + dz * dz };
    });

    // Prefer unobstructed anchors >= 9m from Hero, ordered consistently
    const farEnough = candidates.filter((c) => c.distSq >= safeMinDistSq);
    const pool =
      farEnough.length >= count
        ? farEnough
        : [...candidates].sort((a, b) => b.distSq - a.distSq);

    const chosen = [];
    for (let i = 0; i < count; i++) {
      const base = pool[i % pool.length].pt;
      const ringOffset = Math.floor(i / pool.length) * 1.4;
      chosen.push({
        x: base.x + (i % 2 === 0 ? ringOffset : -ringOffset),
        z: base.z + (i % 2 === 0 ? -ringOffset * 0.5 : ringOffset * 0.5),
      });
    }
    return chosen;
  }

  _handleEnemyDefeated(defeatedEnemy) {
    const idx = this.activeEnemies.indexOf(defeatedEnemy);
    if (idx !== -1) {
      this.activeEnemies.splice(idx, 1);
    }
    this._corpses.push(defeatedEnemy);

    if (this._focusedEnemyId === defeatedEnemy.id) {
      this._focusedEnemyId = null;
    }

    this._remainingInWave = this.activeEnemies.filter((e) => e.isAlive).length;
    this._onEnemyKillRecord?.(defeatedEnemy);
    this._emitWaveProgress();
    this._syncNearestHudEnemy();

    if (this._remainingInWave === 0 && !this._allWavesCleared) {
      if (this._currentWaveIndex + 1 < this._totalWaves) {
        if (
          this._activeMissionId === 'mission-02' ||
          this._activeMissionId === 'mission-03' ||
          this._activeMissionId === 'mission-04' ||
          this._activeMissionId === 'mission-05'
        ) {
          this._awaitingDungeonAdvance = true;
          this._emitWaveProgress();
        } else {
          // Give Mission 1 beginners comfortable breathing room between City Defense waves
          this._nextWaveDelayTimer = 2.2;
        }
      } else {
        this._allWavesCleared = true;
        if (this._activeMissionId === 'mission-01') {
          this._bossSpawnDelayTimer = 1.4;
        } else if (this._activeMissionId === 'mission-04') {
          this._awaitingBossArena = true;
          this._bossSpawnDelayTimer = 0.8;
        } else if (
          this._activeMissionId === 'mission-02' ||
          this._activeMissionId === 'mission-03' ||
          this._activeMissionId === 'mission-05'
        ) {
          this._awaitingBossArena = true;
          const pos = this.getPlayerPosition?.();
          const bossZ =
            this._activeMissionId === 'mission-03'
              ? MISSION_03_BOSS_TRIGGER_Z
              : this._activeMissionId === 'mission-05'
                ? MISSION_05_BOSS_TRIGGER_Z
                : MISSION_02_BOSS_TRIGGER_Z;
          if (pos && pos.z <= bossZ) {
            this.triggerBossEncounterIfWaiting();
          }
        }
        this._emitWaveProgress();
      }
    }
  }

  _spawnInvasionLeader() {
    this._spawnBossWithConfig(INVASION_LEADER_CONFIG);
  }

  _spawnBossWithConfig(config) {
    if (this._bossSpawned || !this._activeMissionId || !this._allWavesCleared) return;
    const isFortressKing = config.materialVariant === 'fortressKing' && this._fortressKingGltf?.scene;
    const useNativeBoss = Boolean(config.usesNativeAnimations && this._forestBossGltf?.scene);
    const template = isFortressKing
      ? this._fortressKingGltf.scene
      : useNativeBoss
        ? this._forestBossGltf.scene
        : this._templates.imp;
    if (!template) return;

    this._bossSpawned = true;
    this._bossDefeatHandled = false;

    const playerPos = this.getPlayerPosition?.() || new THREE.Vector3(0, 0, 0);
    const chosenAnchor = this._pickSafeBossAnchor(playerPos, config.spawnAnchors);
    const spawnPos = new THREE.Vector3(
      chosenAnchor.x,
      this.world.getGroundHeight(chosenAnchor.x, chosenAnchor.z),
      chosenAnchor.z
    );
    this.world.resolveCollision(spawnPos, config.colliderRadius);

    const model = cloneSkinned(template);
    if (isFortressKing) {
      model.scale.set(
        config.scale * (config.widthScale || 1.08),
        config.scale,
        config.scale * 1.03
      );
      enhanceColossalKingModel(model);
    } else {
      model.scale.setScalar(config.scale);
    }
    const bossClips = isFortressKing
      ? this._mission5KingClips ||
        buildNativeMonsterClips(this._fortressKingGltf.animations, MISSION5_KING_NATIVE_MAP)
      : config.usesHybridForestAnimations && this._forestBossHybridClips
        ? this._forestBossHybridClips
        : useNativeBoss
          ? this._forestBossNativeClips ||
            buildNativeMonsterClips(this._forestBossGltf.animations, FOREST_BOSS_NATIVE_MAP)
          : this._bossClips || this._clipsByArchetype.imp;

    const boss = new BossMonsterController({
      id: `${config.id}-${++this._spawnSeq}`,
      model,
      animationClips: bossClips,
      spawnPosition: spawnPos,
      scene: this.scene,
      damageSystem: this.damageSystem,
      effects: this.effects,
      world: this.world,
      cameraShake: this._cameraShake,
      config,
      onStateChange: (updatedBoss) => {
        if (this.activeBoss === updatedBoss) {
          this._onFocusBossHud?.(updatedBoss.getHudSnapshot());
        }
      },
      onPhaseChange: (phase, updatedBoss) => {
        this._onBossPhaseChange?.(phase, updatedBoss);
      },
      onDefeated: (defeatedBoss) => {
        this._handleBossDefeated(defeatedBoss);
      },
    });

    boss.root.rotation.y = Math.atan2(playerPos.x - spawnPos.x, playerPos.z - spawnPos.z);
    this.activeBoss = boss;
    this.activeEnemies.push(boss);
    this._onFocusBossHud?.(boss.getHudSnapshot());
    this._onBossSpawned?.(boss);
    this._emitWaveProgress();
  }

  _pickSafeBossAnchor(playerPos, anchors = INVASION_LEADER_CONFIG.spawnAnchors) {
    let best = anchors[0];
    const firstDist = Math.hypot(best.x - playerPos.x, best.z - playerPos.z);
    if (firstDist >= 12.0) return best;

    let bestDist = firstDist;
    for (const candidate of anchors) {
      const d = Math.hypot(candidate.x - playerPos.x, candidate.z - playerPos.z);
      if (d > bestDist) {
        bestDist = d;
        best = candidate;
      }
    }
    return best;
  }

  _handleBossDefeated(defeatedBoss) {
    if (this._bossDefeatHandled) return;
    this._bossDefeatHandled = true;

    const idx = this.activeEnemies.indexOf(defeatedBoss);
    if (idx !== -1) {
      this.activeEnemies.splice(idx, 1);
    }
    this._corpses.push(defeatedBoss);

    this._onFocusBossHud?.(defeatedBoss.getHudSnapshot());
    this._onEnemyKillRecord?.(defeatedBoss);
    this._emitWaveProgress();
    this._onBossDefeated?.(defeatedBoss);
  }

  getFocusedEnemy() {
    const living = this.activeEnemies.filter((e) => e.isAlive);
    if (living.length === 0) return null;

    const direct = living.find((e) => e.id === this._focusedEnemyId);
    if (direct) return direct;

    const playerPos = this.getPlayerPosition?.();
    if (!playerPos) return living[0];

    let best = null;
    let bestSq = Infinity;
    for (const e of living) {
      const dx = e.position.x - playerPos.x;
      const dz = e.position.z - playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) {
        bestSq = dSq;
        best = e;
      }
    }
    return best;
  }

  _syncNearestHudEnemy() {
    if (!this._onFocusEnemyHud) return;
    const focused = this.getFocusedEnemy();
    this._onFocusEnemyHud(focused ? focused.getHudSnapshot() : null);
  }

  _emitWaveProgress() {
    if (!this._onWaveProgress) return;
    const snap = this.getSnapshot();
    this._onWaveProgress({
      waveIndex: this._currentWaveIndex,
      waveNumber: snap.waveNumber,
      totalWaves: snap.totalWaves,
      waveTitle: snap.waveTitle,
      remainingInWave: snap.remainingInWave,
      waveTotal: snap.waveTotal,
      allWavesCleared: snap.allWavesCleared,
      awaitingAdvance: snap.awaitingAdvance,
      awaitingBossArena: snap.awaitingBossArena,
    });
  }
}
