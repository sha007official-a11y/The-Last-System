import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AssetLoader } from '../engine/AssetLoader.js';
import { CivilianController, CivilianState } from './CivilianController.js';
import { resolveAssetUrl } from '../assets/assetUrl.js';

const PEASANT_BASE_PATH = resolveAssetUrl(
  '/assets/characters/fantasy/Modular Character Outfits - Fantasy[Standard]/Exports/glTF (Godot-Unreal)/Outfits/'
);

const CIVILIAN_MODELS = Object.freeze({
  male: {
    url: `${PEASANT_BASE_PATH}Male_Peasant.gltf`,
    rawHeight: 1.82,
    targetHeight: 1.76,
  },
  female: {
    url: `${PEASANT_BASE_PATH}Female_Peasant.gltf`,
    rawHeight: 1.76,
    targetHeight: 1.68,
  },
});

const EVACUATION_POINTS = Object.freeze([
  Object.freeze({ id: 'east-boulevard-safe', x: 30.0, z: 2.2 }),
  Object.freeze({ id: 'south-boulevard-safe', x: 2.2, z: 30.0 }),
]);

/**
 * Environmental panicking citizens in Mission 01 placed clear of the Magic Gate
 * restricted perimeter (x <= -14, |z| <= 7.5), parked vehicles, and Wave 1 spawns.
 */
const MISSION_01_CIVILIANS = Object.freeze([
  {
    id: 'civ-1',
    name: 'District Resident',
    gender: 'male',
    spawn: [-8.8, 9.6],
    yaw: Math.PI * 0.75,
    waypoints: [[-8.8, 2.4], [-2.0, 2.4], [-1.2, 18.0]],
    safePointIndex: 1, // South Boulevard (2.2, 30)
    panicRadius: 14.5,
  },
  {
    id: 'civ-2',
    name: 'Plaza Citizen',
    gender: 'female',
    spawn: [-8.8, -9.6],
    yaw: 0.4,
    waypoints: [[-8.8, -2.0], [12.0, -1.6]],
    safePointIndex: 0, // East Boulevard (30, 2.2)
    panicRadius: 15.0,
  },
  {
    id: 'civ-3',
    name: 'Crossroads Merchant',
    gender: 'female',
    spawn: [2.4, -9.4],
    yaw: Math.PI,
    waypoints: [[2.4, -1.8], [16.0, -1.2]],
    safePointIndex: 0,
    panicRadius: 15.5,
  },
  {
    id: 'civ-4',
    name: 'Avenue Bystander',
    gender: 'male',
    spawn: [9.6, -8.8],
    yaw: -Math.PI * 0.25,
    waypoints: [[9.6, 1.4], [19.0, 1.6]],
    safePointIndex: 0,
    panicRadius: 16.5,
  },
  {
    id: 'civ-5',
    name: 'Plaza Worker',
    gender: 'male',
    spawn: [9.4, 3.8],
    yaw: -Math.PI * 0.5,
    waypoints: [[18.0, 2.2]],
    safePointIndex: 0,
    panicRadius: 18.0,
  },
  {
    id: 'civ-6',
    name: 'Southside Passerby',
    gender: 'female',
    spawn: [-3.8, 17.5],
    yaw: Math.PI * 0.9,
    waypoints: [[1.6, 22.0]],
    safePointIndex: 1,
    panicRadius: 17.5,
  },
]);

/**
 * Manages Mission 01 civilian NPC spawning, safe evacuation Sanctuary beacons,
 * panic/evacuation simulation, rescue progress counts, and cleanup/retry resets.
 */
export class CityEvacuationManager {
  /**
   * @param {object} options
   * @param {THREE.Scene} options.scene
   * @param {{ getGroundHeight: (x: number, z: number) => number, resolveCollision: (pos: THREE.Vector3, radius: number) => void }} options.world
   * @param {(status: { active: boolean, rescued: number, remaining: number, total: number, allSafe: boolean }) => void} [options.onProgressChange]
   */
  constructor({ scene, world, onProgressChange }) {
    this.scene = scene;
    this.world = world;
    this._onProgressChange = onProgressChange;

    this._loader = new AssetLoader('/');
    this._templatesPromise = null;
    this._templates = {};

    this.civilians = [];
    this._beaconsGroup = null;
    this._beaconMaterials = [];
    this._activeMissionId = null;
    this._isCelebrating = false;
    this._rescuedCount = 0;
    this._totalCount = 0;
    this._runToken = 0;
  }

