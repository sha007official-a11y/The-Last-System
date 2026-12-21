import * as THREE from 'three';
import { GamePhase, GameState } from './core/GameState.js';
import { SceneManager } from './engine/SceneManager.js';
import { CityScene } from './engine/CityScene.js';
import { DungeonScene } from './environment/DungeonScene.js';
import { DarkForestScene } from './environment/DarkForestScene.js';
import { AncientTempleScene } from './environment/AncientTempleScene.js';
import { FortressScene, getFortressSectorName } from './environment/FortressScene.js';
import { PlayerCharacter } from './character/PlayerCharacter.js';
import { GangManager } from './companions/GangManager.js';
import { ThirdPersonController } from './character/ThirdPersonController.js';
import { DamageSystem } from './combat/DamageSystem.js';
import { CombatEffects } from './combat/CombatEffects.js';
import { CombatController } from './combat/CombatController.js';
import { MagicProjectileManager } from './combat/MagicProjectileManager.js';
import { updateRunebladeEvolution } from './combat/Runeblade.js';
import { ProgressionManager } from './progression/ProgressionManager.js';
import {
  configureMissionPythonChallenges,
  getHpUpgradeChallenge,
} from './data/pythonChallengesCatalog.js';
import { InventoryManager } from './inventory/InventoryManager.js';
import { InventoryScreen } from './ui/InventoryScreen.js';
import { RpgEquipmentVisuals } from './character/RpgEquipmentVisuals.js';
import { TreasureChestManager } from './environment/TreasureChestManager.js';
import { TitleScreen } from './ui/TitleScreen.js';
import { MissionSelectScreen } from './ui/MissionSelectScreen.js';
import { MissionResultOverlay } from './ui/MissionResultOverlay.js';
import { LoadingScreen } from './ui/LoadingScreen.js';
import { PythonChallengeModal } from './ui/PythonChallengeModal.js';
import { EvolutionScreen } from './ui/EvolutionScreen.js';
import { PauseMenu } from './ui/PauseMenu.js';
import { FinalEndingScreen } from './ui/FinalEndingScreen.js';
import { TeamLoginScreen, buildTeamProgressSummaryHtml } from './ui/TeamLoginScreen.js';
import { TeamApiClient } from './team/TeamApiClient.js';
import { MissionProgressStore, MISSION_PROGRESS_STORAGE_KEY } from './missions/MissionProgressStore.js';
import { PROGRESSION_STORAGE_KEY } from './progression/ProgressionManager.js';
import { INVENTORY_STORAGE_KEY } from './inventory/InventoryManager.js';
import { MissionManager } from './missions/MissionManager.js';
import { EnemyWaveManager } from './missions/EnemyWaveManager.js';
import { CityEvacuationManager } from './npc/CityEvacuationManager.js';
import {
  MISSION_01_WAVES,
  MISSION_02_WAVES,
  MISSION_03_WAVES,
  MISSION_04_WAVES,
  MISSION_05_WAVES,
} from './data/enemyCatalog.js';
import {
  DUNGEON_FINAL_BOSS_CONFIG,
  FOREST_BOSS_CONFIG,
  FORTRESS_KING_BOSS_CONFIG,
  INVASION_LEADER_CONFIG,
  TEMPLE_BOSS_CONFIG,
} from './data/bossCatalog.js';
import { CAMPAIGN_MISSIONS, MissionStatus } from './data/missionsCatalog.js';
import { HudController } from './ui/HudController.js';

