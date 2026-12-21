import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { resolveAssetUrl } from '../assets/assetUrl.js';

const VEHICLES_BASE_PATH = resolveAssetUrl('/assets/vehicles/');

const VEHICLE_FILES = Object.freeze({
  Cop: 'Cop',
  Taxi: 'Taxi',
  NormalCar1: 'NormalCar1',
  NormalCar2: 'NormalCar2',
  SUV: 'SUV',
  SportsCar: 'SportsCar',
  SportsCar2: 'SportsCar2',
});

/**
 * Curated vehicle placements:
 * - Police lockdown vehicles guarding the Magic Gate cordon (clear of z in [-1.6, 1.6] Hero opening)
 * - Parked and abandoned civilian cars along expanded avenues, sitting flush on -0.15m road asphalt.
 */
const CITY_VEHICLE_PLACEMENTS = Object.freeze([
  // Magic Gate Lockdown Police Cruisers
  { type: 'Cop', x: -16.8, z: -4.15, yaw: 0.42, isEmergency: true },
  { type: 'Cop', x: -16.8, z: 4.15, yaw: 2.72, isEmergency: true },
  { type: 'Cop', x: -24.4, z: -4.25, yaw: -0.35, isEmergency: true },

  // Abandoned / evacuated vehicles along downtown & expanded avenues
  { type: 'Taxi', x: 3.9, z: -24.5, yaw: 0.14 },
  { type: 'NormalCar1', x: -4.1, z: 26.8, yaw: Math.PI - 0.06 },
  { type: 'SUV', x: 29.5, z: -3.9, yaw: -Math.PI / 2 + 0.08 },
  { type: 'Taxi', x: -31.2, z: -3.95, yaw: Math.PI / 2 - 0.05 },

  // Outer District Vehicles (boulevard loop +/-48m & outskirts)
  { type: 'SportsCar', x: 45.2, z: 21.5, yaw: -0.05 },
  { type: 'NormalCar2', x: -45.2, z: -22.5, yaw: Math.PI + 0.04 },
  { type: 'SportsCar2', x: 3.95, z: 59.5, yaw: 0.02 },
  { type: 'SUV', x: 50.6, z: -28.0, yaw: Math.PI - 0.1 },
  { type: 'NormalCar1', x: -50.6, z: 33.5, yaw: 0.06 },
  { type: 'Taxi', x: -25.0, z: 45.2, yaw: Math.PI / 2 + 0.12 },
  { type: 'NormalCar2', x: 26.5, z: -45.2, yaw: -Math.PI / 2 },
]);

/**
 * Loads and manages Realistic Car Pack (.obj + .mtl) static vehicles with exact
 * wheel grounding and collision boxes for walkable urban roads.
 */
const _sharedVehicleTemplatePromiseCache = new Map();

export class CityVehiclesManager {
  /**
   * @param {object} options
   * @param {THREE.Scene} options.scene
   * @param {(box: THREE.Box3) => void} options.registerCollider
   */
  constructor({ scene, registerCollider }) {
    this.scene = scene;
    this.registerCollider = registerCollider;

    this.root = new THREE.Group();
    this.root.name = 'CityVehiclesGroup';
    this.scene.add(this.root);

    this._templates = new Map();
    this._emergencyMaterials = [];
    this._placedObjects = [];
  }