  /**
   * Load and cache Male_Peasant & Female_Peasant models once.
   */
  async preloadAssets() {
    if (this._templatesPromise) {
      return this._templatesPromise;
    }

    this._templatesPromise = Promise.all([
      this._loader.loadModel(CIVILIAN_MODELS.male.url, { isCityAsset: false }),
      this._loader.loadModel(CIVILIAN_MODELS.female.url, { isCityAsset: false }),
    ]).then(([maleTemplate, femaleTemplate]) => {
      for (const tmpl of [maleTemplate, femaleTemplate]) {
        tmpl.traverse((node) => {
          if (!node.isMesh) return;
          node.castShadow = true;
          node.receiveShadow = true;
          node.frustumCulled = false;
        });
      }
      this._templates.male = maleTemplate;
      this._templates.female = femaleTemplate;
    });

    return this._templatesPromise;
  }

  /**
   * Spawn Mission 01 civilians and glowing safe evacuation zone rings.
   * @param {string} missionId
   * @param {Record<string, THREE.AnimationClip>} sharedLocomotionClips
   */
  async startMissionEvacuation(missionId, sharedLocomotionClips) {
    this.clearAll();
    if (missionId !== 'mission-01') return;

    const token = this._runToken;
    this._activeMissionId = missionId;

    await this.preloadAssets();
    if (this._runToken !== token || this._activeMissionId !== missionId) {
      return;
    }

    this._rescuedCount = 0;
    this._totalCount = MISSION_01_CIVILIANS.length;

    for (let i = 0; i < MISSION_01_CIVILIANS.length; i++) {
      const spec = MISSION_01_CIVILIANS[i];
      const modelSpec = CIVILIAN_MODELS[spec.gender];
      const template = this._templates[spec.gender];
      if (!template) continue;

      const model = cloneSkinned(template);
      const uniformScale = modelSpec.targetHeight / modelSpec.rawHeight;
      model.scale.setScalar(uniformScale);

      const safeDef = EVACUATION_POINTS[spec.safePointIndex] || EVACUATION_POINTS[0];
      const safeGroundY = this.world.getGroundHeight(safeDef.x, safeDef.z);
      // Slight radial stagger around sanctuary center so multiple safe civilians stand neatly side by side
      const angle = i * 1.15;
      const safePoint = new THREE.Vector3(
        safeDef.x + Math.cos(angle) * 1.25,
        safeGroundY,
        safeDef.z + Math.sin(angle) * 1.25
      );

      const spawnPos = new THREE.Vector3(
        spec.spawn[0],
        this.world.getGroundHeight(spec.spawn[0], spec.spawn[1]),
        spec.spawn[1]
      );
      this.world.resolveCollision(spawnPos, 0.4);

      const waypoints = spec.waypoints.map(([wx, wz]) => new THREE.Vector3(wx, 0, wz));

      const civilian = new CivilianController({
        id: spec.id,
        name: spec.name,
        model,
        clips: sharedLocomotionClips,
        spawnPosition: spawnPos,
        initialYaw: spec.yaw,
        waypoints,
        safePoint,
        panicRadius: spec.panicRadius,
        scene: this.scene,
        world: this.world,
        onReachedSafety: () => this._handleCivilianSafe(),
      });

      this.civilians.push(civilian);
    }

    this._emitProgress();
  }

  /**
   * Remove all civilians and sanctuary beacons cleanly (on retry or mission exit).
   */
  clearAll() {
    this._runToken += 1;
    this._activeMissionId = null;
    this._isCelebrating = false;
    this._rescuedCount = 0;
    this._totalCount = 0;

    for (const civ of this.civilians) {
      civ.dispose();
    }
    this.civilians.length = 0;

    this._onProgressChange?.({
      active: false,
      rescued: 0,
      remaining: 0,
      total: 0,
      allSafe: false,
    });
  }