async function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  const titleRoot = document.getElementById('title-screen');
  const startButton = document.getElementById('start-game-btn');
  const missionRoot = document.getElementById('mission-select-screen');
  const missionResultRoot = document.getElementById('mission-result-overlay');
  const evolutionRoot = document.getElementById('evolution-screen');
  const inventoryRoot = document.getElementById('inventory-screen');
  const phaseTransitionFx = document.getElementById('phase-transition-fx');
  const hudRoot = document.getElementById('game-hud');
  const damageLayer = document.getElementById('damage-layer');
  const gatePromptEl = document.getElementById('gate-prompt');
  const gatePromptLabelEl = document.getElementById('gate-prompt-label');
  const worldFadeEl = document.getElementById('world-fade');
  const loadingScreen = new LoadingScreen(document.getElementById('mission-loading-screen'));
  const missionStoryModal = document.getElementById('mission-story-modal');
  const missionStoryBadgeEl = document.getElementById('mission-story-badge');
  const missionStoryTitleEl = document.getElementById('mission-story-title');
  const missionStoryBodyEl = document.getElementById('mission-story-body');
  const missionStoryDialogueEl = document.getElementById('mission-story-dialogue');
  const missionStoryContinueBtn = document.getElementById('mission-story-continue-btn');

  const gameState = new GameState();
  const sceneManager = new SceneManager(canvas);
  const cityScene = new CityScene(sceneManager.scene, sceneManager.camera);

  let currentWorldId = 'city';
  let activeWorld = cityScene;
  let dungeonScene = null;
  let darkForestScene = null;
  let ancientTempleScene = null;
  let fortressScene = null;
  let isWorldTransitioning = false;

  const worldProxy = {
    getGroundHeight: (x, z) => activeWorld.getGroundHeight(x, z),
    resolveCollision: (pos, radius) => activeWorld.resolveCollision(pos, radius),
    hasLineOfSight: (a, b) =>
      typeof activeWorld.hasLineOfSight === 'function' ? activeWorld.hasLineOfSight(a, b) : true,
    clampCameraPosition: (lookAt, camPos) => {
      if (typeof activeWorld.clampCameraPosition === 'function') {
        activeWorld.clampCameraPosition(lookAt, camPos);
      }
    },
  };

  const player = new PlayerCharacter();
  sceneManager.scene.add(player.root);

  const gangManager = new GangManager({
    scene: sceneManager.scene,
    world: worldProxy,
    assetLoader: player._loader,
  });

  const thirdPersonController = new ThirdPersonController({
    player,
    camera: sceneManager.camera,
    domElement: sceneManager.renderer.domElement,
    world: worldProxy,
  });

  const damageSystem = new DamageSystem();
  const combatEffects = new CombatEffects({
    scene: sceneManager.scene,
    camera: sceneManager.camera,
    damageLayer,
  });

  // Active verified enemies (Void Sentinel removed; populated when verified enemies are added)
  const activeEnemies = [];
  let bossCompletionTimer = -1;
  let mission02PortalSequenceTimer = -1;
  let mission02PortalSpawnCoords = { x: 0, z: -76 };
  let mission02PortalReady = false;
  let missionStoryOpen = false;
  let mission02EnteredDungeon = false;
  let isEnteringMission02Dungeon = false;
  let postBossPortalMode = false;
  let mission04ClueDiscovered = false;
  let mission04ExitSequenceTimer = -1;
  let isTransitioningNextMission = false;
  let isTriggeringFinalEnding = false;
  let endingCinematicActive = false;
  let endingCinematicPhase = 'none'; // 'none' | 'portal' | 'celebrate'
  let endingCinematicElapsed = 0;
  let endingSparkleTimer = 0;
  const endingCinematicHud = document.getElementById('ending-cinematic-hud');
  const endingCinematicKicker = document.getElementById('ending-cinematic-kicker');
  const endingCinematicTitle = document.getElementById('ending-cinematic-title');
  const endingCinematicSub = document.getElementById('ending-cinematic-sub');
  const endingCinematicSkipBtn = document.getElementById('ending-cinematic-skip-btn');

  // Secret Marvel-style post-credit teaser state (runs strictly after credits finish)
  const POST_CREDIT_MESSAGE = 'GAME N CODE 2.0 WILL RETURN SOON';
  const postCreditOverlay = document.getElementById('post-credit-overlay');
  const postCreditBlackout = document.getElementById('post-credit-blackout');
  const postCreditStage = document.getElementById('post-credit-stage');
  const postCreditText = document.getElementById('post-credit-text');
  const postCreditCursor = document.getElementById('post-credit-cursor');
  const postCreditSkipBtn = document.getElementById('post-credit-skip-btn');
  let postCreditActive = false;
  let postCreditPhase = 'none'; // 'none' | 'fade-in-black' | 'night-city' | 'fade-to-text' | 'typing' | 'hold' | 'fade-text' | 'finishing'
  let postCreditElapsed = 0;
  let postCreditCharIndex = 0;
  let postCreditCharTimer = 0;
  let postCreditFlashIntensity = 0;
  let postCreditStrikesFired = 0;
  const postCreditLightningBolts = [];
  let postCreditAudioCtx = null;
  let postCreditFinishing = false;
  let postCreditClockTimer = null;
  let postCreditPhaseStartMs = 0;
  let postCreditLastTickMs = 0;
  let postCreditRunId = 0;
  let missionChallengeModal = null;
  let missionResultOverlay = null;
  let finalEndingScreen = null;
  let debugControlPanel = null;
  let toggleDebugControlPanel = null;
  let teamLoginScreen = null;
  let activeTeam = null;
  let _suppressTeamSync = false;
  let _teamSyncTimer = null;

  const progressionManager = new ProgressionManager();
  const inventoryManager = new InventoryManager();
  const rpgEquipmentVisuals = new RpgEquipmentVisuals();
  const treasureChestManager = new TreasureChestManager({
    scene: sceneManager.scene,
    inventoryManager,
    effects: combatEffects,
  });

  const magicProjectileManager = new MagicProjectileManager({
    scene: sceneManager.scene,
    world: worldProxy,
    damageSystem,
    effects: combatEffects,
    getEnemies: () => activeEnemies,
  });

  gangManager.setHeroMember(player);
  gangManager.setCombatSystems({
    damageSystem,
    effects: combatEffects,
    magicManager: magicProjectileManager,
    progressionManager,
  });

  // Active controllable party character (0 = Male_Ranger Hero, 1+ = Gang companion slot)
  let activeControlChar = player;
  let activePartySlot = 0;

  let evolutionScreen = null;
  let inventoryScreen = null;
  let pauseMenu = null;
  let suppressPointerLockPause = false;
  let wasCanvasPointerLocked = false;

  function exitPointerLockSafely() {
    if (document.pointerLockElement === sceneManager.renderer.domElement && document.exitPointerLock) {
      suppressPointerLockPause = true;
      document.exitPointerLock();
    }
  }

  const combatController = new CombatController({
    player: activeControlChar,
    movementController: thirdPersonController,
    damageSystem,
    effects: combatEffects,
    magicManager: magicProjectileManager,
    progressionManager,
    inventoryManager,
    world: worldProxy,
    getEnemies: () => activeEnemies,
    isPlayerAlive: () => gameState.player.health > 0,
    isBusy: () =>
      isWorldTransitioning ||
      isTransitioningNextMission ||
      bossCompletionTimer > 0 ||
      Boolean(teamLoginScreen?.isVisible) ||
      Boolean(pauseMenu?.isOpen) ||
      Boolean(finalEndingScreen?.isOpen) ||
      Boolean(evolutionScreen?.isOpen) ||
      Boolean(inventoryScreen?.isOpen) ||
      Boolean(missionChallengeModal?.isOpen) ||
      missionStoryOpen ||
      loadingScreen.isVisible ||
      gameState.phase !== GamePhase.ACTIVE ||
      missionManager.state === MissionStatus.COMPLETED ||
      missionManager.state === MissionStatus.FAILED,
    onCombatHudChange: () => gameState.updateCombat(combatController.getHudSnapshot()),
  });

  function switchActivePartyMember(slotIndex, { allowInjured = false } = {}) {
    if (isWorldTransitioning) return false;
    const nextChar = slotIndex === 0 ? player : gangManager.slots[slotIndex - 1];
    if (!nextChar || !nextChar.model || nextChar === activeControlChar) return false;
    // Dead companions cannot be selected unless revived
    if (!nextChar.isAlive()) return false;
    if (!allowInjured && !nextChar.isHealthyToLead() && activeControlChar.isAlive()) return false;

    const prevChar = activeControlChar;
    if (typeof prevChar.setPlayerControlled === 'function') {
      prevChar.setPlayerControlled(false);
    } else {
      prevChar.isPlayerControlled = false;
    }

    combatController.setActiveCharacter(nextChar);
    thirdPersonController.setActiveCharacter(nextChar);

    if (typeof nextChar.setPlayerControlled === 'function') {
      nextChar.setPlayerControlled(true);
    } else {
      nextChar.isPlayerControlled = true;
    }

    gangManager.setActiveLeader(nextChar);
    activeControlChar = nextChar;
    activePartySlot = slotIndex;
    gameState.setPlayerVitals(nextChar.health, nextChar.maxHealth);
    syncPartyHudSnapshot();
    return true;
  }

  function syncPartyHudSnapshot() {
    const companion = gangManager.slots?.[0] || null;
    const toSlot = (member, slot, fallbackId, fallbackRole) => {
      if (!member) {
        return {
          slot,
          id: fallbackId,
          role: fallbackRole,
          available: false,
          active: false,
          alive: false,
          injured: false,
          healthRatio: 0,
        };
      }
      const maxHp = Math.max(1, member.maxHealth || 1);
      const ratio = Math.max(0, Math.min(1, (member.health || 0) / maxHp));
      return {
        slot,
        id: member.id || fallbackId,
        role: member.combatRole || fallbackRole,
        available: Boolean(member.model),
        active: member === activeControlChar,
        alive: Boolean(member.isAlive?.()),
        injured: Boolean(member.isAlive?.() && !member.isHealthyToLead?.()),
        healthRatio: ratio,
      };
    };
    gameState.updateParty([
      toSlot(player, 0, 'male_ranger', 'rusher'),
      toSlot(companion, 1, 'female_ranger', 'mage'),
    ]);
  }

  function applyIncomingDamage(targetChar, amount) {
    const result = gangManager.applyDamageToMember(targetChar, amount);

    if (targetChar === activeControlChar) {
      gameState.setPlayerVitals(activeControlChar.health, activeControlChar.maxHealth);

      if (result.defeated) {
        combatController.interruptAttack();
        const fallback =
          gangManager.findHealthySwitchCandidate(targetChar) ||
          gangManager.getPartyMembers().find((m) => m && m !== targetChar && m.model && m.isAlive?.());
        if (fallback) {
          switchActivePartyMember(fallback.slotIndex, { allowInjured: true });
        } else if (missionManager.isMissionActive) {
          missionManager.failMission('All party members have fallen in combat.');
        }
      } else if (result.applied > 0) {
        combatController.interruptAttack();

        // If active leader reaches <= 20% health, auto-switch to another living healthy party member
        if (targetChar.getHealthRatio() <= 0.2) {
          const fallback = gangManager.findHealthySwitchCandidate(targetChar);
          if (fallback) {
            switchActivePartyMember(fallback.slotIndex, { allowInjured: true });
          }
        }
      }
    }

    return result;
  }

  const playerTargetInterface = {
    takeDamage: (amount) => applyIncomingDamage(activeControlChar, amount),
    isInvulnerable: () => combatController.isInvulnerable(),
  };

  damageSystem.onHit((event) => {
    if (event.dodged) {
      combatEffects.spawnDamageNumber({
        worldPosition: event.hitPosition,
        text: 'DODGED',
        kind: 'dodge',
      });
      return;
    }

    if (event.targetId === 'player') {
      combatEffects.spawnHitParticles(
        {
          x: event.hitPosition.x,
          y: event.hitPosition.y + 1.0,
          z: event.hitPosition.z,
        },
        0xf43f5e,
        14
      );
      combatEffects.spawnDamageNumber({
        worldPosition: event.hitPosition,
        text: `-${event.damage}`,
        kind: 'playerHit',
      });
      thirdPersonController.addCameraShake(0.22);
      return;
    }

    combatEffects.spawnHitParticles(
      event.hitPosition,
      event.isStrongHit ? 0xc084fc : 0x60a5fa,
      event.isStrongHit ? 22 : 14
    );
    combatEffects.spawnDamageNumber({
      worldPosition: event.hitPosition,
      text: event.isCritical ? `${event.damage}!` : String(event.damage),
      kind: event.isStrongHit ? 'strongHit' : 'enemyHit',
    });

    if (event.isStrongHit) {
      thirdPersonController.addCameraShake(0.26);
    }
  });

  function syncCharacterMaxHpFromProgression({ fillToMax = false } = {}) {
    const eqHealthBonus = inventoryManager?.getCombatModifiers?.()?.healthBonus || 0;
    for (const member of gangManager.getPartyMembers()) {
      if (!member?.id) continue;
      const persistedMax = progressionManager.getCharacterMaxHp(member.id);
      if (typeof persistedMax !== 'number' || persistedMax <= 0) continue;
      const gearBonus = member === player ? eqHealthBonus : 0;
      const targetMax = Math.min(400, persistedMax + gearBonus);
      const prevMax = member.maxHealth || targetMax;
      member.maxHealth = targetMax;
      if (fillToMax) {
        member._healthFloat = targetMax;
      } else if (member.isAlive?.()) {
        const delta = targetMax - prevMax;
        if (delta > 0) {
          member._healthFloat = Math.min(targetMax, member._healthFloat + delta);
        } else {
          member._healthFloat = Math.min(targetMax, member._healthFloat);
        }
      }
    }
    if (activeControlChar) {
      gameState.setPlayerVitals(activeControlChar.health, activeControlChar.maxHealth);
    }
    syncPartyHudSnapshot();
  }

  function restartEncounter() {
    bossCompletionTimer = -1;
    postBossPortalMode = false;
    isTransitioningNextMission = false;
    cityScene.setBossThreatAtmosphere(false);
    damageSystem.reset();
    magicProjectileManager.clearAll();
    progressionManager.clearSessionEnemyCache();
    inventoryManager.clearSessionEnemyCache();
    syncCharacterMaxHpFromProgression({ fillToMax: true });
    gangManager.reviveAll();
    gameState.setPlayerVitals(activeControlChar.health, activeControlChar.maxHealth);
    combatController.reset();
  }

  let assetsReadyPromise = null;
  let partyReadyPromise = null;
  let assetsLoadError = null;

  function ensurePartyReady() {
    if (partyReadyPromise && !assetsLoadError) {
      return partyReadyPromise;
    }
    const p = (player.model ? Promise.resolve(player) : player.load())
      .then((loadedPlayer) => gangManager.load(loadedPlayer.loadedAnimationClips))
      .then(async () => {
        syncCharacterMaxHpFromProgression({ fillToMax: true });
        await rpgEquipmentVisuals.syncCharacterVisuals(
          player,
          inventoryManager.getCombatModifiers()
        );
        syncPartyHudSnapshot();
      })
      .catch((error) => {
        if (partyReadyPromise === p) {
          partyReadyPromise = null;
        }
        throw error;
      });
    partyReadyPromise = p;
    return p;
  }

  function loadInitialAssets() {
    assetsLoadError = null;
    const cityPromise = cityScene.isBuilt ? Promise.resolve() : cityScene.build();
    const characterPromise = ensurePartyReady();

    const run = Promise.all([cityPromise, characterPromise])
      .then(async () => {
        await treasureChestManager.mountForWorld('city', cityScene);
        cityScene.initEnvironment(sceneManager.renderer);
        sceneManager.requestShadowUpdate();
      })
      .catch((error) => {
        assetsLoadError = error;
        assetsReadyPromise = null;
        throw error;
      });

    assetsReadyPromise = run;
    return run;
  }

  async function ensureStartupAssetsReady() {
    if (assetsReadyPromise && !assetsLoadError) {
      return assetsReadyPromise;
    }
    return loadInitialAssets();
  }

  const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

  function updateGatePrompt(visible, labelText = 'ENTER DUNGEON') {
    if (!gatePromptEl) return;
    if (gatePromptLabelEl && visible) {
      gatePromptLabelEl.textContent = labelText;
    }
    gatePromptEl.classList.toggle('gate-prompt--visible', visible);
    gatePromptEl.setAttribute('aria-hidden', String(!visible));
  }

  async function switchWorld(targetWorldId, { throwOnError = false } = {}) {
    if (isWorldTransitioning || targetWorldId === currentWorldId) return;
    isWorldTransitioning = true;
    updateGatePrompt(false);

    const wasControllerActive = gameState.phase === GamePhase.ACTIVE;
    magicProjectileManager.clearAll();
    gangManager.setActive(false);
    thirdPersonController.setEnabled(false);
    combatController.setEnabled(false);
    combatController.reset();

    if (worldFadeEl && !loadingScreen.isVisible) {
      worldFadeEl.classList.add('world-fade--active');
      await wait(160);
    }

    try {
      if (targetWorldId === 'dungeon') {
        cityScene.dispose();
        if (darkForestScene) {
          darkForestScene.dispose();
          darkForestScene = null;
        }
        if (ancientTempleScene) {
          ancientTempleScene.dispose();
          ancientTempleScene = null;
        }
        if (fortressScene) {
          fortressScene.dispose();
          fortressScene = null;
        }

        dungeonScene = new DungeonScene(sceneManager.scene);
        await dungeonScene.build();
        activeWorld = dungeonScene;
        currentWorldId = 'dungeon';

        player.root.position.copy(dungeonScene.spawnPosition);
        player.root.rotation.y = dungeonScene.spawnYaw;
        if (activeControlChar !== player) {
          activeControlChar.root.position.copy(dungeonScene.spawnPosition);
          activeControlChar.root.rotation.y = dungeonScene.spawnYaw;
        }
        thirdPersonController.snapToPlayer({ yaw: 0, pitch: 0.24 });
      } else if (targetWorldId === 'darkForest') {
        cityScene.dispose();
        if (dungeonScene) {
          dungeonScene.dispose();
          dungeonScene = null;
        }
        if (ancientTempleScene) {
          ancientTempleScene.dispose();
          ancientTempleScene = null;
        }
        if (fortressScene) {
          fortressScene.dispose();
          fortressScene = null;
        }

        darkForestScene = new DarkForestScene(sceneManager.scene);
        await darkForestScene.build();
        activeWorld = darkForestScene;
        currentWorldId = 'darkForest';

        player.root.position.copy(darkForestScene.spawnPosition);
        player.root.rotation.y = darkForestScene.spawnYaw;
        if (activeControlChar !== player) {
          activeControlChar.root.position.copy(darkForestScene.spawnPosition);
          activeControlChar.root.rotation.y = darkForestScene.spawnYaw;
        }
        thirdPersonController.snapToPlayer({ yaw: 0, pitch: 0.24 });
      } else if (targetWorldId === 'ancientTemple') {
        cityScene.dispose();
        if (dungeonScene) {
          dungeonScene.dispose();
          dungeonScene = null;
        }
        if (darkForestScene) {
          darkForestScene.dispose();
          darkForestScene = null;
        }
        if (fortressScene) {
          fortressScene.dispose();
          fortressScene = null;
        }

        ancientTempleScene = new AncientTempleScene(sceneManager.scene, sceneManager.camera);
        await ancientTempleScene.build();
        activeWorld = ancientTempleScene;
        currentWorldId = 'ancientTemple';

        player.root.position.copy(ancientTempleScene.spawnPosition);
        player.root.rotation.y = ancientTempleScene.spawnYaw;
        if (activeControlChar !== player) {
          activeControlChar.root.position.copy(ancientTempleScene.spawnPosition);
          activeControlChar.root.rotation.y = ancientTempleScene.spawnYaw;
        }
        thirdPersonController.snapToPlayer({ yaw: 0, pitch: 0.24 });
      } else if (targetWorldId === 'fortress') {
        cityScene.dispose();
        if (dungeonScene) {
          dungeonScene.dispose();
          dungeonScene = null;
        }
        if (darkForestScene) {
          darkForestScene.dispose();
          darkForestScene = null;
        }
        if (ancientTempleScene) {
          ancientTempleScene.dispose();
          ancientTempleScene = null;
        }

        fortressScene = new FortressScene(sceneManager.scene);
        await fortressScene.build();
        activeWorld = fortressScene;
        currentWorldId = 'fortress';

        player.root.position.copy(fortressScene.spawnPosition);
        player.root.rotation.y = fortressScene.spawnYaw;
        if (activeControlChar !== player) {
          activeControlChar.root.position.copy(fortressScene.spawnPosition);
          activeControlChar.root.rotation.y = fortressScene.spawnYaw;
        }
        thirdPersonController.snapToPlayer({ yaw: 0, pitch: 0.24 });
      } else {
        if (dungeonScene) {
          dungeonScene.dispose();
          dungeonScene = null;
        }
        if (darkForestScene) {
          darkForestScene.dispose();
          darkForestScene = null;
        }
        if (ancientTempleScene) {
          ancientTempleScene.dispose();
          ancientTempleScene = null;
        }
        if (fortressScene) {
          fortressScene.dispose();
          fortressScene = null;
        }

        await cityScene.build();
        cityScene.initEnvironment(sceneManager.renderer);
        cityScene.setActivePhase(gameState.phase !== GamePhase.TITLE);
        activeWorld = cityScene;
        currentWorldId = 'city';

        player.root.position.set(-14.5, cityScene.getGroundHeight(-14.5, 0), 0);
        player.root.rotation.y = Math.PI / 2;
        if (activeControlChar !== player) {
          activeControlChar.root.position.copy(player.root.position);
          activeControlChar.root.rotation.y = player.root.rotation.y;
        }
        thirdPersonController.snapToPlayer({ yaw: -Math.PI / 2, pitch: 0.24 });
      }

      sceneManager.requestShadowUpdate();
      await treasureChestManager.mountForWorld(currentWorldId, activeWorld);
    } catch (error) {
      console.error(`Failed to transition to ${targetWorldId} world:`, error);
      if (throwOnError) {
        throw error;
      }
    } finally {
      if (worldFadeEl) {
        worldFadeEl.classList.remove('world-fade--active');
        if (!loadingScreen.isVisible) {
          await wait(140);
        }
      }

      isWorldTransitioning = false;
      const shouldBeActive =
        wasControllerActive &&
        gameState.phase === GamePhase.ACTIVE &&
        missionManager.state !== MissionStatus.COMPLETED &&
        missionManager.state !== MissionStatus.FAILED;
      if (shouldBeActive) {
        gangManager.snapToFormation(activeControlChar.root.position, activeControlChar.root.rotation.y);
      }
      gangManager.setActive(shouldBeActive);
      thirdPersonController.setEnabled(shouldBeActive);
      combatController.setEnabled(shouldBeActive);
    }
  }

  const _reusablePartyTargets = [];
  const _sharedEnemyUpdateCtx = {
    position: null,
    isAlive: false,
    targetInterface: playerTargetInterface,
    partyTargets: _reusablePartyTargets,
    canEnemyAttack: null,
  };

  sceneManager.addUpdatable((delta, elapsed) => {
    activeWorld.update(delta, elapsed);

    if (!isWorldTransitioning && !loadingScreen.isVisible) {
      const colossalBoss = enemyWaveManager.activeBoss?.config?.isColossal
        ? enemyWaveManager.activeBoss
        : null;
      thirdPersonController.setColossalFramingTarget(colossalBoss);
      thirdPersonController.update(delta);

      if (gameState.phase === GamePhase.ACTIVE) {
        const isResultBlocking =
          (missionManager.state === MissionStatus.COMPLETED && !postBossPortalMode) ||
          missionManager.state === MissionStatus.FAILED;

        if (postCreditActive) {
          updatePostCreditTeaser(delta, elapsed);
        } else if (endingCinematicActive && currentWorldId === 'city') {
          updateEndingCinematic(delta, elapsed);
        } else if (!isResultBlocking) {
          if (missionManager.state !== MissionStatus.COMPLETED && bossCompletionTimer < 0) {
            combatController.update(delta);
          }
          gangManager.update(delta, {
            leader: activeControlChar,
            enemies: activeEnemies,
            leaderSpeed: thirdPersonController.currentSpeed,
            leaderIsSprinting: thirdPersonController.isSprinting,
          });
          magicProjectileManager.update(delta, elapsed, gangManager.getPartyMembers());
          if (
            gameState.player.health !== activeControlChar.health ||
            gameState.player.maxHealth !== activeControlChar.maxHealth
          ) {
            gameState.setPlayerVitals(activeControlChar.health, activeControlChar.maxHealth);
          }
          syncPartyHudSnapshot();

          _reusablePartyTargets.length = 0;
          for (const member of gangManager.getPartyMembers()) {
            if (!member || !member.model || !member.isAlive?.() || member.isCivilian || member.faction === 'civilian') {
              continue;
            }
            _reusablePartyTargets.push({
              targetId: member === activeControlChar ? 'player' : member.id,
              position: member.root.position,
              isAlive: true,
              isCivilian: false,
              faction: member.faction || 'ally',
              targetInterface: {
                takeDamage: (dmg) => applyIncomingDamage(member, dmg),
                isInvulnerable: () =>
                  member === activeControlChar ? combatController.isInvulnerable() : false,
              },
            });
          }

          let windupCount = 0;
          for (const other of activeEnemies) {
            if (
              other.isAlive &&
              !other.isBoss &&
              other.ai?.state === 'ATTACK' &&
              other.ai?.attackPhase === 'windup'
            ) {
              windupCount += 1;
            }
          }

          _sharedEnemyUpdateCtx.position = activeControlChar.root.position;
          _sharedEnemyUpdateCtx.isAlive = activeControlChar.isAlive();
          _sharedEnemyUpdateCtx.canEnemyAttack = (enemy) => {
            if (enemy.isBoss) return true;
            const selfInWindup =
              enemy.ai?.state === 'ATTACK' && enemy.ai?.attackPhase === 'windup' ? 1 : 0;
            return windupCount - selfInWindup < 2;
          };

          for (const activeEnemy of activeEnemies) {
            activeEnemy.update(delta, _sharedEnemyUpdateCtx);
          }

          enemyWaveManager.update(delta, activeControlChar.root.position);
          hud.updateEnemyAnchor(
            enemyWaveManager.getFocusedEnemy(),
            sceneManager.camera,
            gameState.enemy.worldPosition
          );
          cityEvacuationManager.update(delta, elapsed, {
            enemies: activeEnemies,
            heroPosition: activeControlChar.root.position,
          });

          if (mission02PortalSequenceTimer > 0) {
            mission02PortalSequenceTimer = Math.max(0, mission02PortalSequenceTimer - delta);
            if (mission02PortalSequenceTimer === 0) {
              mission02PortalSequenceTimer = -1;
              if (currentWorldId === 'dungeon' && dungeonScene && !mission02PortalReady) {
                dungeonScene.spawnExitPortalAt();
                mission02PortalReady = true;
                syncMission01QuestBanner();
              }
            }
          }

          if (bossCompletionTimer > 0 && missionManager.isMissionActive) {
            bossCompletionTimer = Math.max(0, bossCompletionTimer - delta);
            if (bossCompletionTimer === 0) {
              bossCompletionTimer = -1;
              for (let i = 0; i < missionManager.objectives.length; i++) {
                missionManager.setObjectiveCompleted(i, true);
              }
              missionManager.confirmMissionComplete();
            }
          }
        }
        const inMission01 =
          missionManager.isMissionActive && missionManager.currentMissionId === 'mission-01';
        const inMission02 =
          missionManager.isMissionActive && missionManager.currentMissionId === 'mission-02';
        const inMission03 =
          missionManager.isMissionActive && missionManager.currentMissionId === 'mission-03';
        const inPostBossPortal =
          missionManager.canEnterExitPortal() &&
          postBossPortalMode &&
          !missionChallengeModal.isOpen &&
          !isTransitioningNextMission;

        if (inMission03 && currentWorldId === 'darkForest') {
          if (!missionManager.objectives[0]?.completed && activeControlChar.root.position.z <= 45.0) {
            missionManager.setObjectiveCompleted(0, true);
          }
          const ws3 = enemyWaveManager.getSnapshot();
          if (
            ws3.allWavesCleared &&
            !missionManager.objectives[4]?.completed &&
            activeControlChar.root.position.z <= -42.0
          ) {
            missionManager.setObjectiveCompleted(4, true);
          }
        }

        if (missionManager.isMissionActive && missionManager.currentMissionId === 'mission-04' && currentWorldId === 'ancientTemple') {
          const pz = activeControlChar.root.position.z;
          if (!missionManager.objectives[0]?.completed && pz <= 45.0) {
            missionManager.setObjectiveCompleted(0, true);
          }
          if (!missionManager.objectives[3]?.completed && pz <= -36.0) {
            missionManager.setObjectiveCompleted(3, true);
          }
          if (!mission04ClueDiscovered && pz <= -68.0) {
            mission04ClueDiscovered = true;
            missionManager.setObjectiveCompleted(4, true);
            hud.showBossBanner({
              tag: 'TEMPLE INSCRIPTION // ORIGIN CIPHER',
              title: 'ANCIENT TRUTH UNCOVERED',
              sub: 'THESE GATES PREDATE HUMANITY — AN OLD SYSTEM PROTOCOL SLEEPS BELOW',
              isVictory: true,
              durationMs: 3000,
            });
            syncMission01QuestBanner();
          }
        }

        const heroPos = activeControlChar.root.position;
        const postBossMissionId = inPostBossPortal ? missionManager.currentMissionId : null;
        const nearMission01Exit =
          postBossMissionId === 'mission-01' &&
          currentWorldId === 'city' &&
          cityScene.isNearMagicGate(heroPos);
        const nearMission02Exit =
          postBossMissionId === 'mission-02' &&
          currentWorldId === 'dungeon' &&
          mission02PortalReady &&
          Boolean(dungeonScene?.isNearExitPortal?.(heroPos));
        const nearMission03Exit =
          postBossMissionId === 'mission-03' &&
          currentWorldId === 'darkForest' &&
          Boolean(darkForestScene?.isNearDeeperGate?.(heroPos));
        const nearMission04Exit =
          postBossMissionId === 'mission-04' &&
          currentWorldId === 'ancientTemple' &&
          Boolean(ancientTempleScene?.isExitGateRevealed?.()) &&
          Boolean(ancientTempleScene?.isNearExitGate?.(heroPos));
        const inFinalEndingSeal =
          missionManager.canEnterFinalEndingSeal() &&
          postBossPortalMode &&
          !missionChallengeModal?.isOpen &&
          !finalEndingScreen?.isOpen &&
          !isTriggeringFinalEnding;
        const nearMission05Exit =
          inFinalEndingSeal &&
          currentWorldId === 'fortress' &&
          Boolean(fortressScene?.isNearVictorySeal?.(heroPos));
        const nearPostBossPortal =
          !isResultBlocking &&
          !missionStoryOpen &&
          (nearMission01Exit || nearMission02Exit || nearMission03Exit || nearMission04Exit || nearMission05Exit);

        const nearDarkForestDeeperGate =
          !inMission03 &&
          !nearMission03Exit &&
          currentWorldId === 'darkForest' &&
          !isResultBlocking &&
          !missionStoryOpen &&
          Boolean(darkForestScene?.isNearDeeperGate?.(heroPos));

        const nearChest =
          !isResultBlocking &&
          !missionStoryOpen &&
          treasureChestManager.getNearestUnclaimed(heroPos);
        treasureChestManager.update(elapsed);

        if (
        missionManager.canEnterFinalEndingSeal() &&
        postBossPortalMode &&
        !missionChallengeModal?.isOpen &&
        !finalEndingScreen?.isOpen &&
        !isTriggeringFinalEnding &&
        currentWorldId === 'fortress' &&
        fortressScene?.isNearVictorySeal?.(activeControlChar.root.position)
      ) {
        triggerFinalCampaignEnding();
        return;
      }
      const allowGateTravel =
          !inPostBossPortal &&
          !inMission01 &&
          !inMission03 &&
          missionManager.currentMissionId !== 'mission-04' &&
          !(inMission02 && currentWorldId !== 'city');
        const nearGate =
          nearPostBossPortal ||
          (allowGateTravel &&
            !isResultBlocking &&
            !missionStoryOpen &&
            typeof activeWorld.isNearMagicGate === 'function' &&
            activeWorld.isNearMagicGate(heroPos));
        updateGatePrompt(
          nearGate || nearDarkForestDeeperGate || Boolean(nearChest),
          nearChest
            ? 'OPEN TREASURE CHEST'
            : nearMission01Exit
              ? 'ENTER MISSION 02 PORTAL'
              : nearMission02Exit
                ? 'ENTER MISSION 03 PORTAL'
                : nearMission03Exit
                  ? 'ENTER MISSION 04 PORTAL'
                  : nearMission04Exit
                    ? 'ENTER MISSION 05 PORTAL'
                    : nearMission05Exit
                      ? 'RESTORE THE LAST SYSTEM'
                      : nearDarkForestDeeperGate
                      ? 'DEEPER FOREST SEALED (MISSION 03)'
                      : currentWorldId === 'city'
                        ? 'ENTER DUNGEON'
                        : 'RETURN TO CITY'
        );

        // Walking directly into the Magic Gate aperture during Mission 2 City approach triggers Dungeon entry cleanly
        if (
          inMission02 &&
          currentWorldId === 'city' &&
          !mission02EnteredDungeon &&
          !isEnteringMission02Dungeon &&
          !missionStoryOpen &&
          heroPos.x <= -17.6 &&
          Math.abs(heroPos.z) <= 2.6
        ) {
          enterMission02Dungeon();
        }

        // Walking into the mission exit portal during post-boss portal exploration transitions to the next mission
        if (inPostBossPortal && !isResultBlocking && !missionStoryOpen) {
          if (
            postBossMissionId === 'mission-01' &&
            currentWorldId === 'city' &&
            heroPos.x <= -17.6 &&
            Math.abs(heroPos.z) <= 2.6
          ) {
            enterNextMissionFromPortal('mission-02');
          } else if (
            postBossMissionId === 'mission-02' &&
            currentWorldId === 'dungeon' &&
            mission02PortalReady &&
            dungeonScene?.exitPortal &&
            heroPos.y >= 1.4 &&
            (Math.hypot(
              heroPos.x - dungeonScene.exitPortal.root.position.x,
              heroPos.z - dungeonScene.exitPortal.root.position.z
            ) <= 3.35 ||
              (Math.abs(heroPos.x) <= 2.8 && heroPos.z <= -159.0))
          ) {
            enterNextMissionFromPortal('mission-03');
          } else if (
            postBossMissionId === 'mission-03' &&
            currentWorldId === 'darkForest' &&
            Math.abs(heroPos.x) <= 2.8 &&
            heroPos.z <= -54.8
          ) {
            enterNextMissionFromPortal('mission-04');
          } else if (
            postBossMissionId === 'mission-04' &&
            currentWorldId === 'ancientTemple' &&
            ancientTempleScene?.isExitGateRevealed?.() &&
            heroPos.y >= 1.4 &&
            Math.abs(heroPos.x) <= 2.8 &&
            heroPos.z <= -158.6
          ) {
            enterNextMissionFromPortal('mission-05');
          }
        }

        // Physically entering the glowing Victory Seal after Mission 5 boss + Python challenge triggers final ending
        if (
          inFinalEndingSeal &&
          !isResultBlocking &&
          !missionStoryOpen &&
          currentWorldId === 'fortress' &&
          fortressScene?.isVictorySealRevealed?.() &&
          Math.hypot(heroPos.x, heroPos.z + 148.0) <= 3.35
        ) {
          triggerFinalCampaignEnding();
        }
      } else {
        updateGatePrompt(false);
      }
    }

    combatEffects.update(delta);
  });

  const missionProgressStore = new MissionProgressStore();

  let _isSyncingQuestBanner = false;
  function syncMission01QuestBanner() {
    if (_isSyncingQuestBanner) return true;
    if (!missionManager.hasActiveContext) return false;
    const mid = missionManager.currentMissionId;
    if (
      mid !== 'mission-01' &&
      mid !== 'mission-02' &&
      mid !== 'mission-03' &&
      mid !== 'mission-04' &&
      mid !== 'mission-05'
    ) {
      return false;
    }
    if (
      !missionManager.isMissionActive &&
      !(missionManager.state === MissionStatus.COMPLETED && postBossPortalMode)
    ) {
      return false;
    }
    const waveSnap = enemyWaveManager.getSnapshot();

    _isSyncingQuestBanner = true;
    try {
      if (missionManager.state === MissionStatus.COMPLETED && postBossPortalMode) {
        const portalHints = {
          'mission-01': {
            label: 'MISSION 01 // APPROACH PORTAL',
            title: 'ENTER THE MAGIC GATE',
            objective: 'Head to the Magic Gate in West Avenue and step through (or press [E]) to begin Mission 02.',
          },
          'mission-02': {
            label: 'MISSION 02 // APPROACH PORTAL',
            title: 'ENTER THE NORTHERN PORTAL',
            objective: 'Ascend the northern sanctum steps and enter the Portal Gate (or press [E]) to begin Mission 03.',
          },
          'mission-03': {
            label: 'MISSION 03 // APPROACH PORTAL',
            title: 'ENTER THE FOREST GATE',
            objective: 'Approach the northern Forest Gate at the edge of the clearing and enter (or press [E]) for Mission 04.',
          },
          'mission-04': {
            label: 'MISSION 04 // APPROACH PORTAL',
            title: 'PROCEED TO FINAL CONFRONTATION',
            objective: 'Approach the gleaming Exit Gate on the northern terrace and enter (or press [E]) for Mission 05.',
          },
          'mission-05': {
            label: 'MISSION 05 // VICTORY SEAL',
            title: 'RESTORE THE LAST SYSTEM',
            objective: 'Step into the gleaming cyan Victory Seal at the Throne Sanctum (or press [E]) to trigger the final ending.',
          },
        };
        if (portalHints[mid]) {
          gameState.setQuest(portalHints[mid]);
          return true;
        }
      }
      if (mid === 'mission-05') {
        const sectorLabel = getFortressSectorName(activeControlChar.root.position.z);
        if (waveSnap.bossDefeated) {
          gameState.setQuest({
            label: 'MISSION 05 // KING VANQUISHED',
            title: 'FINAL CONFRONTATION COMPLETE',
            objective: 'Malakor, the Ashen King has fallen. The Royal Fortress is reclaimed!',
          });
          return true;
        }
        if (waveSnap.bossSpawned) {
          gameState.setQuest({
            label: 'MISSION 05 // FINAL KING BOSS',
            title: 'MALAKOR, THE ASHEN KING',
            objective: 'Defeat the Ashen King in Sector 6: Final Boss Arena!',
          });
          return true;
        }
        if (waveSnap.awaitingBossArena) {
          gameState.setQuest({
            label: 'MISSION 05 // THRONE SEAL BROKEN',
            title: sectorLabel,
            objective: 'March north through the Grand Sanctum Gate into Sector 6: Final Boss Arena.',
          });
          return true;
        }
        if (waveSnap.awaitingAdvance) {
          const hints = {
            1: 'Entrance cleared! Advance north into Sector 2: Outer Battlefield.',
            2: 'Outer Battlefield secured! Ascend into Sector 3: Royal Courtyard.',
            3: 'Royal Courtyard cleared! Push into Sector 4: Inner Fortress.',
            4: 'Inner Fortress breached! Climb into Sector 5: Throne Approach.',
          };
          gameState.setQuest({
            label: `MISSION 05 // ${sectorLabel}`,
            title: 'ADVANCE THROUGH THE FORTRESS',
            objective: hints[waveSnap.waveNumber] || 'Advance deeper into the Royal Fortress.',
          });
          return true;
        }
        gameState.setQuest({
          label: `MISSION 05 // STAGE ${Math.max(1, waveSnap.waveNumber)}/${Math.max(1, waveSnap.totalWaves)}`,
          title: waveSnap.waveTitle || sectorLabel,
          objective: `${waveSnap.waveTitle || sectorLabel} — Enemies remaining: ${waveSnap.remainingInWave}/${waveSnap.waveTotal}`,
        });
        return true;
      }

      if (mid === 'mission-04') {
        if (missionManager.state === MissionStatus.COMPLETED && ancientTempleScene?.isExitGateRevealed?.()) {
          gameState.setQuest({
            label: 'MISSION 04 // EXIT GATE OPEN',
            title: 'PROCEED TO FINAL CONFRONTATION',
            objective: 'Approach the gleaming Exit Gate on the northern terrace and press [E].',
          });
          return true;
        }
        if (waveSnap.waveNumber <= 0) {
          gameState.setQuest({
            label: 'MISSION 04 // ANCIENT RUINS',
            title: 'THE HIDDEN TRUTH',
            objective: 'Enter the ancient temple civilization and cross the outer ruins.',
          });
          return true;
        }
        if (waveSnap.waveNumber >= 2 || waveSnap.allWavesCleared) {
          if (!missionManager.objectives[0]?.completed) missionManager.setObjectiveCompleted(0, true);
        }
        if (waveSnap.waveNumber >= 3 || waveSnap.allWavesCleared) {
          if (!missionManager.objectives[1]?.completed) missionManager.setObjectiveCompleted(1, true);
        }
        if (waveSnap.waveNumber >= 5 || waveSnap.allWavesCleared) {
          if (!missionManager.objectives[2]?.completed) missionManager.setObjectiveCompleted(2, true);
          if (!missionManager.objectives[3]?.completed) missionManager.setObjectiveCompleted(3, true);
        }
        if (waveSnap.waveNumber >= 6 || waveSnap.allWavesCleared) {
          if (!missionManager.objectives[4]?.completed) missionManager.setObjectiveCompleted(4, true);
        }

        if (waveSnap.awaitingAdvance) {
          const hints = {
            1: 'Entrance secured. Cross the Broken Bridge over the chasm ahead.',
            2: 'Outer bridge cleared. Advance north into the Temple Courtyard.',
            3: 'Courtyard guardians felled. Investigate clues inside the Ancient Chambers.',
            4: 'Chambers cleared. Ascend into the Hidden Central Origin Chamber.',
            5: 'Origin clues revealed! Descend into the Final Boss Arena ahead.',
          };
          gameState.setQuest({
            label: 'MISSION 04 // EXPLORE TEMPLE',
            title: 'THE HIDDEN TRUTH',
            objective: hints[waveSnap.waveNumber] || 'Advance deeper into the ancient sanctum.',
          });
          return true;
        }
        if (!waveSnap.allWavesCleared) {
          gameState.setQuest({
            label: `MISSION 04 // STAGE ${waveSnap.waveNumber}/${waveSnap.totalWaves}`,
            title: waveSnap.waveTitle || 'THE HIDDEN TRUTH',
            objective: `${waveSnap.waveTitle} — Enemies remaining: ${waveSnap.remainingInWave}/${waveSnap.waveTotal}`,
          });
          return true;
        }
        if (!missionManager.objectives[5]?.completed) {
          missionManager.setObjectiveCompleted(5, true);
        }
        if (waveSnap.bossDefeated) {
          if (!missionManager.objectives[6]?.completed) missionManager.setObjectiveCompleted(6, true);
          gameState.setQuest({
            label: 'MISSION 04 // OVERLORD FELLED',
            title: 'SANCTUM UNSEALED',
            objective: 'Northern Sanctuary Exit Gate unlocking...',
          });
          return true;
        }
        if (waveSnap.bossSpawned) {
          gameState.setQuest({
            label: 'MISSION 04 // FINAL BOSS',
            title: 'SANCTUM ARCHITECT CONSTRUCT',
            objective: 'Defeat the Sanctum Architect Construct in the colosseum.',
          });
          return true;
        }
        gameState.setQuest({
          label: 'MISSION 04 // ARENA SECURED',
          title: 'THE HIDDEN TRUTH',
          objective: 'Final vanguard defeated. Prepare for the Sanctum Architect Construct...',
        });
        return true;
      }

      if (mid === 'mission-03') {
        if (waveSnap.waveNumber <= 0) {
          gameState.setQuest({
            label: 'MISSION 03 // DARK FOREST',
            title: 'THE DARK FOREST',
            objective: 'Explore the forest entrance road ahead.',
          });
          return true;
        }
        if (waveSnap.waveNumber >= 2 || waveSnap.allWavesCleared) {
          if (!missionManager.objectives[0]?.completed) missionManager.setObjectiveCompleted(0, true);
          if (!missionManager.objectives[1]?.completed) missionManager.setObjectiveCompleted(1, true);
        }
        if (waveSnap.waveNumber >= 3 || waveSnap.allWavesCleared) {
          if (!missionManager.objectives[2]?.completed) missionManager.setObjectiveCompleted(2, true);
        }
        if (waveSnap.waveNumber >= 5 || waveSnap.allWavesCleared) {
          if (!missionManager.objectives[3]?.completed) missionManager.setObjectiveCompleted(3, true);
        }

        if (waveSnap.awaitingAdvance) {
          const hints = {
            1: 'First territory cleared. Investigate the Abandoned Village ahead.',
            2: 'Village secure. Push north toward the Ruined Stone Gate.',
            3: 'Outpost cleared. Defeat enemies guarding the Ancient Ruins ahead.',
            4: 'Ancient Ruins cleared. Explore the deepest northern forest path.',
          };
          gameState.setQuest({
            label: 'MISSION 03 // EXPLORE FOREST',
            title: 'THE DARK FOREST',
            objective: hints[waveSnap.waveNumber] || 'Advance deeper into the forest.',
          });
          return true;
        }
        if (!waveSnap.allWavesCleared) {
          gameState.setQuest({
            label: `MISSION 03 // STAGE ${waveSnap.waveNumber}/${waveSnap.totalWaves}`,
            title: waveSnap.waveTitle || 'THE DARK FOREST',
            objective: `${waveSnap.waveTitle} — Enemies remaining: ${waveSnap.remainingInWave}/${waveSnap.waveTotal}`,
          });
          return true;
        }
        if (waveSnap.awaitingBossArena) {
          gameState.setQuest({
            label: 'MISSION 03 // DEEPEST FOREST',
            title: 'ELDER GROVE SANCTUARY',
            objective: 'Explore the deepest forest threshold ahead to confront the Final Boss.',
          });
          return true;
        }
        if (waveSnap.bossDefeated) {
          if (!missionManager.objectives[4]?.completed) missionManager.setObjectiveCompleted(4, true);
          if (!missionManager.objectives[5]?.completed) missionManager.setObjectiveCompleted(5, true);
          gameState.setQuest({
            label: 'MISSION 03 // BOSS DEFEATED',
            title: 'THE DARK FOREST',
            objective: 'Elder Grove Keeper defeated! Securing the forest...',
          });
          return true;
        }
        if (waveSnap.bossSpawned) {
          if (!missionManager.objectives[4]?.completed) missionManager.setObjectiveCompleted(4, true);
          gameState.setQuest({
            label: 'MISSION 03 // FINAL BOSS',
            title: 'ELDER GROVE KEEPER',
            objective: 'Defeat the Elder Grove Keeper in the deepest forest clearing.',
          });
          return true;
        }
        return true;
      }

      if (mid === 'mission-02') {
        if (!mission02EnteredDungeon) {
          gameState.setQuest({
            label: 'MISSION 02 // MAGIC GATE',
            title: 'ENTER THE DUNGEON',
            objective: 'Approach and enter the Magic Gate in West Avenue [E].',
          });
          return true;
        }
        if (waveSnap.waveNumber <= 0) return false;
        if (waveSnap.awaitingAdvance) {
          const nextHint =
            waveSnap.waveNumber === 1
              ? 'Explore West/East rooms or advance north into Sanctum Hall.'
              : waveSnap.waveNumber === 2
                ? 'Continue north into the Lower Ruined Corridor and Crossroads.'
                : 'Advance north into the Shattered Underhalls.';
          gameState.setQuest({
            label: 'MISSION 02 // EXPLORE & ADVANCE',
            title: 'THE LONG DUNGEON',
            objective: nextHint,
          });
          return true;
        }
        if (!waveSnap.allWavesCleared) {
          gameState.setQuest({
            label: `MISSION 02 // STAGE ${waveSnap.waveNumber}/${waveSnap.totalWaves}`,
            title: waveSnap.waveTitle || 'THE LONG DUNGEON',
            objective: `${waveSnap.waveTitle} — Enemies remaining: ${waveSnap.remainingInWave}/${waveSnap.waveTotal}`,
          });
          return true;
        }
        if (!missionManager.objectives[1]?.completed) {
          missionManager.setObjectiveCompleted(1, true);
        }
        if (waveSnap.awaitingBossArena) {
          gameState.setQuest({
            label: 'MISSION 02 // BOSS APPROACH',
            title: 'SANCTUM OF THE ECLIPSE',
            objective: 'March north down the Grand Processional into the Final Boss Arena.',
          });
          return true;
        }
        if (waveSnap.bossDefeated) {
          if (!missionManager.objectives[2]?.completed) {
            missionManager.setObjectiveCompleted(2, true);
          }
          gameState.setQuest({
            label: 'MISSION 02 // SEAL SHATTERED',
            title: 'ARCANE GUARDIAN FELLED',
            objective: 'The northern seal dissolves—revealing the Portal Gate at the far end...',
          });
          return true;
        }
        if (waveSnap.bossSpawned) {
          gameState.setQuest({
            label: 'MISSION 02 // FINAL BOSS',
            title: 'ARCANE GUARDIAN',
            objective: 'Defeat the Arcane Guardian in the Final Boss Arena.',
          });
          return true;
        }
        return true;
      }

      if (waveSnap.waveNumber <= 0) return false;
      if (!waveSnap.allWavesCleared) {
        gameState.setQuest({
          label: `MISSION 01 // WAVE ${waveSnap.waveNumber}/${waveSnap.totalWaves}`,
          title: 'CITY UNDER ATTACK',
          objective: `${waveSnap.waveTitle} — Enemies remaining: ${waveSnap.remainingInWave}/${waveSnap.waveTotal}`,
        });
        return true;
      }

      if (!missionManager.objectives[0]?.completed) {
        missionManager.setObjectiveCompleted(0, true);
      }
      if (!missionManager.objectives[1]?.completed) {
        missionManager.setObjectiveCompleted(1, true);
      }
      if (waveSnap.bossDefeated) {
        gameState.setQuest({
          label: 'MISSION 01 // BOSS DEFEATED',
          title: 'CITY UNDER ATTACK',
          objective: 'Invasion Leader defeated! Securing the city perimeter...',
        });
      } else if (waveSnap.bossSpawned) {
        gameState.setQuest({
          label: 'MISSION 01 // BOSS ENCOUNTER',
          title: 'INVASION LEADER',
          objective: 'Defeat the Invasion Leader near the Magic Gate.',
        });
      } else {
        gameState.setQuest({
          label: 'MISSION 01 // WAVES CLEARED',
          title: 'CITY UNDER ATTACK',
          objective: 'All 3 enemy waves defeated. Massive abyssal signature emerging...',
        });
      }
      return true;
    } finally {
      _isSyncingQuestBanner = false;
    }
  }

  const cityEvacuationManager = new CityEvacuationManager({
    scene: sceneManager.scene,
    world: worldProxy,
  });

  const enemyWaveManager = new EnemyWaveManager({
    scene: sceneManager.scene,
    world: worldProxy,
    damageSystem,
    effects: combatEffects,
    activeEnemies,
    getPlayerPosition: () => activeControlChar.root.position,
    cameraShake: (strength) => thirdPersonController.addCameraShake(strength),
    onFocusEnemyHud: (hudSnapshot) => {
      if (hudSnapshot) {
        gameState.updateEnemy(hudSnapshot);
      } else {
        gameState.updateEnemy({
          active: false,
          name: '',
          level: 0,
          health: 0,
          maxHealth: 0,
          state: 'IDLE',
          alive: false,
        });
      }
    },
    onFocusBossHud: (bossSnapshot) => {
      if (bossSnapshot) {
        gameState.updateBoss(bossSnapshot);
      } else {
        gameState.updateBoss({
          active: false,
          health: 0,
          maxHealth: 0,
          phase: 1,
          isEnraged: false,
          attackLabel: '',
          state: 'INTRO',
          alive: false,
        });
      }
    },
    onBossSpawned: (boss) => {
      if (missionManager.currentMissionId === 'mission-05') {
        hud.showBossBanner({
          tag: 'FINAL KING BOSS',
          title: boss.name || 'MALAKOR, THE ASHEN KING',
          sub: boss.subtitle || 'SOVEREIGN OF THE CORRUPTED FORTRESS',
          durationMs: 2800,
        });
        syncMission01QuestBanner();
        return;
      }
      if (missionManager.currentMissionId === 'mission-04') {
        hud.showBossBanner({
          tag: 'SANCTUM OVERLORD',
          title: boss.name || 'SANCTUM ARCHITECT CONSTRUCT',
          sub: boss.subtitle || 'ORACLE CIPHER OVERLORD',
          durationMs: 2600,
        });
        syncMission01QuestBanner();
        return;
      }
      if (missionManager.currentMissionId === 'mission-03') {
        hud.showBossBanner({
          tag: 'FOREST OVERLORD',
          title: boss.name || 'ELDER GROVE KEEPER',
          sub: boss.subtitle || 'CURSED FOREST OVERLORD',
          durationMs: 2600,
        });
        syncMission01QuestBanner();
        return;
      }
      if (missionManager.currentMissionId === 'mission-02') {
        hud.showBossBanner({
          tag: 'FINAL BOSS',
          title: boss.name || 'ARCANE GUARDIAN',
          sub: boss.subtitle || 'ABYSSAL SANCTUM OVERLORD',
          durationMs: 2600,
        });
        syncMission01QuestBanner();
        return;
      }
      cityScene.setBossThreatAtmosphere(true, false);
      cityEvacuationManager.triggerMassEvacuation?.(boss.position);
      hud.showBossBanner({
        tag: 'THREAT DETECTED',
        title: 'INVASION LEADER',
        sub: boss.subtitle || 'ABYSSAL VANGUARD OVERLORD',
        durationMs: 2600,
      });
    },
    onBossPhaseChange: (phase, boss) => {
      if (phase === 2) {
        if (missionManager.currentMissionId === 'mission-05') {
          hud.showBossBanner({
            tag: 'PHASE II // SOVEREIGN WRATH',
            title: 'ASHEN KING ENRAGED',
            sub: `${boss?.name || 'MALAKOR, THE ASHEN KING'} IGNITES CORRUPTED EMBER FURY`,
            isEnraged: true,
            durationMs: 2600,
          });
          return;
        }
        if (missionManager.currentMissionId === 'mission-04') {
          hud.showBossBanner({
            tag: 'PHASE II',
            title: 'ENRAGED',
            sub: `${boss?.name || 'SANCTUM ARCHITECT CONSTRUCT'} UNLEASHES ORACLE OVERDRIVE`,
            isEnraged: true,
            durationMs: 2400,
          });
          return;
        }
        if (missionManager.currentMissionId === 'mission-03') {
          hud.showBossBanner({
            tag: 'PHASE II',
            title: 'ENRAGED',
            sub: `${boss?.name || 'ELDER GROVE KEEPER'} UNLEASHES CURSED WRATH`,
            isEnraged: true,
            durationMs: 2400,
          });
          return;
        }
        if (missionManager.currentMissionId === 'mission-02') {
          hud.showBossBanner({
            tag: 'PHASE II',
            title: 'ENRAGED',
            sub: `${boss?.name || 'ARCANE GUARDIAN'} UNLEASHES ABYSSAL WRATH`,
            isEnraged: true,
            durationMs: 2400,
          });
          return;
        }
        cityScene.setBossThreatAtmosphere(true, true);
        hud.showBossBanner({
          tag: 'PHASE II',
          title: 'ENRAGED',
          sub: 'INVASION LEADER ENTERS ABYSSAL FURY',
          isEnraged: true,
          durationMs: 2400,
        });
      }
    },
    onBossDefeated: (defeatedBoss) => {
      combatController.interruptAttack();
      combatController.reset();
      combatController.setEnabled(false);

      // Persist boss defeat and unlock next-step challenge gate IMMEDIATELY on boss defeat
      // so ESC, refresh, or portal failures can never lose boss victory progress.
      // Economy rewards (coins, XP, upgrade points, materials, consumables, accessories)
      // are granted ONLY after the mission's Python challenge passes validation.
      missionManager.persistBossVictoryNow();

      if (missionManager.currentMissionId === 'mission-05') {
        fortressScene?.revealVictorySeal?.();
        hud.showBossBanner({
          tag: 'VICTORY // KING VANQUISHED',
          title: 'ASHEN KING DEFEATED',
          sub: 'THE CORRUPTED FORTRESS FALLS — THE LAST SYSTEM RESTORED',
          isVictory: true,
          durationMs: 3000,
        });
        bossCompletionTimer = 0.95;
        syncMission01QuestBanner();
        return;
      }
      if (missionManager.currentMissionId === 'mission-04') {
        hud.showBossBanner({
          tag: 'VICTORY',
          title: 'SANCTUM OVERLORD DEFEATED',
          sub: 'COMPLETE PYTHON CHALLENGE TO UNSEAL THE NORTHERN EXIT GATE',
          isVictory: true,
          durationMs: 2600,
        });
        mission04ExitSequenceTimer = -1;
        bossCompletionTimer = 0.85;
        syncMission01QuestBanner();
        return;
      }
      if (missionManager.currentMissionId === 'mission-03') {
        hud.showBossBanner({
          tag: 'VICTORY',
          title: 'FOREST OVERLORD DEFEATED',
          sub: 'ELDER GROVE KEEPER PURIFIED — COMPLETE PYTHON CHALLENGE TO UNLOCK GATE',
          isVictory: true,
          durationMs: 2400,
        });
        bossCompletionTimer = 0.85;
        syncMission01QuestBanner();
        return;
      }
      if (missionManager.currentMissionId === 'mission-02') {
        mission02PortalSpawnCoords = {
          x: defeatedBoss?.position?.x ?? 0,
          z: defeatedBoss?.position?.z ?? -76,
        };
        hud.showBossBanner({
          tag: 'VICTORY // OVERLORD DEFEATED',
          title: 'ARCANE GUARDIAN FELLED',
          sub: 'COMPLETE PYTHON CHALLENGE TO UNLOCK NORTHERN PORTAL GATE',
          isVictory: true,
          durationMs: 2400,
        });
        mission02PortalSequenceTimer = -1;
        bossCompletionTimer = 0.85;
        syncMission01QuestBanner();
        return;
      }
      cityScene.setBossThreatAtmosphere(false);
      hud.showBossBanner({
        tag: 'VICTORY',
        title: 'BOSS DEFEATED',
        sub: 'INVASION LEADER NEUTRALIZED',
        isVictory: true,
        durationMs: 2200,
      });
      bossCompletionTimer = 0.8;
      syncMission01QuestBanner();
    },
    onEnemyKillRecord: (defeatedEnemy) => {
      const gainedXp = progressionManager.awardEnemyDefeatXp(defeatedEnemy);
      const loot = inventoryManager.awardEnemyLoot(defeatedEnemy);
      if (activeTeam && (gainedXp > 0 || loot)) {
        TeamApiClient.claimEnemyDrop({
          missionId: missionManager.currentMissionId || 'mission-01',
          enemyKey: String(defeatedEnemy.id || `${defeatedEnemy.archetype || 'enemy'}_${Date.now()}`),
          archetype: defeatedEnemy.archetype || (defeatedEnemy.name?.toLowerCase().includes('imp') ? 'imp' : 'puglin'),
          level: defeatedEnemy.level || 1,
          size: defeatedEnemy.size || 'Medium',
          isEliteGuardian: Boolean(defeatedEnemy.isEliteGuardian),
          isBoss: Boolean(defeatedEnemy.isBoss),
        })
          .then((res) => {
            if (res?.rpgState) applyServerRpgState(res.rpgState);
          })
          .catch(() => {});
      }
      if (gainedXp > 0) {
        combatEffects.spawnDamageNumber({
          worldPosition: {
            x: defeatedEnemy.position.x,
            y: defeatedEnemy.position.y + 1.8,
            z: defeatedEnemy.position.z,
          },
          text: loot?.coins ? `+${gainedXp} XP · +${loot.coins}G` : `+${gainedXp} XP`,
          kind: 'strongHit',
        });
      }
      missionManager.recordEnemyDefeated({
        isRequired: Boolean(defeatedEnemy.isRequired),
        isBoss: Boolean(defeatedEnemy.isBoss),
      });
    },
    onWaveProgress: () => {
      syncMission01QuestBanner();
    },
    onDungeonGuardianAwaken: (waveDef) => {
      const num = waveDef?.waveNumber || 2;
      const title = (waveDef?.title || 'SANCTUM GUARDIANS').toUpperCase();
      const isForest = missionManager.currentMissionId === 'mission-03';
      const isTemple = missionManager.currentMissionId === 'mission-04';
      hud.showBossBanner({
        tag: isTemple
          ? `ANCIENT TEMPLE STAGE 0${num}`
          : isForest
            ? `DARK FOREST STAGE 0${num}`
            : `DUNGEON STAGE 0${num}`,
        title,
        sub: isTemple
          ? num >= 5
            ? 'CENTRAL CIPHER SANCTUM GUARDIANS AWAKEN'
            : 'ADVANCE THROUGH THE ANCIENT CIVILIZATION'
          : isForest
            ? num >= 4
              ? 'ELITE BRIAR WARDEN AND CORRUPTED FIENDS AHEAD'
              : 'CLEAR THE FOREST TERRITORY'
            : num >= 4
              ? 'ELITE WARDEN AND ABYSSAL FORCES AHEAD'
              : 'DEFEAT THE DUNGEON DEFENDERS',
        durationMs: 2400,
      });
    },
  });

  function openMissionStoryModal({ badge, title, body, dialogue, cta = 'APPROACH THE GATE' }) {
    if (!missionStoryModal) return;
    if (missionStoryBadgeEl) missionStoryBadgeEl.textContent = badge;
    if (missionStoryTitleEl) missionStoryTitleEl.textContent = title;
    if (missionStoryBodyEl) missionStoryBodyEl.textContent = body;
    if (missionStoryDialogueEl) missionStoryDialogueEl.textContent = dialogue;
    if (missionStoryContinueBtn) missionStoryContinueBtn.textContent = cta;
    missionStoryOpen = true;
    missionStoryModal.hidden = false;
    if (document.pointerLockElement === sceneManager.renderer.domElement) {
      document.exitPointerLock?.();
    }
    syncActiveControlsWithOverlays();
  }

  function closeMissionStoryModal() {
    if (!missionStoryModal) return;
    missionStoryOpen = false;
    missionStoryModal.hidden = true;
    syncActiveControlsWithOverlays();
  }

  missionStoryContinueBtn?.addEventListener('click', () => {
    closeMissionStoryModal();
  });

  async function enterMission02Dungeon() {
    if (
      isEnteringMission02Dungeon ||
      mission02EnteredDungeon ||
      !missionManager.isMissionActive ||
      missionManager.currentMissionId !== 'mission-02'
    ) {
      return;
    }
    isEnteringMission02Dungeon = true;
    const m2Def = CAMPAIGN_MISSIONS.find((m) => m.id === 'mission-02');
    loadingScreen.show({
      missionLabel: m2Def?.label || 'MISSION 02',
      missionTitle: 'SUBTERRANEAN DUNGEON',
      statusText: 'LOADING NEXT MISSION...',
      detailText: 'Opening the Magic Gate passage...',
      progress: 0.18,
    });
    syncActiveControlsWithOverlays();

    try {
      closeMissionStoryModal();
      loadingScreen.setProgress(0.45, 'Constructing dungeon corridors & chambers...');
      await switchWorld('dungeon', { throwOnError: true });
      if (!missionManager.isMissionActive || missionManager.currentMissionId !== 'mission-02') {
        loadingScreen.hide();
        return;
      }
      mission02EnteredDungeon = true;
      missionManager.setObjectiveCompleted(0, true);
      combatController.setWeaponVisible(true);
      gangManager.snapToFormation(activeControlChar.root.position, activeControlChar.root.rotation.y);
      loadingScreen.setProgress(0.78, 'Awakening dungeon guardians...');
      await enemyWaveManager.startMissionWaves('mission-02');
      syncMission01QuestBanner();
      loadingScreen.setProgress(1, 'Ready');
      loadingScreen.hide();
      syncActiveControlsWithOverlays();
    } catch (error) {
      console.error('Failed to enter Dungeon for Mission 02:', error);
      loadingScreen.showError(
        `Unable to enter the Dungeon: ${error?.message || 'Scene transition error.'}`,
        {
          onRetry: () => {
            isEnteringMission02Dungeon = false;
            enterMission02Dungeon();
          },
          onReturnToMenu: () => {
            loadingScreen.hide();
            missionManager.exitMission();
          },
        }
      );
    } finally {
      isEnteringMission02Dungeon = false;
    }
  }

  function setEndingCaption(kicker, title, sub) {
    if (endingCinematicKicker) endingCinematicKicker.textContent = kicker;
    if (endingCinematicTitle) endingCinematicTitle.textContent = title;
    if (endingCinematicSub) endingCinematicSub.textContent = sub;
  }

  function clearAllLightningBolts() {
    while (postCreditLightningBolts.length > 0) {
      const bolt = postCreditLightningBolts.pop();
      if (bolt.group.parent) bolt.group.parent.remove(bolt.group);
      bolt.group.traverse((node) => {
        if (node.isLine || node.isMesh) {
          node.geometry?.dispose();
          node.material?.dispose();
        }
      });
    }
  }

  function playThunderRumble(strength = 1.0) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!postCreditAudioCtx) postCreditAudioCtx = new AudioCtx();
      if (postCreditAudioCtx.state === 'suspended') {
        postCreditAudioCtx.resume().catch(() => {});
      }
      const ctx = postCreditAudioCtx;
      const now = ctx.currentTime;
      const dur = 1.65;
      const sampleCount = Math.floor(ctx.sampleRate * dur);
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.55));
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, now);
      filter.frequency.exponentialRampToValueAtTime(65, now + dur);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22 * strength, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start(now);
      source.stop(now + dur);
    } catch {
      // Autoplay or audio subsystem unavailable — visual lightning still plays cleanly
    }
  }

  function spawnLightningBolt(targetX, targetZ) {
    const group = new THREE.Group();
    group.name = 'PostCreditLightningBolt';

    const buildPath = (startX, startY, startZ, endX, endY, endZ, segments, spread) => {
      const pts = [];
      for (let i = 0; i <= segments; i++) {
        const f = i / segments;
        const jitter = i === 0 || i === segments ? 0 : spread * (1 - f * 0.35);
        pts.push(
          new THREE.Vector3(
            startX + (endX - startX) * f + (Math.random() - 0.5) * jitter,
            startY + (endY - startY) * f,
            startZ + (endZ - startZ) * f + (Math.random() - 0.5) * jitter
          )
        );
      }
      return pts;
    };

    const startX = targetX + (Math.random() - 0.5) * 8;
    const startZ = targetZ + (Math.random() - 0.5) * 8;
    const mainPts = buildPath(startX, 58, startZ, targetX, 0.2, targetZ, 12, 4.6);

    const coreGeo = new THREE.BufferGeometry().setFromPoints(mainPts);
    const coreMat = new THREE.LineBasicMaterial({
      color: 0xf0f9ff,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    group.add(new THREE.Line(coreGeo, coreMat));

    // Thick glowing core segments for cinematic readability across the city skyline
    for (let i = 0; i < mainPts.length - 1; i++) {
      const a = mainPts[i];
      const b = mainPts[i + 1];
      const segVec = new THREE.Vector3().subVectors(b, a);
      const len = segVec.length();
      if (len < 0.01) continue;
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      const segGeo = new THREE.CylinderGeometry(0.18, 0.26, len, 5, 1);
      const segMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xe0f2fe : 0x7dd3fc,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const segMesh = new THREE.Mesh(segGeo, segMat);
      segMesh.position.copy(mid);
      segMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), segVec.normalize());
      group.add(segMesh);
    }

    // Add 2 jagged secondary branches
    for (let bIdx = 0; bIdx < 2; bIdx++) {
      const branchStart = mainPts[3 + bIdx * 3];
      if (!branchStart) continue;
      const branchPts = buildPath(
        branchStart.x,
        branchStart.y,
        branchStart.z,
        branchStart.x + (Math.random() - 0.5) * 14,
        branchStart.y - 10 - Math.random() * 8,
        branchStart.z + (Math.random() - 0.5) * 14,
        5,
        2.5
      );
      const brGeo = new THREE.BufferGeometry().setFromPoints(branchPts);
      const brMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      group.add(new THREE.Line(brGeo, brMat));
    }

    sceneManager.scene.add(group);
    postCreditLightningBolts.push({ group, age: 0, maxAge: 0.48 });
    postCreditFlashIntensity = 1.0;
    cityScene.setLightningFlash(1.0);
    playThunderRumble(0.85 + Math.random() * 0.35);
  }

  function restoreCharactersAfterTeaser() {
    player.model.visible = true;
    const ranger = gangManager.getPartyMembers().find((m) => m && m.id === 'female_ranger');
    if (ranger) ranger.model.visible = true;
  }

  function stopPostCreditClock() {
    if (postCreditClockTimer !== null) {
      window.clearInterval(postCreditClockTimer);
      postCreditClockTimer = null;
    }
  }

  function advancePostCreditPhase(nextPhase) {
    postCreditPhase = nextPhase;
    postCreditElapsed = 0;
    postCreditPhaseStartMs = performance.now();
  }

  function cancelPostCreditTeaser({ restoreCity = true } = {}) {
    postCreditRunId += 1;
    stopPostCreditClock();
    postCreditActive = false;
    postCreditPhase = 'none';
    postCreditElapsed = 0;
    postCreditPhaseStartMs = 0;
    postCreditLastTickMs = 0;
    postCreditCharIndex = 0;
    postCreditCharTimer = 0;
    postCreditFlashIntensity = 0;
    postCreditStrikesFired = 0;
    postCreditFinishing = false;
    clearAllLightningBolts();
    if (postCreditAudioCtx) {
      postCreditAudioCtx.close().catch(() => {});
      postCreditAudioCtx = null;
    }
    if (postCreditOverlay) {
      postCreditOverlay.hidden = true;
      postCreditOverlay.setAttribute('aria-hidden', 'true');
    }
    postCreditBlackout?.classList.remove('is-black');
    if (postCreditStage) {
      postCreditStage.hidden = true;
      postCreditStage.classList.remove('is-fading-out');
    }
    if (postCreditText) postCreditText.textContent = '';
    postCreditCursor?.classList.remove('is-hidden');
    if (restoreCity) {
      cityScene.setLightningFlash(0);
      cityScene.setNightAtmosphere(false);
      cityScene.setBossThreatAtmosphere(false);
      restoreCharactersAfterTeaser();
    }
  }

  async function finishPostCreditTeaserToTitle() {
    if (postCreditFinishing) return;
    postCreditFinishing = true;
    stopPostCreditClock();
    postCreditBlackout?.classList.add('is-black');
    cityEvacuationManager.clearAll();
    clearAllLightningBolts();
    cityScene.setLightningFlash(0);
    cityScene.setNightAtmosphere(false);
    cityScene.setBossThreatAtmosphere(false);
    restoreCharactersAfterTeaser();
    try {
      await cityScene.resetPortalShutdown?.();
    } catch (err) {
      console.warn('[post-credit] Could not reset MagicGate for title screen:', err);
    }
    cancelPostCreditTeaser({ restoreCity: false });
    isTriggeringFinalEnding = false;
    missionManager.exitMission();
    gameState.setPhase(GamePhase.TITLE);
    cityScene.setActivePhase(false);
    syncActiveControlsWithOverlays();
  }

  function stepPostCreditTeaserWallClock() {
    if (!postCreditActive || postCreditFinishing) return;
    const now = performance.now();
    const wallDelta = Math.min(0.25, Math.max(0, (now - (postCreditLastTickMs || now)) / 1000));
    postCreditLastTickMs = now;
    const t = Math.max(0, (now - postCreditPhaseStartMs) / 1000);
    postCreditElapsed = t;

    try {
      // Decay lightning bolts & sky flash using real wall-clock time
      for (let i = postCreditLightningBolts.length - 1; i >= 0; i--) {
        const bolt = postCreditLightningBolts[i];
        bolt.age += wallDelta;
        const life = Math.max(0, 1 - bolt.age / bolt.maxAge);
        bolt.group.traverse((node) => {
          if ((node.isLine || node.isMesh) && node.material) {
            node.material.opacity = life * (node.isMesh ? 0.92 : 1.0);
          }
        });
        if (bolt.age >= bolt.maxAge) {
          if (bolt.group.parent) bolt.group.parent.remove(bolt.group);
          bolt.group.traverse((node) => {
            if (node.isLine || node.isMesh) {
              node.geometry?.dispose();
              node.material?.dispose();
            }
          });
          postCreditLightningBolts.splice(i, 1);
        }
      }

      if (postCreditFlashIntensity > 0) {
        postCreditFlashIntensity = Math.max(0, postCreditFlashIntensity - wallDelta * 3.8);
        cityScene.setLightningFlash(postCreditFlashIntensity);
      }

      if (postCreditPhase === 'fade-in-black') {
        if (t >= 1.25) {
          player.model.visible = false;
          const ranger = gangManager.getPartyMembers().find((m) => m && m.id === 'female_ranger');
          if (ranger) ranger.model.visible = false;
          combatController.setWeaponVisible(false);
          cityScene.setNightAtmosphere(true);
          cityScene.setActivePhase(true);
          postCreditBlackout?.classList.remove('is-black');
          advancePostCreditPhase('night-city');
        }
      } else if (postCreditPhase === 'night-city') {
        const p = Math.min(1, t / 6.5);
        const ease = p * p * (3 - 2 * p);
        sceneManager.camera.position.set(
          30 - ease * 10,
          15.5 - ease * 2.2,
          30 + ease * 8
        );
        sceneManager.camera.lookAt(-5, 4.8, -2);

        const strikeSchedule = [
          { at: 1.1, x: -26, z: -20 },
          { at: 2.5, x: 16, z: -30 },
          { at: 3.9, x: -12, z: 24 },
          { at: 5.1, x: 26, z: -12 },
        ];
        while (
          postCreditStrikesFired < strikeSchedule.length &&
          t >= strikeSchedule[postCreditStrikesFired].at
        ) {
          const s = strikeSchedule[postCreditStrikesFired];
          spawnLightningBolt(s.x, s.z);
          postCreditStrikesFired++;
        }

        if (t >= 6.5) {
          clearAllLightningBolts();
          postCreditFlashIntensity = 0;
          cityScene.setLightningFlash(0);
          postCreditBlackout?.classList.add('is-black');
          advancePostCreditPhase('fade-to-text');
        }
      } else if (postCreditPhase === 'fade-to-text') {
        if (t >= 1.15) {
          if (postCreditStage) {
            postCreditStage.hidden = false;
            postCreditStage.classList.remove('is-fading-out');
          }
          if (postCreditText) postCreditText.textContent = '';
          postCreditCursor?.classList.remove('is-hidden');
          postCreditCharIndex = 0;
          postCreditCharTimer = 0;
          advancePostCreditPhase('typing');
        }
      } else if (postCreditPhase === 'typing') {
        const charInterval = 0.068;
        const targetIndex = Math.min(
          POST_CREDIT_MESSAGE.length,
          Math.floor(t / charInterval)
        );
        if (targetIndex !== postCreditCharIndex) {
          postCreditCharIndex = targetIndex;
          if (postCreditText) {
            postCreditText.textContent = POST_CREDIT_MESSAGE.slice(0, postCreditCharIndex);
          }
        }
        if (postCreditCharIndex >= POST_CREDIT_MESSAGE.length) {
          if (postCreditText) {
            postCreditText.textContent = POST_CREDIT_MESSAGE;
          }
          advancePostCreditPhase('hold');
        }
      } else if (postCreditPhase === 'hold') {
        if (t >= 3.0) {
          postCreditCursor?.classList.add('is-hidden');
          postCreditStage?.classList.add('is-fading-out');
          advancePostCreditPhase('fade-text');
        }
      } else if (postCreditPhase === 'fade-text') {
        if (t >= 1.2) {
          finishPostCreditTeaserToTitle();
        }
      }
    } catch (err) {
      console.error('[post-credit] Error during sequence step; advancing safely:', err);
      finishPostCreditTeaserToTitle();
    }
  }

  async function startPostCreditTeaser() {
    if (postCreditActive || postCreditFinishing) return;
    const myRunId = ++postCreditRunId;
    stopPostCreditClock();
    postCreditActive = true;
    postCreditCharIndex = 0;
    postCreditCharTimer = 0;
    postCreditFlashIntensity = 0;
    postCreditStrikesFired = 0;
    clearAllLightningBolts();
    advancePostCreditPhase('fade-in-black');
    postCreditLastTickMs = performance.now();

    exitPointerLockSafely();
    if (postCreditOverlay) {
      postCreditOverlay.hidden = false;
      postCreditOverlay.setAttribute('aria-hidden', 'false');
    }
    if (postCreditStage) {
      postCreditStage.hidden = true;
      postCreditStage.classList.remove('is-fading-out');
    }
    if (postCreditText) postCreditText.textContent = '';
    postCreditCursor?.classList.remove('is-hidden');
    if (postCreditBlackout) {
      postCreditBlackout.classList.remove('is-black');
      void postCreditBlackout.offsetWidth;
      postCreditBlackout.classList.add('is-black');
    }

    // Start dedicated wall-clock sequence controller immediately so transitions never stall
    // on low FPS, SwiftShader software WebGL pacing, or clamped render-loop deltas.
    postCreditClockTimer = window.setInterval(stepPostCreditTeaserWallClock, 50);

    if (currentWorldId !== 'city') {
      try {
        await switchWorld('city', { throwOnError: true });
      } catch (err) {
        console.warn('[post-credit] City unavailable for teaser; proceeding to title:', err);
        if (postCreditRunId === myRunId) {
          await finishPostCreditTeaserToTitle();
        }
        return;
      }
    }
    if (postCreditRunId !== myRunId || !postCreditActive) return;
    cityEvacuationManager.clearAll();
    cityScene.setActivePhase(true);
    syncActiveControlsWithOverlays();
  }

  postCreditSkipBtn?.addEventListener('click', () => {
    if (postCreditActive) {
      finishPostCreditTeaserToTitle();
    }
  });

  function updatePostCreditTeaser(_delta, _elapsed) {
    // Camera & bolt visual smoothness: keep synced with wall-clock controller
    stepPostCreditTeaserWallClock();
  }

  function finishEndingCinematic() {
    if (!endingCinematicActive) return;
    endingCinematicActive = false;
    endingCinematicPhase = 'none';
    endingCinematicElapsed = 0;
    endingSparkleTimer = 0;
    if (endingCinematicHud) endingCinematicHud.hidden = true;
    exitPointerLockSafely();
    finalEndingScreen?.open({ triggerPostCredits: true });
    syncActiveControlsWithOverlays();
  }

  function cancelEndingCinematic() {
    endingCinematicActive = false;
    endingCinematicPhase = 'none';
    endingCinematicElapsed = 0;
    endingSparkleTimer = 0;
    if (endingCinematicHud) endingCinematicHud.hidden = true;
  }

  endingCinematicSkipBtn?.addEventListener('click', () => {
    if (endingCinematicActive) finishEndingCinematic();
  });

  function updateEndingCinematic(delta, elapsed) {
    endingCinematicElapsed += delta;
    const t = endingCinematicElapsed;
    const cam = sceneManager.camera;
    const heroPos = player.root.position;
    const lerp = (a, b, f) => a + (b - a) * f;
    cityEvacuationManager.update(delta, elapsed, { enemies: [], heroPosition: heroPos });

    // Subtle celebration sparkles during the citizen celebration phase (reuses CombatEffects)
    if (endingCinematicPhase === 'celebrate') {
      endingSparkleTimer -= delta;
      if (endingSparkleTimer <= 0) {
        endingSparkleTimer = 0.65;
        combatEffects.spawnHitParticles(
          {
            x: heroPos.x + (Math.random() - 0.5) * 6.5,
            y: heroPos.y + 2.4 + Math.random() * 1.4,
            z: heroPos.z + (Math.random() - 0.5) * 6.5,
          },
          Math.random() < 0.5 ? 0xfbbf24 : 0x38bdf8,
          14
        );
      }
    }

    if (endingCinematicPhase === 'portal') {
      const p = Math.min(1, t / 4.2);
      const ease = p * p * (3 - 2 * p);
      // Frame Hero & Female Ranger watching the West Avenue Magic Gate dissolve gradually
      cam.position.set(
        lerp(-4.5, -7.8, ease),
        lerp(4.4, 3.6, ease),
        lerp(6.8, 5.2, ease)
      );
      cam.lookAt(lerp(-16.5, -19.2, ease), 2.3, 0.0);
      if (cityScene.isPortalShutdownComplete() || t >= 5.2) {
        endingCinematicPhase = 'celebrate';
        endingCinematicElapsed = 0;
        endingSparkleTimer = 0.15;
        // Turn Hero & Female Ranger gracefully toward the gathered celebrating citizens
        player.root.rotation.y = Math.PI * 0.5;
        const ranger = gangManager.getPartyMembers().find((m) => m && m.id === 'female_ranger');
        if (ranger) ranger.root.rotation.y = Math.PI * 0.45;
        cityEvacuationManager.startVictoryCelebration(heroPos, player.loadedAnimationClips);
        setEndingCaption(
          'THE LAST SYSTEM RESTORED',
          'THE CITY CELEBRATES',
          'The portal is gone forever. Citizens gather to cheer and thank their heroes.'
        );
      }
    } else if (endingCinematicPhase === 'celebrate') {
      const p = Math.min(1, t / 5.2);
      const angle = -0.35 + p * 0.85;
      const dist = lerp(9.6, 8.2, p);
      cam.position.set(
        heroPos.x + 2.0 + Math.cos(angle) * dist * 0.35,
        lerp(3.1, 2.7, p),
        heroPos.z + Math.sin(angle) * dist
      );
      cam.lookAt(heroPos.x + 1.8, heroPos.y + 1.45, heroPos.z + 0.1);
      if (p >= 1) {
        finishEndingCinematic();
      }
    }
  }

  async function triggerFinalCampaignEnding() {
    if (
      isTriggeringFinalEnding ||
      endingCinematicActive ||
      postCreditActive ||
      !missionManager.canEnterFinalEndingSeal() ||
      finalEndingScreen?.isOpen
    ) {
      return false;
    }
    // Clean up any leftover cinematic timers, lightning bolts, or audio from a previous run
    cancelEndingCinematic();
    cancelPostCreditTeaser({ restoreCity: false });
    isTriggeringFinalEnding = true;
    const completed = missionManager.markCampaignCompleted();
    if (!completed) {
      isTriggeringFinalEnding = false;
      return false;
    }
    postBossPortalMode = false;
    updateGatePrompt(false);
    exitPointerLockSafely();
    missionResultOverlay?.render(missionManager.getSnapshot(), { suppressOverlay: true });

    try {
      loadingScreen.show({
        missionLabel: 'EPILOGUE',
        missionTitle: 'RETURNING TO THE CITY',
        statusText: 'Loading environment...',
        detailText: 'Assembling the four fragments to collapse the portal...',
        progress: null,
      });
      syncActiveControlsWithOverlays();

      enemyWaveManager.clearAll();
      cityEvacuationManager.clearAll();
      // Load City environment and civilian models concurrently for faster return-to-city transition
      await Promise.all([
        switchWorld('city', { throwOnError: true }),
        cityEvacuationManager.preloadAssets(),
      ]);
      cityScene.setBossThreatAtmosphere(false);
      cityScene.setActivePhase(true);

      // Position Hero prominently & Female Ranger beside him facing the dissolving Magic Gate
      const heroX = -9.5;
      const heroZ = 0.0;
      const heroY = cityScene.getGroundHeight(heroX, heroZ);
      activeControlChar = player;
      player.root.position.set(heroX, heroY, heroZ);
      player.root.rotation.y = -Math.PI * 0.5;
      player.model.visible = true;
      player.revive?.();
      combatController.setWeaponVisible(false);

      const ranger = gangManager.getPartyMembers().find((m) => m && m.id === 'female_ranger');
      if (ranger) {
        const rz = 2.1;
        const rx = -8.6;
        ranger.root.position.set(rx, cityScene.getGroundHeight(rx, rz), rz);
        ranger.root.rotation.y = -Math.PI * 0.55;
        ranger.model.visible = true;
        ranger.revive?.();
      }

      await cityScene.resetPortalShutdown();
      cityScene.startPortalShutdown(4.2);
      endingCinematicActive = true;
      endingCinematicPhase = 'portal';
      endingCinematicElapsed = 0;
      setEndingCaption(
        'MISSION 05 COMPLETE',
        'THE PORTAL COLLAPSES',
        'All four fragments synchronized. The dimensional breach fades from the city.'
      );
      if (endingCinematicHud) endingCinematicHud.hidden = false;
      loadingScreen.hide();
      syncActiveControlsWithOverlays();
      return true;
    } catch (err) {
      console.error('[ending] Failed to launch return-to-city celebration:', err);
      loadingScreen.hide();
      cancelEndingCinematic();
      finalEndingScreen?.open();
      syncActiveControlsWithOverlays();
      return true;
    }
  }

  async function enterNextMissionFromPortal(nextMissionId) {
    if (
      isTransitioningNextMission ||
      missionManager.isStarting ||
      isWorldTransitioning ||
      !nextMissionId ||
      !missionManager.canEnterExitPortal() ||
      !postBossPortalMode
    ) {
      return;
    }
    const expectedNext = missionManager.getMissionDefinition(missionManager.currentMissionId)?.nextMissionId;
    if (!expectedNext || expectedNext !== nextMissionId) {
      return;
    }
    if (!missionProgressStore.isPlayable(nextMissionId)) {
      return;
    }

    missionManager.markNextMissionEntered();
    if (activeTeam) {
      TeamApiClient.enterPortal(missionManager.currentMissionId).catch(() => {});
    }
    const nextMission = CAMPAIGN_MISSIONS.find((m) => m.id === nextMissionId);
    isTransitioningNextMission = true;
    postBossPortalMode = false;
    updateGatePrompt(false);
    thirdPersonController.setEnabled(false);
    combatController.setEnabled(false);
    combatController.reset();
    gangManager.setActive(false);

    const runPortalLoad = async () => {
      loadingScreen.show({
        missionLabel: nextMission?.label || '',
        missionTitle: nextMission?.title || nextMissionId.toUpperCase(),
        statusText: 'LOADING NEXT MISSION...',
        detailText: 'Stepping through the dimensional gate...',
        progress: 0.14,
      });
      syncActiveControlsWithOverlays();
      await missionManager.startMission(nextMissionId, { preservePartyState: true });
      loadingScreen.setProgress(1, 'Ready');
      loadingScreen.hide();
      syncActiveControlsWithOverlays();
    };

    try {
      await runPortalLoad();
    } catch (error) {
      console.error(`Failed to transition via portal to ${nextMissionId}:`, error);
      loadingScreen.showError(
        `Failed to load ${nextMission ? `${nextMission.label} – ${nextMission.title}` : nextMissionId}: ${error?.message || 'Scene loading error.'}`,
        {
          onRetry: async () => {
            if (isTransitioningNextMission || missionManager.isStarting) return;
            isTransitioningNextMission = true;
            try {
              await runPortalLoad();
            } catch (retryErr) {
              console.error(`Retry failed for ${nextMissionId}:`, retryErr);
              loadingScreen.showError(
                `Retry failed: ${retryErr?.message || 'Unable to load destination mission.'}`,
                {
                  onRetry: null,
                  onReturnToMenu: () => {
                    loadingScreen.hide();
                    missionManager.exitMission();
                  },
                }
              );
            } finally {
              isTransitioningNextMission = false;
            }
          },
          onReturnToMenu: () => {
            loadingScreen.hide();
            missionManager.exitMission();
          },
        }
      );
    } finally {
      isTransitioningNextMission = false;
    }
  }

  async function prepareMissionWorld(mission, { preservePartyState = false } = {}) {
    bossCompletionTimer = -1;
    mission02PortalSequenceTimer = -1;
    mission02PortalReady = false;
    mission02EnteredDungeon = false;
    isEnteringMission02Dungeon = false;
    postBossPortalMode = false;
    isTransitioningNextMission = false;
    cancelEndingCinematic();
    cancelPostCreditTeaser();
    isTriggeringFinalEnding = false;
    mission04ClueDiscovered = false;
    mission04ExitSequenceTimer = -1;
    missionChallengeModal?.close({ resetDraftResult: true });
    pauseMenu?.close();
    finalEndingScreen?.close();
    missionResultOverlay.resetDismissed();
    closeMissionStoryModal();
    cityScene.setBossThreatAtmosphere(false);
    enemyWaveManager.clearAll();
    cityEvacuationManager.clearAll();

    const targetWorld = mission.worldId || 'city';
    if (loadingScreen.isVisible) {
      loadingScreen.setProgress(null, 'Loading environment, characters and enemies...');
    }

    // Kick off independent party, environment, enemy, and civilian asset loads concurrently
    const partyAndEnvPromise =
      targetWorld === 'city' ? ensureStartupAssetsReady() : ensurePartyReady();
    const enemyPreloadPromise =
      mission.id !== 'mission-02'
        ? enemyWaveManager.preloadMissionAssets(mission.id)
        : Promise.resolve();
    const civilianPreloadPromise =
      mission.id === 'mission-01' ? cityEvacuationManager.preloadAssets() : Promise.resolve();

    // Ensure party assets complete before switching worlds if spawning into non-city world
    await partyAndEnvPromise;
    if (currentWorldId !== targetWorld) {
      if (loadingScreen.isVisible) {
        loadingScreen.setProgress(null, `Loading ${mission.title} environment...`);
      }
      await switchWorld(targetWorld, { throwOnError: true });
    }
    await Promise.all([enemyPreloadPromise, civilianPreloadPromise]);

    if (loadingScreen.isVisible) {
      loadingScreen.setProgress(null, 'Preparing mission...');
    }

    const preservedSlot = preservePartyState ? activePartySlot : 0;
    const preservedMemberStats = preservePartyState
      ? gangManager.getPartyMembers().map((m) => ({
          id: m?.id,
          health: m?.health,
          maxHealth: m?.maxHealth,
          alive: Boolean(m?.isAlive?.()),
        }))
      : null;

    if (preservePartyState && preservedMemberStats) {
      damageSystem.reset();
      magicProjectileManager.clearAll();
      progressionManager.clearSessionEnemyCache();
      inventoryManager.clearSessionEnemyCache();
      combatController.reset();
      for (const m of gangManager.getPartyMembers()) {
        const snap = preservedMemberStats.find((s) => s.id === m?.id);
        if (m && snap) {
          m.maxHealth = snap.maxHealth;
          m.health = snap.alive ? Math.max(1, Math.min(snap.maxHealth, snap.health)) : 0;
        }
      }
      if (activePartySlot !== preservedSlot) {
        switchActivePartyMember(preservedSlot, { allowInjured: true });
      }
      gameState.setPlayerVitals(activeControlChar.health, activeControlChar.maxHealth);
      syncPartyHudSnapshot();
    } else {
      // Ensure Hero leads from spawn point
      if (activeControlChar !== player) {
        switchActivePartyMember(0, { allowInjured: true });
      }
      restartEncounter();
    }

    const leadChar = activeControlChar;
    if (targetWorld === 'city') {
      await cityScene.resetPortalShutdown?.();
      if (mission.id === 'mission-02') {
        // Place Hero & companions along West Avenue looking straight toward the awakened Magic Gate
        const spawnY = cityScene.getGroundHeight(-10.5, 0.0);
        leadChar.root.position.set(-10.5, spawnY, 0.0);
        leadChar.root.rotation.y = -Math.PI / 2;
        thirdPersonController.snapToPlayer({ yaw: Math.PI / 2, pitch: 0.22 });
      } else {
        const spawnY = cityScene.getGroundHeight(12.0, 12.0);
        leadChar.root.position.set(12.0, spawnY, 12.0);
        leadChar.root.rotation.y = Math.PI;
        thirdPersonController.snapToPlayer({ yaw: 0, pitch: 0.28 });
      }
    } else if (targetWorld === 'ancientTemple' && ancientTempleScene) {
      leadChar.root.position.copy(ancientTempleScene.spawnPosition);
      leadChar.root.rotation.y = ancientTempleScene.spawnYaw;
      thirdPersonController.snapToPlayer({ yaw: 0, pitch: 0.24 });
    } else if (targetWorld === 'fortress' && fortressScene) {
      leadChar.root.position.copy(fortressScene.spawnPosition);
      leadChar.root.rotation.y = fortressScene.spawnYaw;
      thirdPersonController.snapToPlayer({ yaw: 0, pitch: 0.24 });
    } else if (targetWorld === 'darkForest' && darkForestScene) {
      leadChar.root.position.copy(darkForestScene.spawnPosition);
      leadChar.root.rotation.y = darkForestScene.spawnYaw;
      thirdPersonController.snapToPlayer({ yaw: 0, pitch: 0.24 });
    } else if (dungeonScene) {
      leadChar.root.position.copy(dungeonScene.spawnPosition);
      leadChar.root.rotation.y = dungeonScene.spawnYaw;
      thirdPersonController.snapToPlayer({ yaw: 0, pitch: 0.24 });
    }

    combatController.setWeaponVisible(true);
    gangManager.snapToFormation(leadChar.root.position, leadChar.root.rotation.y);

    if (loadingScreen.isVisible) {
      loadingScreen.setProgress(null, 'Preparing mission...');
    }

    if (mission.id === 'mission-01') {
      const totalWaveEnemies = MISSION_01_WAVES.reduce((sum, w) => sum + w.spawns.length, 0);
      missionManager.setCompletionRequirements({
        requiredEnemiesRemaining: totalWaveEnemies,
        bossRequired: true,
      });
      await Promise.all([
        enemyWaveManager.startMissionWaves('mission-01'),
        cityEvacuationManager.startMissionEvacuation('mission-01', player.loadedAnimationClips),
      ]);
    } else if (mission.id === 'mission-02') {
      const totalDungeonEnemies = MISSION_02_WAVES.reduce((sum, w) => sum + w.spawns.length, 0);
      missionManager.setCompletionRequirements({
        requiredEnemiesRemaining: totalDungeonEnemies,
        bossRequired: true,
      });
      syncMission01QuestBanner();
      openMissionStoryModal({
        badge: 'MISSION 02 // ENTER THE DUNGEON',
        title: 'THE AWAKENED GATE',
        body: 'After defending the city from the monster invasion, the Hero traces the abyssal breach back to the Magic Gate. Its rune ring activates—opening a passage into a deep underground dungeon.',
        dialogue:
          'FEMALE RANGER: "The gate is resonating. Stay sharp—we must fight all the way through the dungeon depths to break the seal at the end."',
        cta: 'APPROACH THE GATE',
      });
    } else if (mission.id === 'mission-03') {
      const totalForestEnemies = MISSION_03_WAVES.reduce((sum, w) => sum + w.spawns.length, 0);
      missionManager.setCompletionRequirements({
        requiredEnemiesRemaining: totalForestEnemies,
        bossRequired: true,
      });
      await enemyWaveManager.startMissionWaves('mission-03');
      syncMission01QuestBanner();
      hud.showBossBanner({
        tag: 'MISSION 03',
        title: 'THE DARK FOREST',
        sub: 'CLEAR THE CORRUPTED TERRITORIES AND DEFEAT THE FOREST BOSS',
        durationMs: 2600,
      });
    } else if (mission.id === 'mission-04') {
      const totalTempleEnemies = MISSION_04_WAVES.reduce((sum, w) => sum + w.spawns.length, 0);
      missionManager.setCompletionRequirements({
        requiredEnemiesRemaining: totalTempleEnemies,
        bossRequired: true,
      });
      await enemyWaveManager.startMissionWaves('mission-04');
      syncMission01QuestBanner();
      hud.showBossBanner({
        tag: 'MISSION 04',
        title: 'THE HIDDEN TRUTH',
        sub: 'UNCOVER THE ANCIENT ORIGIN CIPHER AND DEFEAT THE SANCTUM CONSTRUCT',
        durationMs: 2600,
      });
    } else if (mission.id === 'mission-05') {
      const totalFortressEnemies = MISSION_05_WAVES.reduce((sum, w) => sum + w.spawns.length, 0);
      missionManager.setCompletionRequirements({
        requiredEnemiesRemaining: totalFortressEnemies,
        bossRequired: true,
      });
      await enemyWaveManager.startMissionWaves('mission-05');
      syncMission01QuestBanner();
      hud.showBossBanner({
        tag: 'MISSION 05 // FINAL CONFRONTATION',
        title: 'THE ASHEN FORTRESS',
        sub: 'CLEAR ALL FIVE SECTORS AND DEFEAT MALAKOR, THE ASHEN KING',
        durationMs: 2800,
      });
    }
    if (loadingScreen.isVisible) {
      loadingScreen.setProgress(0.96, 'Finalizing scene & party deployment...');
    }
    gameState.setPhase(GamePhase.ACTIVE);
    syncActiveControlsWithOverlays();
  }

  const missionManager = new MissionManager({
    progressStore: missionProgressStore,
    onPrepareWorld: prepareMissionWorld,
    onExitToMissions: () => {
      bossCompletionTimer = -1;
      mission02PortalSequenceTimer = -1;
      mission02PortalReady = false;
      mission02EnteredDungeon = false;
      isEnteringMission02Dungeon = false;
      postBossPortalMode = false;
      isTransitioningNextMission = false;
      cancelEndingCinematic();
      cancelPostCreditTeaser();
      isTriggeringFinalEnding = false;
      mission04ClueDiscovered = false;
      mission04ExitSequenceTimer = -1;
      finalEndingScreen?.close();
      missionResultOverlay.resetDismissed();
      closeMissionStoryModal();
      cityScene.setBossThreatAtmosphere(false);
      enemyWaveManager.clearAll();
      cityEvacuationManager.clearAll();
      magicProjectileManager.clearAll();
      gameState.setQuest({
        label: 'ACTIVE DIRECTIVE',
        title: 'Sanctuary Perimeter',
        objective: 'Explore the city sector and inspect the Magic Gate.',
      });
      loadingScreen.hide();
      pauseMenu?.close();
      missionChallengeModal?.close({ resetDraftResult: true });
      missionSelectScreen.refreshStatuses();
      gameState.setPhase(GamePhase.MISSIONS);
    },
    onQuestUpdate: (quest) => {
      if (syncMission01QuestBanner()) return;
      gameState.setQuest(quest);
    },
  });

  const handleMissionRetry = async () => {
    if (missionManager.isStarting || isWorldTransitioning || isTransitioningNextMission) return;
    pauseMenu?.close();
    const retryMission = missionManager.getMissionDefinition(missionManager.currentMissionId);
    if (retryMission) {
      loadingScreen.show({
        missionLabel: retryMission.label,
        missionTitle: retryMission.title,
        statusText: 'LOADING MISSION...',
        detailText: 'Resetting sector & encounters...',
        progress: 0.15,
      });
      syncActiveControlsWithOverlays();
    }
    try {
      await missionManager.retryMission();
      loadingScreen.setProgress(1, 'Ready');
      loadingScreen.hide();
      syncActiveControlsWithOverlays();
    } catch (err) {
      console.error('Failed to retry mission:', err);
      loadingScreen.showError(err?.message || 'Unable to reload mission.', {
        onRetry: handleMissionRetry,
        onReturnToMenu: () => {
          loadingScreen.hide();
          missionManager.exitMission();
        },
      });
    }
  };

  missionChallengeModal = new PythonChallengeModal({
    root: document.getElementById('mission-py-modal'),
    onValidateSubmission: async (missionId, code) => {
      if (!activeTeam) return null; // Sandbox (?play=1) uses local PythonSandbox
      const serverRes = await TeamApiClient.submitChallenge({ missionId, code });
      if (serverRes?.missionProgress) {
        _suppressTeamSync = true;
        try {
          missionProgressStore.setStorageKey(
            `${MISSION_PROGRESS_STORAGE_KEY}__${activeTeam.teamId}`,
            serverRes.missionProgress
          );
        } finally {
          _suppressTeamSync = false;
        }
      }
      return serverRes?.result || null;
    },
    onPassed: (missionId, validationResult) => {
      if (missionManager.currentMissionId !== missionId) return { ok: false, reason: 'MISSION_ID_MISMATCH' };
      const res = missionManager.confirmChallengePassed(validationResult);
      if (!res.ok) return res;
      if (missionManager.currentMissionId === 'mission-02' && currentWorldId === 'dungeon' && dungeonScene && !mission02PortalReady) {
        dungeonScene.spawnExitPortalAt();
        mission02PortalReady = true;
      }
      if (missionManager.currentMissionId === 'mission-04' && currentWorldId === 'ancientTemple' && ancientTempleScene) {
        ancientTempleScene.revealExitGate();
      }
      claimVerifiedMissionCompletionRewards(missionId);
      syncMission01QuestBanner();
      return res;
    },
    onProceedAfterPass: () => {
      missionResultOverlay?.resetDismissed();
      missionResultOverlay?.render(missionManager.getSnapshot(), {
        rewardSummary: lastMissionRewardById.get(missionManager.currentMissionId) || null,
      });
      syncActiveControlsWithOverlays();
    },
    onCancel: () => {
      missionResultOverlay?.resetDismissed();
      missionResultOverlay?.render(missionManager.getSnapshot(), {
        rewardSummary: lastMissionRewardById.get(missionManager.currentMissionId) || null,
      });
      syncActiveControlsWithOverlays();
    },
  });

  missionResultOverlay = new MissionResultOverlay({
    root: missionResultRoot,
    onRetry: handleMissionRetry,
    onOpenChallenge: (missionId) => {
      const targetId = missionId || missionManager.currentMissionId;
      if (!targetId || missionManager.state !== MissionStatus.COMPLETED || missionManager.challengePassed) {
        return;
      }
      if (targetId === 'mission-05' && !missionManager.canOpenFinalAssemblyChallenge()) {
        missionResultOverlay.render(missionManager.getSnapshot());
        return;
      }
      missionResultOverlay.render(missionManager.getSnapshot(), { suppressOverlay: true });
      missionChallengeModal.open(targetId, {
        previouslyPassed: missionProgressStore.isChallengePassed(targetId),
        collectedFragments: missionProgressStore.getCollectedFragments(),
        missingFragments: missionProgressStore.getMissingFragments(),
        hasAllFragments: missionProgressStore.hasAllFragments(),
      });
      syncActiveControlsWithOverlays();
    },
    onExploreExitGate: () => {
      const mid = missionManager.currentMissionId;
      if (mid === 'mission-05') {
        if (!missionManager.canEnterFinalEndingSeal()) return;
        postBossPortalMode = true;
        triggerFinalCampaignEnding();
        return;
      }
      if (!missionManager.canEnterExitPortal()) {
        return;
      }
      postBossPortalMode = true;
      if (mid === 'mission-02' && currentWorldId === 'dungeon' && dungeonScene && !mission02PortalReady) {
        dungeonScene.spawnExitPortalAt();
        mission02PortalReady = true;
      }
      if (mid === 'mission-04' && currentWorldId === 'ancientTemple' && ancientTempleScene) {
        ancientTempleScene.revealExitGate();
      }
      syncMission01QuestBanner();
      syncActiveControlsWithOverlays();
    },
    onReturnToMissions: () => {
      missionManager.exitMission();
    },
  });

  const launchMissionFromMenu = async (missionId) => {
    if (missionManager.isStarting || isWorldTransitioning || isTransitioningNextMission) {
      return;
    }
    const mission = CAMPAIGN_MISSIONS.find((m) => m.id === missionId);
    missionSelectScreen.setLaunching(true);
    loadingScreen.show({
      missionLabel: mission?.label || '',
      missionTitle: mission?.title || missionId.toUpperCase(),
      statusText: 'LOADING MISSION...',
      detailText: 'Preparing world & party...',
      progress: 0.14,
    });
    syncActiveControlsWithOverlays();

    try {
      const launched = await missionManager.startMission(missionId);
      if (!launched) {
        loadingScreen.hide();
        missionSelectScreen.setLaunching(
          false,
          'LAUNCH BLOCKED // Selected mission is locked or unavailable.'
        );
        syncActiveControlsWithOverlays();
        return;
      }
      loadingScreen.setProgress(1, 'Ready');
      loadingScreen.hide();
      missionSelectScreen.setLaunching(false);
      syncActiveControlsWithOverlays();
    } catch (error) {
      console.error('Failed to start mission:', error);
      loadingScreen.showError(
        `Failed to load ${mission ? `${mission.label} – ${mission.title}` : missionId}: ${error?.message || 'Asset load error.'}`,
        {
          onRetry: async () => {
            await launchMissionFromMenu(missionId);
          },
          onReturnToMenu: () => {
            loadingScreen.hide();
            missionSelectScreen.setLaunching(false);
            missionSelectScreen.refreshStatuses();
            gameState.setPhase(GamePhase.MISSIONS);
            syncActiveControlsWithOverlays();
          },
        }
      );
    }
  };

  const missionSelectScreen = new MissionSelectScreen({
    root: missionRoot,
    transitionOverlay: phaseTransitionFx,
    getMissionStatus: (missionId) => missionProgressStore.getStatus(missionId),
    onStartMission: launchMissionFromMenu,
    onBackToHome: () => {
      gameState.setPhase(GamePhase.TITLE);
    },
    onOpenEvolution: () => {
      evolutionScreen?.open();
    },
    onOpenInventory: () => {
      inventoryScreen?.open();
    },
  });

  function openGamePauseMenu() {
    if (
      gameState.phase !== GamePhase.ACTIVE ||
      isWorldTransitioning ||
      isTransitioningNextMission ||
      loadingScreen.isVisible ||
      missionStoryOpen ||
      Boolean(teamLoginScreen?.isVisible) ||
      Boolean(pauseMenu?.isOpen) ||
      Boolean(finalEndingScreen?.isOpen) ||
      postCreditActive ||
      Boolean(missionChallengeModal?.isOpen) ||
      Boolean(inventoryScreen?.isOpen) ||
      Boolean(evolutionScreen?.isOpen)
    ) {
      return false;
    }
    const isResultBlocking =
      (missionManager.state === MissionStatus.COMPLETED && !postBossPortalMode) ||
      missionManager.state === MissionStatus.FAILED;
    if (isResultBlocking) return false;

    exitPointerLockSafely();
    const activeMission = missionManager.getMissionDefinition(missionManager.currentMissionId);
    pauseMenu.open({
      missionLabel: activeMission?.label || '',
      missionTitle: activeMission?.title || (currentWorldId === 'dungeon' ? 'DUNGEON SECTOR' : 'SANCTUARY CITY'),
      hasActiveMission: missionManager.hasActiveContext,
    });
    syncActiveControlsWithOverlays();
    return true;
  }

  function closeGamePauseMenu() {
    if (!pauseMenu?.isOpen) return;
    pauseMenu.close();
    syncActiveControlsWithOverlays();
  }

  finalEndingScreen = new FinalEndingScreen({
    root: document.getElementById('final-ending-overlay'),
    creditsDurationMs: 7000,
    onReturnToMissions: () => {
      cancelPostCreditTeaser();
      missionManager.exitMission();
    },
    onReturnToTitle: () => {
      cancelPostCreditTeaser();
      missionManager.exitMission();
      gameState.setPhase(GamePhase.TITLE);
    },
    onCreditsComplete: () => {
      startPostCreditTeaser();
    },
  });

  pauseMenu = new PauseMenu({
    root: document.getElementById('pause-menu-overlay'),
    onResume: () => {
      syncActiveControlsWithOverlays();
    },
    onRestart: async () => {
      if (missionManager.hasActiveContext) {
        await handleMissionRetry();
      } else {
        restartEncounter();
        syncActiveControlsWithOverlays();
      }
    },
    onMainMenu: () => {
      if (missionManager.hasActiveContext) {
        missionManager.exitMission();
      } else {
        gameState.setPhase(GamePhase.MISSIONS);
      }
    },
    onEndSession: async () => {
      await handleEndTeamSession();
    },
  });

  function syncActiveControlsWithOverlays() {
    const isResultBlocking =
      (missionManager.state === MissionStatus.COMPLETED && !postBossPortalMode) ||
      missionManager.state === MissionStatus.FAILED;
    const isOverlayOpen =
      Boolean(teamLoginScreen?.isVisible) ||
      Boolean(pauseMenu?.isOpen) ||
      Boolean(finalEndingScreen?.isOpen) ||
      Boolean(evolutionScreen?.isOpen) ||
      Boolean(inventoryScreen?.isOpen) ||
      Boolean(missionChallengeModal?.isOpen) ||
      missionStoryOpen ||
      loadingScreen.isVisible;
    const isActive = gameState.phase === GamePhase.ACTIVE;
    const activeControlEnabled =
      isActive &&
      !endingCinematicActive &&
      !postCreditActive &&
      !isWorldTransitioning &&
      !isTransitioningNextMission &&
      !isResultBlocking &&
      !isOverlayOpen;
    const combatAllowed =
      activeControlEnabled && missionManager.state !== MissionStatus.COMPLETED && bossCompletionTimer < 0;
    const keepWebGLForCinematic = endingCinematicActive || postCreditActive;
    const shouldPauseWebGL = !isActive || isOverlayOpen || (isResultBlocking && !keepWebGLForCinematic);
    if (!activeControlEnabled) {
      exitPointerLockSafely();
    }
    sceneManager.setPaused(shouldPauseWebGL);
    thirdPersonController.setEnabled(activeControlEnabled);
    combatController.setEnabled(combatAllowed);
    gangManager.setActive(
      isActive &&
        !endingCinematicActive &&
        !postCreditActive &&
        !isWorldTransitioning &&
        !isTransitioningNextMission &&
        !isResultBlocking &&
        !isOverlayOpen
    );
  }

  evolutionScreen = new EvolutionScreen({
    root: evolutionRoot,
    progressionManager,
    getCharacterVitals: (characterId) => {
      const m = gangManager.getPartyMembers().find((member) => member?.id === characterId);
      const fallbackMax = progressionManager.getCharacterMaxHp(characterId);
      return {
        currentHp: m ? m.health : fallbackMax,
        maxHp: m ? m.maxHealth : fallbackMax,
      };
    },
    onOpenHpChallenge: (characterId, preview) => {
      if (!preview || preview.isMaxed || !preview.hasEnoughPoints) return;
      const challenge = getHpUpgradeChallenge(characterId, preview.nextRank);
      if (!challenge || !missionChallengeModal) return;
      missionChallengeModal.openCustomChallenge(challenge, {
        draftKey: `${characterId}:hp_r${preview.nextRank}`,
        autoAdvanceOnPass: false,
        passBannerSuffix: 'PYTHON VALIDATION PASSED — CLICK PROCEED TO CONFIRM UPGRADE',
        continueButtonLabel: 'PROCEED TO CONFIRM UPGRADE →',
        onValidateSubmission: async (_key, code) => {
          if (!activeTeam) return null;
          const res = await TeamApiClient.submitHpChallenge({ characterId, code });
          if (res?.rpgState) applyServerRpgState(res.rpgState);
          return res?.result || null;
        },
        onPassed: () => {
          if (!activeTeam) {
            progressionManager.markHpChallengeValidated(characterId, preview.nextRank);
          }
        },
        onProceedAfterPass: () => {
          evolutionScreen.render(progressionManager.getSnapshot());
          syncActiveControlsWithOverlays();
        },
        onCancel: () => {
          evolutionScreen.render(progressionManager.getSnapshot());
          syncActiveControlsWithOverlays();
        },
      });
      syncActiveControlsWithOverlays();
    },
    onConfirmHpUpgrade: async (characterId, expectedNextRank) => {
      if (!activeTeam) return null;
      const res = await TeamApiClient.confirmHpUpgrade({ characterId, expectedNextRank });
      if (res?.rpgState) applyServerRpgState(res.rpgState);
      return res;
    },
    onPurchaseSkillUpgrade: async (track, upgradeId) => {
      if (!activeTeam) return false;
      const res = await TeamApiClient.purchaseSkillUpgrade({ track, upgradeId });
      if (res?.rpgState) applyServerRpgState(res.rpgState);
      return true;
    },
    onClose: () => {
      syncActiveControlsWithOverlays();
    },
  });

  // Mission challenges & exact four code fragments are canonically configured in pythonChallengesCatalog.js.
  // Remove obsolete placeholder override call that wrote INITIALIZE/VALIDATE/EXECUTE/CONNECT/RESTORE.

  progressionManager.onHpUpgrade(({ characterId, gain, newMaxHp }) => {
    const member = gangManager.getPartyMembers().find((m) => m?.id === characterId);
    if (member) {
      member.maxHealth = newMaxHp;
      if (member.isAlive?.()) {
        member._healthFloat = Math.min(newMaxHp, member._healthFloat + gain);
      }
    }
    if (activeControlChar) {
      gameState.setPlayerVitals(activeControlChar.health, activeControlChar.maxHealth);
    }
    syncPartyHudSnapshot();
    if (evolutionScreen?.isOpen) {
      evolutionScreen.render(progressionManager.getSnapshot());
    }
  });

  const _origEvoOpen = evolutionScreen.open.bind(evolutionScreen);
  evolutionScreen.open = () => {
    _origEvoOpen();
    syncActiveControlsWithOverlays();
  };

  const missionsTeamBadge = document.getElementById('missions-team-badge');
  const missionsTeamNameEl = document.getElementById('missions-team-name');
  const missionsProgressBtn = document.getElementById('missions-progress-btn');
  const missionsLogoutBtn = document.getElementById('missions-logout-btn');
  const teamProgressModal = document.getElementById('team-progress-modal');
  const teamProgressBody = document.getElementById('team-progress-body');
  const teamProgressCloseBtn = document.getElementById('team-progress-close-btn');
  let _heartbeatTimer = null;

  function startSessionHeartbeat() {
    stopSessionHeartbeat();
    _heartbeatTimer = window.setInterval(() => {
      if (!activeTeam || _isEndingSession) return;
      TeamApiClient.heartbeatSession().catch(() => {});
    }, 60_000);
  }

  function stopSessionHeartbeat() {
    if (_heartbeatTimer) {
      window.clearInterval(_heartbeatTimer);
      _heartbeatTimer = null;
    }
  }

  function updateTeamHeaderBadge() {
    if (missionsTeamBadge) missionsTeamBadge.hidden = !activeTeam;
    if (missionsTeamNameEl && activeTeam) missionsTeamNameEl.textContent = activeTeam.teamName;
    if (missionsProgressBtn) missionsProgressBtn.hidden = !activeTeam;
    if (missionsLogoutBtn) missionsLogoutBtn.hidden = !activeTeam;
  }

  let _isEndingSession = false;
  let _pendingProgressSyncPromise = null;
  let _pendingEconomySyncPromise = null;

  async function handleEndTeamSession() {
    if (_isEndingSession) return;
    _isEndingSession = true;
    if (missionsLogoutBtn) missionsLogoutBtn.disabled = true;

    const wasActiveMission = missionManager.hasActiveContext;
    let finalEconomySyncFailed = false;
    let finalEconomySyncErrorMsg = '';
    try {
      stopSessionHeartbeat();
      if (_teamSyncTimer) {
        window.clearTimeout(_teamSyncTimer);
        _teamSyncTimer = null;
      }
      if (_economySyncTimer) {
        window.clearTimeout(_economySyncTimer);
        _economySyncTimer = null;
      }

      if (activeTeam) {
        // 1. Wait for any already in-flight syncs to settle first (avoids duplicate/overlapping writes)
        if (_pendingProgressSyncPromise) {
          await _pendingProgressSyncPromise.catch(() => {});
        }
        if (_pendingEconomySyncPromise) {
          await _pendingEconomySyncPromise.catch(() => {});
        }

        // 2. Flush and await final progress & economy syncs BEFORE clearing the session cookie
        await pushTeamProgressToServer({ immediate: true, allowDuringShutdown: true });
        const econRes = await pushTeamEconomyToServer({ immediate: true, allowDuringShutdown: true });
        if (econRes && econRes.ok === false) {
          finalEconomySyncFailed = true;
          finalEconomySyncErrorMsg = econRes.error?.message || 'Unable to sync final RPG state.';
          console.warn('[team-sync] Final economy sync failed before session end:', finalEconomySyncErrorMsg);
        }

        // 3. Only now terminate the server session and clear the cookie
        await TeamApiClient.endSession().catch((err) => {
          console.warn('[team-sync] Failed to end session cleanly on server:', err?.message || err);
        });
      }

      activeTeam = null;
      lastMissionRewardById.clear();
      _economyClaimInFlight.clear();
      _lastTrackedMissionKey = '';
      _lastSyncedBossMissionId = '';
      _lastSyncedCampaignDone = false;
      if (teamProgressModal) teamProgressModal.hidden = true;
      if (wasActiveMission) {
        _suppressTeamSync = true;
        try {
          missionManager.exitMission();
        } finally {
          _suppressTeamSync = false;
        }
      }
      updateTeamHeaderBadge();
      gameState.setPhase(GamePhase.TITLE);
      teamLoginScreen?.setVisible(true);
      if (finalEconomySyncFailed) {
        teamLoginScreen?.showError(
          `Session ended, but final server save could not be confirmed (${finalEconomySyncErrorMsg}).`
        );
      }
      syncActiveControlsWithOverlays();
    } finally {
      if (missionsLogoutBtn) missionsLogoutBtn.disabled = false;
      _isEndingSession = false;
    }
  }

  missionsProgressBtn?.addEventListener('click', async () => {
    if (!activeTeam || _isEndingSession || !teamProgressModal || !teamProgressBody) return;
    teamProgressModal.hidden = false;
    teamProgressBody.innerHTML = '<p class="team-login-help">Loading saved progress...</p>';
    try {
      const data = await TeamApiClient.getTeamSession();
      teamProgressBody.innerHTML = buildTeamProgressSummaryHtml(data.team, data.previousSession);
    } catch (err) {
      teamProgressBody.innerHTML = `<p class="team-login-error">${err?.message || 'Unable to load saved progress.'}</p>`;
    }
  });

  teamProgressCloseBtn?.addEventListener('click', () => {
    if (teamProgressModal) teamProgressModal.hidden = true;
  });

  // Do NOT interrupt the active session on pagehide: browsers fire pagehide on normal
  // refreshes (F5 / reload), bfcache transitions, and tab switches. Send a best-effort
  // heartbeat instead; explicit END SESSION, re-login, and session TTL manage termination.
  window.addEventListener('pagehide', () => {
    if (activeTeam && !_isEndingSession) {
      TeamApiClient.heartbeatSessionBeacon();
    }
  });

  function syncMissionCompletionToServer(missionId) {
    if (!activeTeam || _suppressTeamSync || _isEndingSession || !missionId) return;
    TeamApiClient.completeMission(missionId).catch((err) => {
      console.warn('[team-sync] Failed to record boss completion on server:', err?.message || err);
    });
  }

  function syncCampaignCompletionToServer() {
    if (!activeTeam || _suppressTeamSync || _isEndingSession) return;
    TeamApiClient.completeCampaign().catch((err) => {
      console.warn('[team-sync] Failed to record campaign completion on server:', err?.message || err);
    });
  }

  function pushTeamProgressToServer({ immediate = false, allowDuringShutdown = false } = {}) {
    if (!activeTeam || _suppressTeamSync || (_isEndingSession && !allowDuringShutdown)) {
      return Promise.resolve({ ok: true, skipped: true });
    }
    const doPush = () => {
      _teamSyncTimer = null;
      if (!activeTeam || _suppressTeamSync || (_isEndingSession && !allowDuringShutdown)) {
        return Promise.resolve({ ok: true, skipped: true });
      }
      if (_pendingProgressSyncPromise) {
        return _pendingProgressSyncPromise;
      }
      // Only send non-privileged active-mission heartbeat; completions, challenges, fragments,
      // portal unlocks, and victory are handled strictly through authoritative server endpoints.
      const p = TeamApiClient.saveTeamProgress({
        activeMissionId: missionManager.currentMissionId || null,
        activeMissionState: missionManager.currentMissionId ? missionManager.state : null,
      })
        .then(() => ({ ok: true }))
        .catch((err) => {
          console.warn('[team-sync] Failed to sync active status to server:', err?.message || err);
          return { ok: false, error: err };
        })
        .finally(() => {
          if (_pendingProgressSyncPromise === p) {
            _pendingProgressSyncPromise = null;
          }
        });
      _pendingProgressSyncPromise = p;
      return p;
    };
    if (immediate) {
      if (_teamSyncTimer) {
        window.clearTimeout(_teamSyncTimer);
        _teamSyncTimer = null;
      }
      return doPush();
    }
    if (!_teamSyncTimer) {
      _teamSyncTimer = window.setTimeout(() => {
        doPush();
      }, 180);
    }
    return Promise.resolve({ ok: true, queued: true });
  }

  let _economySyncTimer = null;
  let _economyClaimInFlight = new Set();
  const lastMissionRewardById = new Map();

  function applyServerRpgState(rpgState) {
    if (!rpgState) return;
    _suppressTeamSync = true;
    try {
      if (rpgState.inventory) inventoryManager.importState(rpgState.inventory);
      if (rpgState.progression) progressionManager.importState(rpgState.progression);
      syncCharacterMaxHpFromProgression();
      gameState.setProgressionSnapshot(progressionManager.getSnapshot());
      combatController.refreshStats?.();
      if (evolutionScreen?.isOpen) evolutionScreen.render(progressionManager.getSnapshot());
      if (inventoryScreen?.isOpen) inventoryScreen.render();
    } finally {
      _suppressTeamSync = false;
    }
  }

  function pushTeamEconomyToServer({ immediate = false, allowDuringShutdown = false } = {}) {
    if (!activeTeam || _suppressTeamSync || (_isEndingSession && !allowDuringShutdown)) {
      return Promise.resolve({ ok: true, skipped: true });
    }
    const doPush = () => {
      _economySyncTimer = null;
      if (!activeTeam || _suppressTeamSync || (_isEndingSession && !allowDuringShutdown)) {
        return Promise.resolve({ ok: true, skipped: true });
      }
      if (_pendingEconomySyncPromise) {
        return _pendingEconomySyncPromise;
      }
      // Sync ONLY non-privileged fields (equipped slots & clamped savedCurrentHp).
      // Server strictly rejects arbitrary changes to coins, XP, points, materials,
      // consumables, owned gear/tiers, HP ranks, or reward claim history.
      const p = TeamApiClient.syncTeamEconomy({
        equipped: inventoryManager.equipped,
        savedCurrentHp: progressionManager.savedCurrentHp,
      })
        .then(() => ({ ok: true }))
        .catch((err) => {
          console.warn('[team-sync] Failed to sync RPG preferences to server:', err?.message || err);
          return { ok: false, error: err };
        })
        .finally(() => {
          if (_pendingEconomySyncPromise === p) {
            _pendingEconomySyncPromise = null;
          }
        });
      _pendingEconomySyncPromise = p;
      return p;
    };
    if (immediate) {
      if (_economySyncTimer) {
        window.clearTimeout(_economySyncTimer);
        _economySyncTimer = null;
      }
      return doPush();
    }
    if (!_economySyncTimer) {
      _economySyncTimer = window.setTimeout(() => {
        doPush();
      }, 250);
    }
    return Promise.resolve({ ok: true, queued: true });
  }

  function applyLocalMissionCompletionRewards(missionId) {
    const loot = inventoryManager.awardMissionLoot(missionId);
    const xpGained = progressionManager.awardMissionCompletionXp(missionId);
    const bonusPts = loot ? progressionManager.awardMissionBonusPoints(missionId, loot.upgradePoints || 0) : 0;
    const alreadyClaimed = !loot && xpGained <= 0 && bonusPts <= 0;
    const summary = alreadyClaimed
      ? { missionId, alreadyClaimed: true, coins: 0, xp: 0, upgradePoints: 0, materials: {}, consumables: {}, accessories: [], alreadyOwnedAccessories: [] }
      : {
          missionId,
          alreadyClaimed: false,
          coins: loot?.coins || 0,
          xp: xpGained,
          upgradePoints: bonusPts,
          materials: loot?.materials || {},
          consumables: loot?.consumables || {},
          accessories: loot?.accessories || [],
          alreadyOwnedAccessories: loot?.alreadyOwnedAccessories || [],
        };
    lastMissionRewardById.set(missionId, summary);
    missionResultOverlay?.render(missionManager.getSnapshot(), {
      suppressOverlay: Boolean(missionChallengeModal?.isOpen),
      rewardSummary: summary,
    });
    return summary;
  }

  async function claimVerifiedMissionCompletionRewards(missionId) {
    if (!missionId || _isEndingSession || _economyClaimInFlight.has(missionId)) return;
    _economyClaimInFlight.add(missionId);
    try {
      if (!activeTeam) {
        applyLocalMissionCompletionRewards(missionId);
        return;
      }
      const res = await TeamApiClient.claimMissionReward(missionId);
      if (res?.rpgState) {
        _suppressTeamSync = true;
        try {
          if (res.rpgState.inventory) inventoryManager.importState(res.rpgState.inventory);
          if (res.rpgState.progression) progressionManager.importState(res.rpgState.progression);
          syncCharacterMaxHpFromProgression();
          gameState.setProgressionSnapshot(progressionManager.getSnapshot());
          combatController.refreshStats?.();
        } finally {
          _suppressTeamSync = false;
        }
      }
      const summary = res?.alreadyClaimed
        ? {
            missionId,
            alreadyClaimed: true,
            coins: 0,
            xp: 0,
            upgradePoints: 0,
            materials: {},
            consumables: {},
            accessories: [],
            alreadyOwnedAccessories: [],
          }
        : res?.reward || null;
      if (summary) {
        lastMissionRewardById.set(missionId, summary);
      }
      missionResultOverlay?.render(missionManager.getSnapshot(), {
        suppressOverlay: Boolean(missionChallengeModal?.isOpen),
        rewardSummary: summary,
      });
    } catch (err) {
      console.warn('[team-sync] Mission reward claim failed:', err?.message || err);
      // Do NOT locally grant unverified rewards if the server explicitly rejected with 403
      if (err?.status !== 403) {
        applyLocalMissionCompletionRewards(missionId);
      }
    } finally {
      _economyClaimInFlight.delete(missionId);
    }
  }

  function applyAuthenticatedTeam({ team, missionProgress, rpgState = null }) {
    if (!team?.teamId) return;
    activeTeam = { teamId: team.teamId, teamName: team.teamName };
    _lastTrackedMissionKey = '';
    _lastSyncedBossMissionId = '';
    _lastSyncedCampaignDone = false;
    lastMissionRewardById.clear();
    _suppressTeamSync = true;
    try {
      const suffix = `__${team.teamId}`;
      missionProgressStore.setStorageKey(`${MISSION_PROGRESS_STORAGE_KEY}${suffix}`, missionProgress);
      progressionManager.setStorageKey(`${PROGRESSION_STORAGE_KEY}${suffix}`);
      inventoryManager.setStorageKey(`${INVENTORY_STORAGE_KEY}${suffix}`);
      // Server rpgState is ALWAYS authoritative for logged-in teams — NEVER upload raw localStorage balances!
      if (rpgState) {
        if (rpgState.inventory) inventoryManager.importState(rpgState.inventory);
        if (rpgState.progression) progressionManager.importState(rpgState.progression);
      }
      syncCharacterMaxHpFromProgression({ fillToMax: true });
      gameState.setProgressionSnapshot(progressionManager.getSnapshot());
      combatController.refreshStats?.();
      missionSelectScreen.refreshStatuses();
      if (evolutionScreen?.isOpen) evolutionScreen.render(progressionManager.getSnapshot());
      if (inventoryScreen?.isOpen) inventoryScreen.render();
    } finally {
      _suppressTeamSync = false;
    }
    updateTeamHeaderBadge();
    startSessionHeartbeat();
    syncActiveControlsWithOverlays();
  }

  teamLoginScreen = new TeamLoginScreen({
    root: document.getElementById('team-login-screen'),
    onAuthenticated: (data) => {
      applyAuthenticatedTeam(data);
      gameState.setPhase(GamePhase.TITLE);
    },
  });

  missionsLogoutBtn?.addEventListener('click', async () => {
    await handleEndTeamSession();
  });

  missionProgressStore.subscribe(() => {
    missionSelectScreen.refreshStatuses();
    pushTeamProgressToServer({ immediate: true });
  });

  let _lastTrackedMissionKey = '';
  let _lastSyncedBossMissionId = '';
  let _lastSyncedCampaignDone = false;
  missionManager.onStateChange((snapshot) => {
    missionResultOverlay.render(snapshot, {
      suppressOverlay: Boolean(missionChallengeModal?.isOpen),
      rewardSummary: lastMissionRewardById.get(snapshot.currentMissionId) || null,
    });
    if (
      activeTeam &&
      !_isEndingSession &&
      !_suppressTeamSync &&
      snapshot.currentMissionId &&
      snapshot.bossDefeated &&
      snapshot.state === MissionStatus.COMPLETED &&
      _lastSyncedBossMissionId !== snapshot.currentMissionId
    ) {
      _lastSyncedBossMissionId = snapshot.currentMissionId;
      syncMissionCompletionToServer(snapshot.currentMissionId);
    }
    if (activeTeam && !_isEndingSession && !_suppressTeamSync && snapshot.campaignCompleted && !_lastSyncedCampaignDone) {
      _lastSyncedCampaignDone = true;
      syncCampaignCompletionToServer();
    }
    const trackKey = `${snapshot.currentMissionId || ''}|${snapshot.state}|${snapshot.bossDefeated}|${snapshot.challengePassed}|${snapshot.portalUnlocked}|${snapshot.campaignCompleted}`;
    if (activeTeam && !_isEndingSession && !_suppressTeamSync && trackKey !== _lastTrackedMissionKey) {
      _lastTrackedMissionKey = trackKey;
      const evType =
        snapshot.state === MissionStatus.FAILED
          ? 'MISSION_FAILED'
          : snapshot.state === MissionStatus.COMPLETED
            ? 'MISSION_COMPLETED'
            : snapshot.currentMissionId
              ? 'MISSION_ACTIVE'
              : 'RETURN_TO_MISSIONS';
      TeamApiClient.recordTeamEvent({
        type: evType,
        missionId: snapshot.currentMissionId || null,
        note: snapshot.challengePassed
          ? 'Python challenge passed.'
          : snapshot.bossDefeated
            ? 'Boss defeated.'
            : snapshot.state === MissionStatus.ACTIVE
              ? 'Mission active.'
              : snapshot.failureReason || '',
        activeMissionId: snapshot.currentMissionId || null,
        activeMissionState: snapshot.currentMissionId ? snapshot.state : null,
      }).catch(() => {});
    }
    syncActiveControlsWithOverlays();
  });

  function applyConsumableEffect(spec) {
    if (!spec) return false;
    let applied = false;
    if (spec.reviveFallen) {
      for (const m of gangManager.getPartyMembers()) {
        if (!m || !m.model) continue;
        if (!m.isAlive?.() || m.health < m.maxHealth) {
          m.revive?.();
          applied = true;
        }
      }
    } else if (spec.partyWide) {
      for (const m of gangManager.getPartyMembers()) {
        if (m && m.model && m.isAlive?.() && m.healHealth) {
          if (m.healHealth(spec.healAmount) > 0) applied = true;
        }
      }
    } else if (activeControlChar?.isAlive?.() && activeControlChar?.healHealth) {
      applied = activeControlChar.healHealth(spec.healAmount) > 0;
    }
    if (applied) {
      gameState.setPlayerVitals(activeControlChar.health, activeControlChar.maxHealth);
      syncPartyHudSnapshot();
      combatEffects.spawnHitParticles(
        {
          x: activeControlChar.root.position.x,
          y: activeControlChar.root.position.y + 1.1,
          z: activeControlChar.root.position.z,
        },
        0x34d399,
        18
      );
    }
    return applied;
  }

  const _findPartyMemberById = (id) => {
    if (!gangManager) return null;
    return gangManager.getPartyMembers().find((m) => m && m.id === id) || null;
  };

  inventoryScreen = new InventoryScreen({
    root: inventoryRoot,
    inventoryManager,
    progressionManager,
    getPartyVitals: () => ({
      hero: { current: player.health, max: player.maxHealth },
      mage: (() => {
        const r = _findPartyMemberById('female_ranger');
        if (r && typeof r.health === 'number') return { current: r.health, max: r.maxHealth };
        return { current: 100, max: 100 };
      })()
    }),
    onUseConsumable: (spec) => {
      const ok = applyConsumableEffect(spec);
      if (ok && activeTeam && spec?.id) {
        TeamApiClient.useConsumable({ consumableId: spec.id })
          .then((res) => {
            if (res?.rpgState) applyServerRpgState(res.rpgState);
          })
          .catch(() => {});
      }
      return ok;
    },
    onEquipChange: ({ category, itemId, action }) => {
      if (!activeTeam) return;
      TeamApiClient.setEquipped({ category, itemId, action })
        .then((res) => {
          if (res?.rpgState) applyServerRpgState(res.rpgState);
        })
        .catch(() => {});
    },
    onSubmitEvolutionChallenge: async ({ itemId, challengeId, code }) => {
      if (!activeTeam) return null;
      const res = await TeamApiClient.submitEvolutionChallenge({ itemId, challengeId, code });
      if (res?.rpgState) applyServerRpgState(res.rpgState);
      return res?.result || null;
    },
    onConfirmEvolution: async ({ itemId, expectedNextTier }) => {
      if (!activeTeam) return null;
      const res = await TeamApiClient.confirmEquipmentEvolution({ itemId, expectedNextTier });
      if (res?.rpgState) applyServerRpgState(res.rpgState);
      return res;
    },
    onClose: () => {
      syncActiveControlsWithOverlays();
    },
  });

  const _origInvOpen = inventoryScreen.open.bind(inventoryScreen);
  inventoryScreen.open = (cat) => {
    _origInvOpen(cat);
    syncActiveControlsWithOverlays();
  };

  inventoryManager.subscribe((invSnap) => {
    const mods = invSnap.combatMods;
    player.equipmentDefense = mods.defenseBonus || 0;
    const femaleRanger = _findPartyMemberById('female_ranger');
    if (femaleRanger) {
      femaleRanger.equipmentDefense = Math.round((mods.defenseBonus || 0) * 0.6);
    }
    syncCharacterMaxHpFromProgression();
    if (player.model) {
      rpgEquipmentVisuals.syncCharacterVisuals(player, mods);
    }
    pushTeamEconomyToServer();
  });

  const titleScreen = new TitleScreen({
    root: titleRoot,
    startButton,
    onStart: () => {
      missionSelectScreen.playVioletTransition(() => {
        gameState.setPhase(GamePhase.MISSIONS);
      });
    },
  });

  async function enterGameplaySandbox() {
    await ensureStartupAssetsReady();
    if (!activeControlChar.isAlive()) {
      restartEncounter();
    }
    combatController.setWeaponVisible(true);
    gameState.setPhase(GamePhase.ACTIVE);
  }

  const hud = new HudController({
    root: hudRoot,
    levelEl: document.getElementById('hud-level'),
    roleTagEl: document.getElementById('hud-role-tag'),
    stageTagEl: document.getElementById('hud-stage-tag'),
    healthTextEl: document.getElementById('hud-health-text'),
    healthFillEl: document.getElementById('hud-health-fill'),
    healthTrackEl: document.querySelector('.hud-health-track'),
    xpTextEl: document.getElementById('hud-xp-text'),
    xpFillEl: document.getElementById('hud-xp-fill'),
    upgradesBtnEl: document.getElementById('hud-upgrades-btn'),
    upgradesLabelEl: document.getElementById('hud-upgrades-label'),
    inventoryBtnEl: document.getElementById('hud-inventory-btn'),
    levelUpToastEl: document.getElementById('hud-levelup-toast'),
    levelUpTitleEl: document.getElementById('hud-levelup-title'),
    levelUpSubEl: document.getElementById('hud-levelup-sub'),
    controlsHintEl: document.getElementById('hud-controls-hint'),
    questLabelEl: document.getElementById('hud-quest-label'),
    questTitleEl: document.getElementById('hud-quest-title'),
    questObjectiveEl: document.getElementById('hud-quest-objective'),
    enemyCardEl: document.getElementById('hud-enemy-card'),
    enemyNameEl: document.getElementById('hud-enemy-name'),
    enemyStateEl: document.getElementById('hud-enemy-state'),
    enemyHealthTextEl: document.getElementById('hud-enemy-health-text'),
    enemyHealthFillEl: document.getElementById('hud-enemy-health-fill'),
    bossCardEl: document.getElementById('hud-boss-card'),
    bossNameEl: document.getElementById('hud-boss-name'),
    bossSubEl: document.getElementById('hud-boss-sub'),
    bossPhaseEl: document.getElementById('hud-boss-phase'),
    bossHealthTextEl: document.getElementById('hud-boss-health-text'),
    bossHealthFillEl: document.getElementById('hud-boss-health-fill'),
    bossAttackEl: document.getElementById('hud-boss-attack'),
    bossBannerEl: document.getElementById('hud-boss-banner'),
    bossBannerTagEl: document.getElementById('hud-boss-banner-tag'),
    bossBannerTitleEl: document.getElementById('hud-boss-banner-title'),
    bossBannerSubEl: document.getElementById('hud-boss-banner-sub'),
    respawnButtonEl: document.getElementById('hud-respawn-btn'),
    partyBtns: [
      document.getElementById('hud-party-btn-0'),
      document.getElementById('hud-party-btn-1'),
    ],
    partyHpFills: [
      document.getElementById('hud-party-hp-0'),
      document.getElementById('hud-party-hp-1'),
    ],
    abilitySlots: {
      primary: document.getElementById('hud-ability-primary'),
      skill1: document.getElementById('hud-ability-skill1'),
      skill2: document.getElementById('hud-ability-skill2'),
      skill3: document.getElementById('hud-ability-skill3'),
      dodge: document.getElementById('hud-ability-dodge'),
    },
    onRespawn: () => {
      if (missionManager.hasActiveContext) {
        if (missionManager.state === MissionStatus.FAILED) {
          handleMissionRetry();
        }
      } else {
        restartEncounter();
      }
    },
    onSelectPartySlot: (slotIndex) => switchActivePartyMember(slotIndex),
    onOpenUpgrades: () => {
      if (pauseMenu?.isOpen || loadingScreen.isVisible || missionStoryOpen) return;
      exitPointerLockSafely();
      evolutionScreen.open();
    },
    onOpenInventory: () => {
      if (pauseMenu?.isOpen || loadingScreen.isVisible || missionStoryOpen) return;
      exitPointerLockSafely();
      inventoryScreen.open();
    },
  });

  progressionManager.subscribe((progSnap) => {
    gameState.setProgressionSnapshot(progSnap);
    missionSelectScreen.updateProgressionBadge(progSnap);
    updateRunebladeEvolution(player, progSnap.swordStage);
    pushTeamEconomyToServer();
  });

  progressionManager.onLevelUp((payload) => {
    hud.showLevelUpNotice(payload);
    combatEffects.spawnHitParticles(
      {
        x: activeControlChar.root.position.x,
        y: activeControlChar.root.position.y + 1.2,
        z: activeControlChar.root.position.z,
      },
      0xfbbf24,
      26
    );
  });

  let previousPhase = gameState.phase;
  gameState.subscribe((state) => {
    const isTitle = state.phase === GamePhase.TITLE;
    const isMissions = state.phase === GamePhase.MISSIONS;
    const isActive = state.phase === GamePhase.ACTIVE;
    const enteredActive = isActive && previousPhase !== GamePhase.ACTIVE;
    previousPhase = state.phase;

    titleScreen.setVisible(isTitle);
    missionSelectScreen.setVisible(isMissions);
    hud.setVisible(isActive);
    hud.render(state);
    cityScene.setActivePhase(currentWorldId === 'city' && isActive);
    if (enteredActive && !isWorldTransitioning) {
      gangManager.snapToFormation(activeControlChar.root.position, activeControlChar.root.rotation.y);
      updateRunebladeEvolution(player, progressionManager.getSwordEvolutionStage());
      rpgEquipmentVisuals.syncCharacterVisuals(player, inventoryManager.getCombatModifiers());
    }
    syncActiveControlsWithOverlays();
    if (!isActive) {
      updateGatePrompt(false);
    }
  });

  window.addEventListener('keydown', (event) => {
    if (teamLoginScreen?.isVisible) return;
    const activeEl = document.activeElement;
    const activeTag = activeEl?.tagName;
    if (activeTag === 'TEXTAREA' || activeTag === 'INPUT' || activeTag === 'SELECT' || activeEl?.isContentEditable) {
      if (event.key === 'Escape') {
        if (inventoryScreen.isOpen) {
          inventoryScreen.close();
        } else if (missionChallengeModal?.isOpen) {
          missionChallengeModal.cancel();
        }
      }
      return;
    }

    if (missionChallengeModal?.isOpen) {
      if (event.key === 'Escape' && !event.repeat) {
        missionChallengeModal.cancel();
      }
      return;
    }

    if (
      import.meta.env.DEV &&
      event.code === 'KeyO' &&
      !event.repeat &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      toggleDebugControlPanel
    ) {
      event.preventDefault();
      toggleDebugControlPanel();
      return;
    }

    if (inventoryScreen.isOpen) {
      if (event.code === 'KeyI' || event.key === 'Escape') {
        if (!event.repeat) inventoryScreen.close();
      }
      return;
    }

    if (evolutionScreen.isOpen) {
      if (event.code === 'KeyU' || event.key === 'Escape') {
        if (!event.repeat) evolutionScreen.close();
      }
      return;
    }

    if (postCreditActive) {
      if (event.key === 'Escape' && !event.repeat) {
        finishPostCreditTeaserToTitle();
      }
      return;
    }

    if (finalEndingScreen?.isOpen) {
      if (event.key === 'Escape' && !event.repeat) {
        finalEndingScreen.close();
        missionManager.exitMission();
      }
      return;
    }

    if (
      event.code === 'KeyI' &&
      !event.repeat &&
      !pauseMenu?.isOpen &&
      !loadingScreen.isVisible &&
      !missionStoryOpen &&
      !isWorldTransitioning &&
      !isTransitioningNextMission &&
      (gameState.phase === GamePhase.ACTIVE || gameState.phase === GamePhase.MISSIONS)
    ) {
      exitPointerLockSafely();
      inventoryScreen.open();
      return;
    }

    if (
      event.code === 'KeyU' &&
      !event.repeat &&
      !pauseMenu?.isOpen &&
      !loadingScreen.isVisible &&
      !missionStoryOpen &&
      !isWorldTransitioning &&
      !isTransitioningNextMission &&
      (gameState.phase === GamePhase.ACTIVE || gameState.phase === GamePhase.MISSIONS)
    ) {
      exitPointerLockSafely();
      evolutionScreen.open();
      return;
    }

    if (missionStoryOpen) {
      if ((event.code === 'Enter' || event.code === 'Space') && !event.repeat) {
        event.preventDefault();
        closeMissionStoryModal();
      }
      return;
    }

    if (loadingScreen.isVisible) {
      if (loadingScreen.hasError && event.key === 'Escape') {
        loadingScreen.hide();
        missionSelectScreen.setLaunching(false);
        if (missionManager.hasActiveContext) {
          missionManager.exitMission();
        } else {
          missionSelectScreen.refreshStatuses();
          gameState.setPhase(GamePhase.MISSIONS);
        }
        syncActiveControlsWithOverlays();
      }
      return;
    }

    if (gameState.phase !== GamePhase.ACTIVE || isWorldTransitioning) return;

    if (event.key === 'Escape' && !event.repeat) {
      event.preventDefault();
      if (pauseMenu?.isOpen) {
        closeGamePauseMenu();
      } else {
        openGamePauseMenu();
      }
      return;
    }
    if (pauseMenu?.isOpen) return;
    if (event.code === 'KeyH' && !event.repeat) {
      const potId =
        (inventoryManager.consumables.pot_crimson || 0) > 0
          ? 'pot_crimson'
          : (inventoryManager.consumables.pot_sunburst || 0) > 0
            ? 'pot_sunburst'
            : null;
      if (potId) {
        const used = inventoryManager.useConsumable(potId, applyConsumableEffect);
        if (used.ok) {
          if (activeTeam) {
            TeamApiClient.useConsumable({ consumableId: potId })
              .then((res) => {
                if (res?.rpgState) applyServerRpgState(res.rpgState);
              })
              .catch(() => {});
          }
          hud.showBossBanner({
            tag: 'CONSUMABLE USED',
            title: used.spec.name.toUpperCase(),
            sub: `+${used.spec.healAmount} HP RESTORED`,
            isVictory: true,
            durationMs: 1400,
          });
        }
      }
    } else if (event.code === 'KeyE' && !event.repeat) {
      const openedChest = treasureChestManager.tryOpenNearest(activeControlChar.root.position);
      if (openedChest) {
        if (activeTeam && openedChest.chestId) {
          TeamApiClient.claimChest(openedChest.chestId)
            .then((res) => {
              if (res?.rpgState) applyServerRpgState(res.rpgState);
            })
            .catch(() => {});
        }
        const g = openedChest.granted;
        const matTotal = Object.values(g.materials || {}).reduce((s, n) => s + n, 0);
        hud.showBossBanner({
          tag: 'TREASURE CHEST OPENED',
          title: `+${g.coins} COINS · +${matTotal} MATERIALS`,
          sub: 'CHECK YOUR RPG INVENTORY [I]',
          isVictory: true,
          durationMs: 2200,
        });
        return;
      }
      const inMission01 =
        missionManager.isMissionActive && missionManager.currentMissionId === 'mission-01';
      const inMission02 =
        missionManager.isMissionActive && missionManager.currentMissionId === 'mission-02';
      const inMission03 =
        missionManager.isMissionActive && missionManager.currentMissionId === 'mission-03';
      const inPostBossPortal =
        missionManager.canEnterExitPortal() &&
        postBossPortalMode &&
        !missionChallengeModal?.isOpen &&
        !isTransitioningNextMission;

      if (inPostBossPortal) {
        const mid = missionManager.currentMissionId;
        const pos = activeControlChar.root.position;
        if (mid === 'mission-01' && currentWorldId === 'city' && cityScene.isNearMagicGate(pos)) {
          enterNextMissionFromPortal('mission-02');
          return;
        }
        if (
          mid === 'mission-02' &&
          currentWorldId === 'dungeon' &&
          mission02PortalReady &&
          dungeonScene?.isNearExitPortal?.(pos)
        ) {
          enterNextMissionFromPortal('mission-03');
          return;
        }
        if (
          mid === 'mission-03' &&
          currentWorldId === 'darkForest' &&
          darkForestScene?.isNearDeeperGate?.(pos)
        ) {
          enterNextMissionFromPortal('mission-04');
          return;
        }
        if (
          mid === 'mission-04' &&
          currentWorldId === 'ancientTemple' &&
          ancientTempleScene?.isNearExitGate?.(pos)
        ) {
          enterNextMissionFromPortal('mission-05');
          return;
        }
      }
      if (inMission02 && currentWorldId === 'city' && !mission02EnteredDungeon) {
        if (
          typeof activeWorld.isNearMagicGate === 'function' &&
          activeWorld.isNearMagicGate(activeControlChar.root.position)
        ) {
          enterMission02Dungeon();
        }
        return;
      }
      if (
        missionManager.canEnterFinalEndingSeal() &&
        postBossPortalMode &&
        !missionChallengeModal?.isOpen &&
        !finalEndingScreen?.isOpen &&
        !isTriggeringFinalEnding &&
        currentWorldId === 'fortress' &&
        fortressScene?.isNearVictorySeal?.(activeControlChar.root.position)
      ) {
        triggerFinalCampaignEnding();
        return;
      }
      const allowGateTravel =
        !inMission01 &&
        !inMission03 &&
        missionManager.currentMissionId !== 'mission-04' &&
        !(inMission02 && currentWorldId !== 'city');
      if (
        allowGateTravel &&
        typeof activeWorld.isNearMagicGate === 'function' &&
        activeWorld.isNearMagicGate(activeControlChar.root.position)
      ) {
        switchWorld(currentWorldId === 'city' ? 'dungeon' : 'city');
      }
    } else if (event.code === 'Digit1' && !event.repeat) {
      switchActivePartyMember(0, { allowInjured: true });
    } else if (event.code === 'Digit2' && !event.repeat) {
      switchActivePartyMember(1, { allowInjured: true });
    } else if (event.code === 'KeyR' && !event.repeat) {
      if (missionManager.hasActiveContext && missionManager.state === MissionStatus.FAILED) {
        handleMissionRetry();
      } else if (!missionManager.hasActiveContext && gameState.player.health <= 0) {
        restartEncounter();
      }
    }
  });

  document.addEventListener('pointerlockchange', () => {
    const isLocked = document.pointerLockElement === sceneManager.renderer.domElement;
    if (isLocked) {
      wasCanvasPointerLocked = true;
      suppressPointerLockPause = false;
      return;
    }
    const droppedFromActiveLock = wasCanvasPointerLocked;
    wasCanvasPointerLocked = false;
    if (suppressPointerLockPause) {
      suppressPointerLockPause = false;
      return;
    }
    if (droppedFromActiveLock && document.hasFocus() && !document.hidden) {
      openGamePauseMenu();
    }
  });

  window.__GAME_DEBUG__ = {
    getState: () => gameState,
    getActivePartySlot: () => activePartySlot,
    getActiveCharacter: () => activeControlChar,
    getHero: () => player,
    getGangManager: () => gangManager,
    getProgressionManager: () => progressionManager,
    getEvolutionScreen: () => evolutionScreen,
    getCombatController: () => combatController,
    getDamageSystem: () => damageSystem,
    getActiveEnemies: () => activeEnemies,
    getMissionScreen: () => missionSelectScreen,
    getPauseMenu: () => pauseMenu,
    getFinalEndingScreen: () => finalEndingScreen,
    getPostCreditState: () => ({
      active: postCreditActive,
      phase: postCreditPhase,
      elapsedSec: postCreditElapsed,
      message: POST_CREDIT_MESSAGE,
      displayed: postCreditText?.textContent || '',
      boltsActive: postCreditLightningBolts.length,
      strikesFired: postCreditStrikesFired,
    }),
    startPostCreditTeaser,
    cancelPostCreditTeaser,
    getActiveTeam: () => activeTeam,
    getTeamLoginScreen: () => teamLoginScreen,
    configureMissionPythonChallenges,
    getLoadingScreen: () => loadingScreen,
    getChallengeModal: () => missionChallengeModal,
    getActiveWorldId: () => currentWorldId,
    getActiveWorld: () => activeWorld,
    getMissionProgress: () => missionProgressStore,
    getMissionManager: () => missionManager,
    getWaveManager: () => enemyWaveManager,
    getEvacuationManager: () => cityEvacuationManager,
    getController: () => thirdPersonController,
    getMagicManager: () => magicProjectileManager,
    enterGameplay: enterGameplaySandbox,
    switchActivePartyMember,
    applyDamageToMember: (member, amount) =>
      damageSystem.applyDamage({
        attackId: `debug-member-hit-${Date.now()}-${Math.random()}`,
        attackerId: 'debug-test',
        targetId: member === activeControlChar ? 'player' : member?.id || 'member',
        amount,
        hitPosition: {
          x: (member || activeControlChar).root.position.x,
          y: (member || activeControlChar).root.position.y,
          z: (member || activeControlChar).root.position.z,
        },
        target: {
          takeDamage: (dmg) => applyIncomingDamage(member || activeControlChar, dmg),
          isInvulnerable: () =>
            member === activeControlChar ? combatController.isInvulnerable() : false,
        },
      }),
    applyDamageToPlayer: (amount, attackerPos = null) =>
      damageSystem.applyDamage({
        attackId: `debug-enemy-hit-${Date.now()}-${Math.random()}`,
        attackerId: 'debug-test',
        targetId: 'player',
        amount,
        hitPosition: attackerPos || {
          x: activeControlChar.root.position.x,
          y: activeControlChar.root.position.y,
          z: activeControlChar.root.position.z,
        },
        target: playerTargetInterface,
      }),
    restartEncounter,
  };

  // Read-only class combat telemetry (only mounted when ?debugCombat=1 is in URL)
  if (new URLSearchParams(window.location.search).get('debugCombat') === '1') {
    const combatBadge = document.createElement('div');
    combatBadge.id = 'debug-combat-readout';
    combatBadge.style.cssText =
      'position:fixed;top:46px;left:50%;transform:translateX(-50%);z-index:96;padding:6px 12px;background:rgba(10,12,24,0.92);border:1px solid #38bdf8;border-radius:4px;font:600 11px/1.35 monospace;color:#f1f5f9;pointer-events:none;white-space:nowrap;';
    document.body.appendChild(combatBadge);
    const pollCombat = () => {
      const role = activeControlChar?.combatRole || 'none';
      const st = activeControlChar?.combatState;
      const aiComp = gangManager.getPartyMembers().find((m) => m && m !== activeControlChar);
      const aiInst = aiComp ? gangManager.getMemberAI(aiComp) : null;
      const projCount = magicProjectileManager._projectiles.length;
      const enemySummary = activeEnemies
        .filter((e) => e.isAlive)
        .slice(0, 3)
        .map((e) => `${e.name.split(' ')[0]}:${e.health}/${e.maxHealth}`)
        .join(',');
      const prog = progressionManager.getSnapshot();
      const boss = enemyWaveManager.activeBoss;
      const bossSummary = boss ? `${boss.health}/${boss.maxHealth}(p${boss.phase}:${boss.state})` : 'none';
      const gateTag =
        currentWorldId === 'ancientTemple'
          ? `|exitGate=${Boolean(ancientTempleScene?.isExitGateRevealed?.())}`
          : '';
      combatBadge.textContent = `active=${activeControlChar?.id}(${role})|world=${currentWorldId}|hp=${activeControlChar?.health}/${activeControlChar?.maxHealth}|lv=${prog.level}|xp=${prog.xpIntoLevel}/${prog.xpForNextLevel}(tot=${prog.totalXp})|pts=${prog.upgradePoints}|sw=${prog.swordStage}|mg=${prog.magicStage}|cd1=${(st?.skill1Cooldown ?? 0).toFixed(1)}|cd2=${(st?.skill2Cooldown ?? 0).toFixed(1)}|bar=${(st?.barrierTimer ?? 0).toFixed(1)}|hasWeapon=${Boolean(activeControlChar?._weaponPivot)}|ai=${aiComp?.id}(${aiComp?.combatRole}/${aiInst?.state || 'N/A'})|proj=${projCount}|boss=${bossSummary}${gateTag}|enemies=[${enemySummary}]`;
      requestAnimationFrame(pollCombat);
    };
    requestAnimationFrame(pollCombat);
  }

  // Read-only movement telemetry readout (only mounted when ?debugMovement=1 is in URL)
  if (new URLSearchParams(window.location.search).get('debugMovement') === '1') {
    const moveBadge = document.createElement('div');
    moveBadge.id = 'debug-movement-readout';
    moveBadge.style.cssText =
      'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:96;padding:6px 12px;background:rgba(10,12,24,0.92);border:1px solid #a78bfa;border-radius:4px;font:600 11px/1.35 monospace;color:#f1f5f9;pointer-events:none;white-space:nowrap;';
    document.body.appendChild(moveBadge);
    let peakY = 0;
    const pollTelemetry = () => {
      const p = activeControlChar?.root?.position;
      const spd = thirdPersonController.currentSpeed.toFixed(2);
      const anim = activeControlChar?.animation?.state || 'NONE';
      const comp = gangManager
        .getPartyMembers()
        .find((m) => m && m !== activeControlChar && m.root);
      const compPos = comp?.root?.position;
      const compAi = comp ? gangManager.getMemberAI(comp) : null;
      const compSpd = comp?.animation?._currentMoveSpeed?.toFixed(2) || '0.00';
      const compAnim = comp?.animation?.state || 'NONE';
      const dist = p && compPos ? Math.hypot(compPos.x - p.x, compPos.z - p.z).toFixed(2) : '0.00';
      if (p) {
        if (p.y > peakY) peakY = p.y;
        if (thirdPersonController._isGrounded && p.y <= 0.05) {
          // Keep max jump height observable briefly via separate peak tracker
        }
      }
      moveBadge.textContent = `ctrl=${activeControlChar?.id}|spd=${spd}|anim=${anim}|y=${(p?.y ?? 0).toFixed(2)}|peakY=${peakY.toFixed(2)}|pos=(${(p?.x ?? 0).toFixed(1)},${(p?.z ?? 0).toFixed(1)})|comp=${compAi?.state || 'N/A'}:${compSpd}:${compAnim}|dist=${dist}`;
      requestAnimationFrame(pollTelemetry);
    };
    requestAnimationFrame(pollTelemetry);
  }

  // Controlled Developer Testing / Debug Control Panel (STRICTLY dev-only via import.meta.env.DEV;
  // stripped completely from production builds). Toggle with [O]; opens visible when ?debugMissionTest=1.
  if (import.meta.env.DEV) {
    const startOpen = new URLSearchParams(window.location.search).get('debugMissionTest') === '1';
    const bar = document.createElement('div');
    bar.id = 'debug-mission-bar';
    bar.setAttribute('aria-label', 'Developer Testing / Debug Control Panel');
    bar.setAttribute('aria-hidden', String(!startOpen));
    bar.hidden = !startOpen;
    bar.style.cssText =
      `position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:95;display:${startOpen ? 'flex' : 'none'};flex-wrap:wrap;justify-content:center;max-width:96vw;gap:8px;align-items:center;padding:6px 10px;background:rgba(10,12,22,0.92);border:1px solid #60a5fa;border-radius:4px;font:600 11px/1.2 system-ui,sans-serif;color:#e2e8f0;`;
    debugControlPanel = bar;

    const refreshDebugReadout = () => {
      const snap = missionManager.getSnapshot();
      const ws = enemyWaveManager.getSnapshot();
      statusSpan.textContent = `state=${snap.state}|canComplete=${snap.canComplete}|wave=${ws.waveNumber}/${ws.totalWaves}|rem=${ws.remainingInWave}|reward=${lastRewardSummary}`;
    };

    toggleDebugControlPanel = () => {
      if (!debugControlPanel) return;
      const nextOpen = debugControlPanel.hidden || debugControlPanel.style.display === 'none';
      debugControlPanel.hidden = !nextOpen;
      debugControlPanel.style.display = nextOpen ? 'flex' : 'none';
      debugControlPanel.setAttribute('aria-hidden', String(!nextOpen));
      if (nextOpen) {
        refreshDebugReadout();
        exitPointerLockSafely();
      }
    };

    const statusSpan = document.createElement('span');
    statusSpan.id = 'debug-mission-readout';
    statusSpan.textContent = 'READY';

    let lastRewardSummary = 'none';
    missionManager.onReward((ev) => {
      lastRewardSummary = `${ev.missionId}:payload=${String(ev.payload)}`;
    });

    const mkBtn = (id, label, onClick) => {
      const b = document.createElement('button');
      b.id = id;
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = 'padding:4px 8px;background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:3px;cursor:pointer;';
      b.addEventListener('click', () => {
        onClick();
        const snap = missionManager.getSnapshot();
        const ws = enemyWaveManager.getSnapshot();
          statusSpan.textContent = `state=${snap.state}|canComplete=${snap.canComplete}|wave=${ws.waveNumber}/${ws.totalWaves}|rem=${ws.remainingInWave}|reward=${lastRewardSummary}`;
      });
      return b;
    };

    bar.append(
      mkBtn('debug-test-single-kill', 'Kill 1 Live Enemy', () => {
        const firstAlive = activeEnemies.find((e) => e.isAlive);
        if (firstAlive) {
          firstAlive.takeDamage(firstAlive.maxHealth);
        } else {
          missionManager.setCompletionRequirements({ requiredEnemiesRemaining: 2, bossRequired: true });
          missionManager.recordEnemyDefeated({ isRequired: true, isBoss: false });
        }
      }),
      mkBtn('debug-test-clear-wave', 'Clear Current Wave', () => {
        const living = [...activeEnemies].filter((e) => e.isAlive);
        const ws = enemyWaveManager.getSnapshot();
        if (living.length === 0 && ws.awaitingAdvance) {
          enemyWaveManager.triggerNextEncounterIfWaiting();
          syncMission01QuestBanner();
          return;
        }
        if (living.length === 0 && ws.awaitingBossArena) {
          enemyWaveManager.triggerBossEncounterIfWaiting();
          syncMission01QuestBanner();
          return;
        }
        for (const e of living) {
          e.takeDamage(e.maxHealth);
        }
      }),
      mkBtn('debug-test-enter-portal', 'Enter Portal', () => {
        if (missionManager.canEnterFinalEndingSeal() && postBossPortalMode) {
          triggerFinalCampaignEnding();
          return;
        }
        if (missionManager.canEnterExitPortal() && postBossPortalMode) {
          const nextId = missionManager.getMissionDefinition(missionManager.currentMissionId)?.nextMissionId;
          if (nextId) enterNextMissionFromPortal(nextId);
        }
      }),
      mkBtn('debug-test-damage-boss', 'Hit Boss 360', () => {
        const boss = enemyWaveManager.activeBoss;
        if (boss && boss.isAlive) {
          boss.takeDamage(360);
        }
      }),
      mkBtn('debug-test-evacuate', 'Trigger Panic', () => {
        cityEvacuationManager.triggerMassEvacuation({ x: -15, y: 0, z: 0 });
      }),
      mkBtn('debug-test-complete', 'Complete Objectives', () => {
        for (let i = 0; i < missionManager.objectives.length; i++) {
          missionManager.setObjectiveCompleted(i, true);
        }
        missionManager.setCompletionRequirements({ requiredEnemiesRemaining: 0, bossRequired: false });
        missionManager.confirmMissionComplete();
      }),
      mkBtn('debug-test-fail', 'Fail Party', () => {
        for (const m of gangManager.getPartyMembers()) {
          if (m?.isAlive?.()) {
            gangManager.applyDamageToMember(m, m.maxHealth);
          }
        }
        gameState.setPlayerVitals(activeControlChar.health, activeControlChar.maxHealth);
        missionManager.failMission('Party defeated in controlled test.');
      }),
      mkBtn('debug-test-reset', 'Reset Progress', () => {
        missionProgressStore.reset();
        lastRewardSummary = 'none';
      }),
      mkBtn('debug-test-reset-xp', 'Reset XP/Evo', () => {
        progressionManager.reset();
        syncCharacterMaxHpFromProgression({ fillToMax: true });
        gameState.setProgressionSnapshot(progressionManager.getSnapshot());
        combatController.refreshStats?.();
        if (evolutionScreen?.isOpen) {
          evolutionScreen.render(progressionManager.getSnapshot());
        }
      }),
      mkBtn('debug-test-reset-inv', 'Reset Inv', () => {
        inventoryManager.reset();
      }),
      mkBtn('debug-test-post-credit', 'Test Post-Credit', () => {
        startPostCreditTeaser();
      }),
      statusSpan
    );
    document.body.appendChild(bar);
  }

  gameState.updateCombat(combatController.getHudSnapshot());

  sceneManager.start();

  try {
    await loadInitialAssets();
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('play') === '1') {
      teamLoginScreen?.setVisible(false);
      const directMission = urlParams.get('mission');
      if (directMission === 'mission-04' || directMission === 'mission-05') {
        await missionManager.startMission(directMission, { bypassLock: true });
      } else {
        await enterGameplaySandbox();
      }
    } else {
      try {
        const sessionData = await TeamApiClient.getTeamSession();
        if (sessionData?.team?.teamId) {
          applyAuthenticatedTeam(sessionData);
          teamLoginScreen?.setVisible(false);
        } else {
          teamLoginScreen?.setVisible(true);
        }
      } catch (err) {
        teamLoginScreen?.setVisible(true);
        if (err?.name === 'TypeError') {
          teamLoginScreen?.showError(
            'Shared backend server is offline. Run `npm run server` alongside `npm run dev` to enable Team Login and Admin Dashboard sync.'
          );
        }
      }
      syncActiveControlsWithOverlays();
    }
  } catch (error) {
    assetsLoadError = error;
    console.error('Failed to build city or protagonist assets:', error);
  }
}

bootstrap();