  async loadAndPlace() {
    const uniqueTypes = [...new Set(CITY_VEHICLE_PLACEMENTS.map((p) => p.type))];
    await Promise.all(uniqueTypes.map((t) => this._loadVehicleTemplate(t)));

    for (const spec of CITY_VEHICLE_PLACEMENTS) {
      const tmpl = this._templates.get(spec.type);
      if (!tmpl) continue;

      const car = tmpl.clone(true);
      car.position.set(spec.x, -0.15, spec.z);
      car.rotation.y = spec.yaw;

      if (spec.isEmergency) {
        car.traverse((node) => {
          if (!node.isMesh || !node.material) return;
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          const clonedMats = mats.map((m) => {
            const cMat = m.clone();
            if (cMat.name === 'BlueLights') {
              cMat.emissive = new THREE.Color(0x3b82f6);
              cMat.emissiveIntensity = 1.6;
              this._emergencyMaterials.push(cMat);
            } else if (cMat.name === 'Headlights') {
              cMat.emissive = new THREE.Color(0xfef3c7);
              cMat.emissiveIntensity = 0.8;
            } else if (cMat.name === 'TailLights') {
              cMat.emissive = new THREE.Color(0xef4444);
              cMat.emissiveIntensity = 0.9;
            }
            return cMat;
          });
          node.material = Array.isArray(node.material) ? clonedMats : clonedMats[0];
        });
      }

      this.root.add(car);
      this._placedObjects.push(car);

      car.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(car);
      // Slight shrink on Y margin while keeping full horizontal car footprint
      box.min.y = -0.2;
      box.max.y += 0.25;
      this.registerCollider?.(box);
    }
  }

  async _loadVehicleTemplate(typeName) {
    if (this._templates.has(typeName)) {
      return this._templates.get(typeName);
    }

    if (!_sharedVehicleTemplatePromiseCache.has(typeName)) {
      const base = VEHICLE_FILES[typeName] || typeName;
      const promise = (async () => {
        const mtlLoader = new MTLLoader();
        mtlLoader.setPath(VEHICLES_BASE_PATH);
        const materials = await mtlLoader.loadAsync(`${base}.mtl`);
        materials.preload();

        const objLoader = new OBJLoader();
        objLoader.setMaterials(materials);
        objLoader.setPath(VEHICLES_BASE_PATH);
        const obj = await objLoader.loadAsync(`${base}.obj`);

        // Normalize pivot so tires rest at y = 0 and centered in XZ
        obj.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(obj);
        const cx = (rawBox.min.x + rawBox.max.x) * 0.5;
        const cz = (rawBox.min.z + rawBox.max.z) * 0.5;
        const offsetY = -rawBox.min.y;

        const wrapper = new THREE.Group();
        wrapper.name = `Vehicle_${base}`;
        obj.position.set(-cx, offsetY, -cz);
        wrapper.add(obj);

        obj.traverse((node) => {
          if (!node.isMesh) return;
          node.castShadow = true;
          node.receiveShadow = true;
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          for (const m of mats) {
            if (!m) continue;
            m.roughness = m.name === 'Windows' ? 0.18 : 0.48;
            m.metalness = m.name === 'Windows' ? 0.35 : 0.25;
            if (m.name === 'Headlights') {
              m.emissive = new THREE.Color(0xfde68a);
              m.emissiveIntensity = 0.25;
            } else if (m.name === 'TailLights') {
              m.emissive = new THREE.Color(0x991b1b);
              m.emissiveIntensity = 0.35;
            }
          }
        });
        return wrapper;
      })().catch((err) => {
        _sharedVehicleTemplatePromiseCache.delete(typeName);
        throw err;
      });
      _sharedVehicleTemplatePromiseCache.set(typeName, promise);
    }

    const wrapper = await _sharedVehicleTemplatePromiseCache.get(typeName);
    this._templates.set(typeName, wrapper);
    return wrapper;
  }

  update(elapsed) {
    if (this._emergencyMaterials.length === 0) return;
    const wave = Math.sin(elapsed * 7.2);
    const intensity = wave > 0 ? 2.2 : 0.45;
    for (const mat of this._emergencyMaterials) {
      mat.emissiveIntensity = intensity;
    }
  }

  dispose() {
    // Shared parsed OBJ/MTL vehicle templates remain cached for fast City returns & M1 replay
    for (const m of this._emergencyMaterials) {
      m?.dispose();
    }
    this._emergencyMaterials = [];
    this._templates.clear();
    this._placedObjects = [];
    this.scene.remove(this.root);
  }
}