  /**
   * Advance civilian panic/evacuation simulation and beacon pulse animation.
   * @param {number} delta
   * @param {number} elapsed
   * @param {{ enemies: Array<object>, heroPosition: THREE.Vector3 | null }} context
   */
  /**
   * Spawn the existing Mission 01 citizens in a celebrating semicircle around the Hero
   * for the post-Mission-5 return-to-city ending cinematic.
   * Reuses cached Male_Peasant & Female_Peasant models with zero duplicate asset systems.
   * @param {THREE.Vector3} heroPosition
   * @param {Record<string, THREE.AnimationClip>} sharedLocomotionClips
   */
  async startVictoryCelebration(heroPosition, sharedLocomotionClips) {
    this.clearAll();
    const token = this._runToken;
    this._activeMissionId = 'ending-celebration';
    this._isCelebrating = true;

    await this.preloadAssets();
    if (this._runToken !== token || !this._isCelebrating) {
      return;
    }

    const modes = ['cheer', 'clap', 'wave', 'cheer', 'clap', 'wave'];
    const offsets = [
      { dx: 3.8, dz: -3.2 },
      { dx: 5.0, dz: -1.1 },
      { dx: 5.0, dz: 1.5 },
      { dx: 3.6, dz: 3.8 },
      { dx: 1.2, dz: -4.2 },
      { dx: 0.8, dz: 4.5 },
    ];

    for (let i = 0; i < MISSION_01_CIVILIANS.length; i++) {
      const spec = MISSION_01_CIVILIANS[i];
      const modelSpec = CIVILIAN_MODELS[spec.gender];
      const template = this._templates[spec.gender];
      if (!template) continue;

      const model = cloneSkinned(template);
      model.scale.setScalar(modelSpec.targetHeight / modelSpec.rawHeight);

      const off = offsets[i] || { dx: 4, dz: (i - 3) * 1.4 };
      const sx = heroPosition.x + off.dx;
      const sz = heroPosition.z + off.dz;
      const spawnPos = new THREE.Vector3(sx, this.world.getGroundHeight(sx, sz), sz);
      this.world.resolveCollision(spawnPos, 0.4);

      const civilian = new CivilianController({
        id: `celeb-${spec.id}`,
        name: spec.name,
        model,
        clips: sharedLocomotionClips,
        spawnPosition: spawnPos,
        initialYaw: 0,
        waypoints: [],
        safePoint: spawnPos,
        scene: this.scene,
        world: this.world,
      });
      civilian.startCelebration(heroPosition, modes[i % modes.length], i * 0.9);
      this.civilians.push(civilian);
    }
  }

  get isCelebrating() {
    return this._isCelebrating;
  }

  update(delta, elapsed, context) {
    if (!this._activeMissionId) return;

    for (const civ of this.civilians) {
      civ.update(delta, context);
    }
  }

  /**
   * Force any idle civilians into panic/evacuation (usable after wave escalation or test triggers).
   */
  triggerMassEvacuation(threatPos = null) {
    for (const civ of this.civilians) {
      if (civ.state === CivilianState.IDLE) {
        civ.triggerPanic(threatPos);
      }
    }
  }

  /**
   * Move remaining civilians to safety immediately for controlled test verification if needed.
   */
  resolveAllSafeForTest() {
    for (const civ of this.civilians) {
      if (civ.state !== CivilianState.SAFE) {
        civ.root.position.copy(civ.safePoint);
        civ._enterSafeState();
      }
    }
  }

  getSnapshot() {
    const remaining = this.civilians.filter((c) => c.state !== CivilianState.SAFE).length;
    return {
      active: Boolean(this._activeMissionId),
      rescued: this._rescuedCount,
      remaining,
      total: this._totalCount,
      allSafe: this._totalCount > 0 && remaining === 0,
      states: this.civilians.map((c) => ({ id: c.id, state: c.state })),
    };
  }

  _handleCivilianSafe() {
    this._rescuedCount = this.civilians.filter((c) => c.state === CivilianState.SAFE).length;
    this._emitProgress();
  }

  _emitProgress() {
    this._onProgressChange?.(this.getSnapshot());
  }
}
