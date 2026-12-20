import * as THREE from 'three';
import { CITY_ASSETS } from '../assets/cityAssetCatalog.js';
import { AssetLoader } from './AssetLoader.js';
import { SkyAtmosphere } from './SkyAtmosphere.js';
import { MagicGate } from '../environment/MagicGate.js';
import { CityExpansion, EXPANDED_WORLD_LIMIT, isExpandedRoadSurface } from '../environment/CityExpansion.js';
import { CityNatureManager } from '../environment/CityNatureManager.js';
import { CityVehiclesManager } from '../environment/CityVehiclesManager.js';
import { MagicGateSecurity } from '../environment/MagicGateSecurity.js';
import { StaticCrowdManager } from '../npc/StaticCrowdManager.js';

const PALETTE = Object.freeze({
  fog: 0x1d132f,
  ground: 0x090714,
  arcaneBlue: 0x3b82f6,
  electricCyan: 0x60a5fa,
  mysticPurple: 0x9333ea,
  violetGlow: 0xc084fc,
  sunsetSun: 0xffb37a,
  amberMote: 0xfdba74,
});

const WORLD_LIMIT = EXPANDED_WORLD_LIMIT;
const DAIS_HEIGHT = 1.007;

/**
 * Generates a soft radial glow sprite texture on an offscreen canvas for mana particles.
 * @returns {THREE.CanvasTexture}
 */
function createMoteTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const center = size / 2;
  const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.28, 'rgba(192, 132, 252, 0.75)');
  gradient.addColorStop(0.65, 'rgba(59, 130, 246, 0.2)');
  gradient.addColorStop(1, 'rgba(5, 7, 17, 0)');

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Assembles and animates THE LAST SYSTEM downtown city environment using
 * curated glTF assets from the Downtown City MegaKit, and exposes collision/ground queries.
 */
export class CityScene {
  /**
   * @param {THREE.Scene} scene
   * @param {THREE.PerspectiveCamera} camera
   */
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.loader = new AssetLoader();

    this._worldRoot = null;
    this._cityGroup = null;
    this.skyAtmosphere = null;
    this.magicGate = null;
    this._cityExpansion = null;
    this._natureManager = null;
    this._vehiclesManager = null;
    this._gateSecurity = null;
    this._staticCrowd = null;

    this._colliders = [];
    this._isActivePhase = false;
    this._isDisposed = true;
    this.isBuilt = false;
    this._pointerTarget = new THREE.Vector2(0, 0);
    this._pointerCurrent = new THREE.Vector2(0, 0);

    this._rings = [];
    this._conduitCenter = new THREE.Vector3(20, DAIS_HEIGHT, 20);
    this._onPointerMove = (event) => {
      const nx = (event.clientX / window.innerWidth) * 2 - 1;
      const ny = (event.clientY / window.innerHeight) * 2 - 1;
      this._pointerTarget.set(nx, -ny);
    };

    this._initSceneGroups();
  }

  _initSceneGroups() {
    if (!this._isDisposed) return;
    this._isDisposed = false;
    this._rings = [];
    this._colliders = [];

    this._worldRoot = new THREE.Group();
    this._worldRoot.name = 'CityWorldRoot';
    this.scene.add(this._worldRoot);

    this._cityGroup = new THREE.Group();
    this._cityGroup.name = 'DowntownCityDistrict';
    this._worldRoot.add(this._cityGroup);

    this.skyAtmosphere = new SkyAtmosphere(this.scene, this.camera);
    this._setupAtmosphere();
    this._setupLighting();
    this._setupHorizonGround();
    this._setupObsidianConduit();
    this._setupParticleField();
    window.addEventListener('pointermove', this._onPointerMove);
  }

  /**
   * Bake environment reflections from the procedural sky after initialization.
   * @param {THREE.WebGLRenderer} renderer
   */
  initEnvironment(renderer) {
    this.skyAtmosphere?.applyEnvironmentMap(renderer);
  }

  /**
   * Load the selected city glTF assets and construct the district layout + Magic Gate.
   * @returns {Promise<void>}
   */
  async build() {
    if (this.isBuilt && !this._isDisposed) return;
    this._initSceneGroups();
    try {
      const registerCollider = (box) => {
        if (box) this._colliders.push(box);
      };

      // Instantiate independent sub-managers and kick off ALL independent asset loads concurrently
      this._natureManager = new CityNatureManager({
        scene: this.scene,
        registerCollider,
      });
      this._vehiclesManager = new CityVehiclesManager({
        scene: this.scene,
        registerCollider,
      });
      this._staticCrowd = new StaticCrowdManager({
        scene: this.scene,
        registerCollider,
      });

      const [templates, gate] = await Promise.all([
        this.loader.loadCatalog(CITY_ASSETS),
        new MagicGate({ scale: 0.0078, interactRadius: 4.8 }).load(),
        this._natureManager.loadAndPopulate(),
        this._vehiclesManager.loadAndPlace(),
        this._staticCrowd.loadAndPlace(),
      ]);

      this._buildRoadNetwork(templates);
      this._buildQuadrantPlazas(templates);
      this._buildLandmarkBuildings(templates);
      this._buildConduitPlazaStructures(templates);
      this._buildStreetFurniture(templates);

      // Place Magic Gate on unobstructed West Avenue facing East (+X) toward central intersection
      gate.setPlacement(-21.0, -0.15, 0.0, 0);
      this._worldRoot.add(gate.root);
      this._gateColliders = gate.getColliders();
      this._colliders.push(...this._gateColliders);
      this.magicGate = gate;

      // Expand continuous road network, outer blocks, pocket parks, skyline towers, and hills
      this._cityExpansion = new CityExpansion({
        scene: this.scene,
        assetLoader: this.loader,
        cityTemplates: templates,
        registerCollider,
      });
      this._cityExpansion.build();

      // Magic Gate Restricted Lockdown Perimeter (leaves central Hero entry gap z in [-1.6, 1.6] open)
      this._gateSecurity = new MagicGateSecurity({
        scene: this.scene,
        registerCollider,
      });
      this._gateSecurity.build();
      this.isBuilt = true;
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  /**
   * Check if the Hero is within interaction range of the City Magic Gate.
   * @param {THREE.Vector3} position
   * @returns {boolean}
   */
  isNearMagicGate(position) {
    return Boolean(this.magicGate && this.magicGate.isPlayerNear(position));
  }

  /**
   * Begin gradual cinematic collapse of the ENTIRE City Magic Gate 3D model.
   * When complete, the gate and its pillar colliders are removed from CityScene completely.
   * @param {number} [durationSec=4.2]
   */
  startPortalShutdown(durationSec = 4.2) {
    if (!this.magicGate) return;
    this.magicGate.startShutdown(durationSec, () => {
      if (this._gateColliders?.length) {
        const dropSet = new Set(this._gateColliders);
        this._colliders = this._colliders.filter((box) => !dropSet.has(box));
        this._gateColliders = [];
      }
      this.magicGate = null;
    });
  }

  isPortalShutdownComplete() {
    return !this.magicGate || Boolean(this.magicGate.isShutdownComplete);
  }

  /**
   * Restore the City Magic Gate 3D model for normal Mission 1 entry or replay.
   * Reloads instantly from MagicGate's cached FBX/texture promise if it was previously removed.
   */
  async resetPortalShutdown() {
    if (this._isDisposed || !this._worldRoot) return;
    if (this.magicGate && !this.magicGate.isShutdownComplete && this.magicGate.root.parent) {
      this.magicGate.resetShutdown();
      return;
    }
    if (this._gateColliders?.length) {
      const dropSet = new Set(this._gateColliders);
      this._colliders = this._colliders.filter((box) => !dropSet.has(box));
      this._gateColliders = [];
    }
    const gate = await new MagicGate({ scale: 0.0078, interactRadius: 4.8 }).load();
    gate.setPlacement(-21.0, -0.15, 0.0, 0);
    this._worldRoot.add(gate.root);
    this._gateColliders = gate.getColliders();
    this._colliders.push(...this._gateColliders);
    this.magicGate = gate;
  }

  /**
   * Toggle quiet nighttime post-credit teaser lighting over the original CityScene.
   * Does not modify or destroy city geometry or saved state.
   * @param {boolean} active
   */
  setNightAtmosphere(active) {
    if (this.scene.fog) {
      if (active) {
        this.scene.fog.color.setHex(0x050714);
        this.scene.fog.density = 0.0115;
      } else {
        this.scene.fog.color.setHex(PALETTE.fog);
        this.scene.fog.density = 0.0058;
      }
    }
    this.scene.background = active ? new THREE.Color(0x040611) : null;
    if (this.skyAtmosphere?.setVisible) {
      this.skyAtmosphere.setVisible(!active);
    } else if (this.skyAtmosphere?._skyDome) {
      this.skyAtmosphere._skyDome.visible = !active;
    }
    if (this._staticCrowd?.root) {
      this._staticCrowd.root.visible = !active;
    }
    if (this._hemiLight) {
      this._hemiLight.color.setHex(active ? 0x1e2b58 : 0x8b93ff);
      this._hemiLight.groundColor.setHex(active ? 0x05060d : 0x26173d);
      this._hemiLight.intensity = active ? 0.34 : 1.3;
    }
    if (this._sunLight) {
      this._sunLight.color.setHex(active ? 0x3b4d8a : PALETTE.sunsetSun);
      this._sunLight.intensity = active ? 0.28 : 2.45;
    }
    if (this._twilightFill) {
      this._twilightFill.intensity = active ? 0.12 : 0.55;
    }
    if (this._intersectionGlow) {
      this._intersectionGlow.intensity = active ? 6 : 38;
    }
    if (this._conduitLight) {
      this._conduitLight.intensity = active ? 10 : 64;
    }
    if (this._gateSecurity?.root) {
      this._gateSecurity.root.visible = !active;
    }
  }

  /**
   * Brief atmospheric lightning illumination during the nighttime post-credit teaser.
   * @param {number} intensity 0..1
   */
  setLightningFlash(intensity) {
    const f = THREE.MathUtils.clamp(intensity, 0, 1);
    if (this._hemiLight) {
      this._hemiLight.color.setHex(f > 0.15 ? 0xc7e2ff : 0x1e2b58);
      this._hemiLight.intensity = 0.38 + f * 3.8;
    }
    if (this._sunLight) {
      this._sunLight.color.setHex(f > 0.15 ? 0xe0f2fe : 0x3b4d8a);
      this._sunLight.intensity = 0.32 + f * 5.2;
    }
    if (this.scene.fog) {
      this.scene.fog.color.setRGB(
        0.02 + f * 0.34,
        0.03 + f * 0.42,
        0.08 + f * 0.65
      );
    }
  }

  /**
   * Dispose all City geometries, materials, textures, lights, sky, and listeners when leaving City.
   */
  dispose() {
    this.isBuilt = false;
    if (this._isDisposed) return;
    this._isDisposed = true;

    window.removeEventListener('pointermove', this._onPointerMove);

    if (this._cityExpansion) {
      this._cityExpansion.dispose();
      this._cityExpansion = null;
    }
    if (this._natureManager) {
      this._natureManager.dispose();
      this._natureManager = null;
    }
    if (this._vehiclesManager) {
      this._vehiclesManager.dispose();
      this._vehiclesManager = null;
    }
    if (this._gateSecurity) {
      this._gateSecurity.dispose();
      this._gateSecurity = null;
    }
    if (this._staticCrowd) {
      this._staticCrowd.dispose();
      this._staticCrowd = null;
    }

    if (this.magicGate) {
      this.magicGate.dispose();
      this.magicGate = null;
    }

    if (this._worldRoot) {
      this.scene.remove(this._worldRoot);
      const geos = new Set();
      const mats = new Set();
      this._worldRoot.traverse((node) => {
        if (node.isMesh || node.isPoints) {
          if (node.geometry && !geos.has(node.geometry)) {
            geos.add(node.geometry);
            node.geometry.dispose();
          }
          const mList = Array.isArray(node.material) ? node.material : [node.material];
          for (const m of mList) {
            if (m && !mats.has(m)) {
              mats.add(m);
              if (m.map && node.isPoints) m.map.dispose();
              m.dispose();
            }
          }
        }
      });
      this._worldRoot = null;
      this._cityGroup = null;
    }

    if (this.skyAtmosphere) {
      this.skyAtmosphere.dispose();
      this.skyAtmosphere = null;
    }

    this.loader.dispose();
    this._rings = [];
    this._colliders = [];
    this._particles = null;
    this._core = null;
    this._innerCore = null;
    this.scene.fog = null;
  }

  /**
   * Switch between Title Screen vista camera and Active gameplay (driven by ThirdPersonController).
   * @param {boolean} active
   */
  setActivePhase(active) {
    this._isActivePhase = active;
  }

  /**
   * Return world ground surface elevation at (x, z), accounting for streets, sidewalks,
   * stairs, and the raised Obsidian Conduit dais.
   * @param {number} x
   * @param {number} z
   * @returns {number}
   */
  getGroundHeight(x, z) {
    // Raised Obsidian Conduit dais [18..22] x [18..22]
    if (x >= 18 && x <= 22 && z >= 18 && z <= 22) {
      return DAIS_HEIGHT;
    }

    // North stairs ascending from z=16 to z=18
    if (x >= 19 && x <= 21 && z >= 16 && z < 18) {
      return ((z - 16) / 2) * DAIS_HEIGHT;
    }

    // West stairs ascending from x=16 to x=18
    if (z >= 19 && z <= 21 && x >= 16 && x < 18) {
      return ((x - 16) / 2) * DAIS_HEIGHT;
    }

    // Asphalt avenues & intersections sit at y = -0.15; sidewalks & blocks sit at y = 0
    if (isExpandedRoadSurface(x, z)) {
      return -0.15;
    }

    return 0;
  }

  /**
   * Resolve horizontal circle-vs-AABB collisions against buildings, planters, bollards,
   * the conduit crystal, and district boundaries.
   * @param {THREE.Vector3} pos
   * @param {number} radius
   */
  resolveCollision(pos, radius) {
    pos.x = THREE.MathUtils.clamp(pos.x, -WORLD_LIMIT, WORLD_LIMIT);
    pos.z = THREE.MathUtils.clamp(pos.z, -WORLD_LIMIT, WORLD_LIMIT);

    for (const box of this._colliders) {
      if (pos.y >= box.max.y - 0.15) continue;
      this._pushOutOfBox(pos, radius, box);
    }

    // Block walking sideways through the dais walls unless climbing via the stairs
    if (pos.y < 0.72) {
      const daisBox = new THREE.Box3(
        new THREE.Vector3(18, 0, 18),
        new THREE.Vector3(22, DAIS_HEIGHT, 22)
      );
      this._pushOutOfBox(pos, radius, daisBox);
    }
  }

  /**
   * 2D line-of-sight check preventing enemies/companions/spells from targeting through buildings.
   * @param {THREE.Vector3} fromPos
   * @param {THREE.Vector3} toPos
   * @returns {boolean}
   */
  hasLineOfSight(fromPos, toPos) {
    const dx = toPos.x - fromPos.x;
    const dz = toPos.z - fromPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.8) return true;

    const steps = Math.min(20, Math.max(3, Math.ceil(dist / 1.25)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = fromPos.x + dx * t;
      const sz = fromPos.z + dz * t;
      for (const box of this._colliders) {
        if (box.max.y < 1.4) continue;
        if (sx >= box.min.x && sx <= box.max.x && sz >= box.min.z && sz <= box.max.z) {
          return false;
        }
      }
    }
    return true;
  }

  /**
   * Per-frame animation and Title Screen camera sweep update.
   * @param {number} delta
   * @param {number} elapsed
   */
  update(delta, elapsed) {
    this._pointerCurrent.lerp(this._pointerTarget, 1 - Math.exp(-3.5 * delta));

    this.skyAtmosphere?.update(elapsed);
    this.magicGate?.update(delta, elapsed);
    this._gateSecurity?.update(elapsed);
    this._vehiclesManager?.update(elapsed);

    if (this._core && this._innerCore) {
      const floatY = this._conduitCenter.y + 2.1 + Math.sin(elapsed * 1.15) * 0.16;
      this._core.rotation.y += delta * 0.4;
      this._core.position.y = floatY;
      this._innerCore.rotation.y -= delta * 0.65;
      this._innerCore.position.y = floatY;
    }

    for (const ring of this._rings) {
      ring.mesh.rotation.x += delta * ring.sx;
      ring.mesh.rotation.y += delta * ring.sy;
      ring.mesh.rotation.z += delta * ring.sz;
    }

    if (this._particles) {
      this._particles.rotation.y = elapsed * 0.02;
      const positions = this._particles.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        let y = positions.getY(i) + delta * this._particleSpeeds[i];
        if (y > 22) y = 0.2;
        positions.setY(i, y);
      }
      positions.needsUpdate = true;
    }

    if (!this._isActivePhase) {
      const angle = elapsed * 0.07 + 0.75;
      const radius = 38;
      this.camera.position.x = Math.cos(angle) * radius + this._pointerCurrent.x * 1.3;
      this.camera.position.z = Math.sin(angle) * radius;
      this.camera.position.y = 14.5 + this._pointerCurrent.y * 0.8 + Math.sin(elapsed * 0.3) * 0.4;
      this.camera.lookAt(0, 5.5, 0);
    }
  }

  _pushOutOfBox(pos, radius, box) {
    const closestX = THREE.MathUtils.clamp(pos.x, box.min.x, box.max.x);
    const closestZ = THREE.MathUtils.clamp(pos.z, box.min.z, box.max.z);
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq >= radius * radius) return;

    if (distSq > 1e-6) {
      const dist = Math.sqrt(distSq);
      const overlap = radius - dist;
      pos.x += (dx / dist) * overlap;
      pos.z += (dz / dist) * overlap;
      return;
    }

    // Center is inside AABB; push out along the shallowest axis
    const penLeft = pos.x - box.min.x;
    const penRight = box.max.x - pos.x;
    const penFront = pos.z - box.min.z;
    const penBack = box.max.z - pos.z;
    const minPen = Math.min(penLeft, penRight, penFront, penBack);

    if (minPen === penLeft) pos.x = box.min.x - radius;
    else if (minPen === penRight) pos.x = box.max.x + radius;
    else if (minPen === penFront) pos.z = box.min.z - radius;
    else pos.z = box.max.z + radius;
  }

  _place(
    template,
    x,
    y,
    z,
    rotY = 0,
    shadowOptions = { castShadow: true, receiveShadow: true },
    addCollider = false
  ) {
    const instance = this.loader.instantiate(template, shadowOptions);
    instance.position.set(x, y, z);
    instance.rotation.y = rotY;
    this._cityGroup.add(instance);

    if (addCollider) {
      instance.updateMatrixWorld(true);
      this._colliders.push(new THREE.Box3().setFromObject(instance));
    }

    return instance;
  }

  _buildRoadNetwork(t) {
    const roadShadows = { castShadow: false, receiveShadow: true };

    this._place(t.street4Way, 0, 0, 0, 0, roadShadows);

    const armOffsets = [12, 18, 24, 30, 36];
    for (const offset of armOffsets) {
      this._place(t.street4Lane, offset, 0, 0, 0, roadShadows);
      this._place(t.street4Lane, -offset, 0, 0, 0, roadShadows);
      this._place(t.street4Lane, 0, 0, offset, Math.PI / 2, roadShadows);
      this._place(t.street4Lane, 0, 0, -offset, Math.PI / 2, roadShadows);
    }
  }

  _buildQuadrantPlazas(t) {
    let sourceMesh = null;
    t.sidewalkNoCurb.traverse((node) => {
      if (!sourceMesh && node.isMesh) sourceMesh = node;
    });
    if (!sourceMesh) return;

    const tileCenters = [10.5, 13.5, 16.5, 19.5, 22.5, 25.5, 28.5, 31.5, 34.5];
    const signs = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];

    const totalInstances = signs.length * tileCenters.length * tileCenters.length;
    const instanced = new THREE.InstancedMesh(
      sourceMesh.geometry,
      sourceMesh.material,
      totalInstances
    );
    instanced.receiveShadow = true;
    instanced.castShadow = false;

    const matrix = new THREE.Matrix4();
    let idx = 0;
    for (const [sx, sz] of signs) {
      for (const cx of tileCenters) {
        for (const cz of tileCenters) {
          matrix.makeTranslation(sx * cx, 0, sz * cz);
          instanced.setMatrixAt(idx++, matrix);
        }
      }
    }
    instanced.instanceMatrix.needsUpdate = true;
    this._cityGroup.add(instanced);
  }

  _buildLandmarkBuildings(t) {
    const buildingShadows = { castShadow: true, receiveShadow: true };

    this._place(t.buildingLarge, -21, 0, -10.8, 0, buildingShadows, true);
    this._place(t.buildingMedium, 19.5, 0, -10.8, 0, buildingShadows, true);
    this._place(t.buildingSmall, -19.5, 0, 12.2, Math.PI, buildingShadows, true);
  }

  _buildConduitPlazaStructures(t) {
    const cx = this._conduitCenter.x;
    const cz = this._conduitCenter.z;
    const plazaShadows = { castShadow: true, receiveShadow: true };

    this._place(t.entranceConcrete2x2, cx - 1, 0, cz - 1, 0, plazaShadows);
    this._place(t.entranceConcrete2x2, cx + 1, 0, cz - 1, 0, plazaShadows);
    this._place(t.entranceConcrete2x2, cx - 1, 0, cz + 1, 0, plazaShadows);
    this._place(t.entranceConcrete2x2, cx + 1, 0, cz + 1, 0, plazaShadows);

    this._place(t.stairsConcrete, cx, 0, cz - 2, Math.PI, plazaShadows);
    this._place(t.stairsConcrete, cx - 2, 0, cz, -Math.PI / 2, plazaShadows);

    const planterOffsets = [
      [-5.5, -5.5],
      [5.5, -5.5],
      [-5.5, 5.5],
      [5.5, 5.5],
    ];
    for (const [dx, dz] of planterOffsets) {
      this._place(t.propPlanter, cx + dx, 0, cz + dz, 0, plazaShadows, true);
    }

    // Reserve central collider around the Obsidian Conduit crystal
    this._colliders.push(
      new THREE.Box3(
        new THREE.Vector3(cx - 0.9, DAIS_HEIGHT, cz - 0.9),
        new THREE.Vector3(cx + 0.9, DAIS_HEIGHT + 4.5, cz + 0.9)
      )
    );
  }

  _buildStreetFurniture(t) {
    const propShadows = { castShadow: true, receiveShadow: true };
    const avenueStations = [15, 27];
    for (const s of avenueStations) {
      this._place(t.sidewalkPlanter, s, 0, -7.5, 0, propShadows, true);
      this._place(t.sidewalkPlanter, -s, 0, -7.5, 0, propShadows, true);
      this._place(t.sidewalkPlanter, s, 0, 7.5, Math.PI, propShadows, true);
      this._place(t.sidewalkPlanter, -s, 0, 7.5, Math.PI, propShadows, true);

      this._place(t.sidewalkPlanter, -7.5, 0, s, Math.PI / 2, propShadows, true);
      this._place(t.sidewalkPlanter, -7.5, 0, -s, Math.PI / 2, propShadows, true);
      this._place(t.sidewalkPlanter, 7.5, 0, s, -Math.PI / 2, propShadows, true);
      this._place(t.sidewalkPlanter, 7.5, 0, -s, -Math.PI / 2, propShadows, true);
    }

    const bollardOffsets = [11.5, 13.0];
    for (const d of bollardOffsets) {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          this._place(t.propBollard, sx * d, 0, sz * 6.45, 0, propShadows, true);
          this._place(t.propBollard, sx * 6.45, 0, sz * d, 0, propShadows, true);
        }
      }
    }

    const groundPropShadows = { castShadow: false, receiveShadow: true };
    const manholes = [
      [16.5, -0.15, 2.2],
      [-17.5, -0.15, -2.2],
      [2.2, -0.15, -18.5],
      [-2.2, -0.15, 19.5],
    ];
    for (const [x, y, z] of manholes) {
      this._place(t.propManhole, x, y, z, 0, groundPropShadows);
    }

    const drains = [
      [14.5, -0.15, 5.45],
      [-14.5, -0.15, -5.45],
      [5.45, -0.15, 16.5],
      [-5.45, -0.15, -16.5],
    ];
    for (const [x, y, z] of drains) {
      this._place(t.propDrain, x, y, z, 0, groundPropShadows);
    }
  }

  _setupAtmosphere() {
    this.scene.background = null;
    this.scene.fog = new THREE.FogExp2(PALETTE.fog, 0.0058);
  }

  _setupLighting() {
    // Twilight sky-to-ground hemisphere fill for consistent building & player readability
    const hemi = new THREE.HemisphereLight(0x8b93ff, 0x26173d, 1.3);
    this._hemiLight = hemi;
    this._worldRoot.add(hemi);

    // Primary sunset directional light aligned directly with the sky sun vector
    const sunDir = this.skyAtmosphere.sunDirection;
    const sunLight = new THREE.DirectionalLight(PALETTE.sunsetSun, 2.45);
    this._sunLight = sunLight;
    sunLight.position.copy(sunDir).multiplyScalar(75);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 160;
    const d = 44;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0008;
    this._worldRoot.add(sunLight);

    // Subtle cool twilight counter-fill from opposite SE sky
    const twilightFill = new THREE.DirectionalLight(0x7c8cf8, 0.55);
    this._twilightFill = twilightFill;
    twilightFill.position.set(24, 18, 30);
    this._worldRoot.add(twilightFill);

    const intersectionGlow = new THREE.PointLight(PALETTE.arcaneBlue, 38, 48, 1.4);
    this._intersectionGlow = intersectionGlow;
    intersectionGlow.position.set(0, 9, 0);
    this._worldRoot.add(intersectionGlow);

    const conduitLight = new THREE.PointLight(PALETTE.mysticPurple, 64, 42, 1.35);
    this._conduitLight = conduitLight;
    conduitLight.position.set(
      this._conduitCenter.x,
      this._conduitCenter.y + 3.2,
      this._conduitCenter.z
    );
    this._worldRoot.add(conduitLight);
  }

  /**
   * Shift city fog and ambient lighting into a darker threatening hue during the Invasion Leader fight.
   * @param {boolean} active
   * @param {boolean} [enraged=false]
   */
  setBossThreatAtmosphere(active, enraged = false) {
    if (this.scene.fog) {
      if (!active) {
        this.scene.fog.color.setHex(PALETTE.fog);
        this.scene.fog.density = 0.0058;
      } else if (enraged) {
        this.scene.fog.color.setHex(0x280c1f);
        this.scene.fog.density = 0.0086;
      } else {
        this.scene.fog.color.setHex(0x1f0d2b);
        this.scene.fog.density = 0.0076;
      }
    }
    if (this._sunLight) {
      this._sunLight.intensity = active ? (enraged ? 2.05 : 2.2) : 2.45;
      this._sunLight.color.setHex(active && enraged ? 0xfb7185 : PALETTE.sunsetSun);
    }
    if (this._hemiLight) {
      this._hemiLight.intensity = active ? 1.2 : 1.3;
    }
    if (this._intersectionGlow) {
      this._intersectionGlow.color.setHex(active ? (enraged ? 0xf43f5e : 0xa855f7) : PALETTE.arcaneBlue);
      this._intersectionGlow.intensity = active ? 48 : 38;
    }
  }

  _setupHorizonGround() {
    const groundGeo = new THREE.PlaneGeometry(420, 420);
    const groundMat = new THREE.MeshStandardMaterial({
      color: PALETTE.ground,
      roughness: 0.92,
      metalness: 0.08,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.17;
    ground.receiveShadow = true;
    this._worldRoot.add(ground);
  }

  _setupObsidianConduit() {
    const { x, y, z } = this._conduitCenter;

    const coreGeo = new THREE.OctahedronGeometry(0.9, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x111936,
      emissive: PALETTE.arcaneBlue,
      emissiveIntensity: 0.75,
      roughness: 0.18,
      metalness: 0.85,
      flatShading: true,
    });
    this._core = new THREE.Mesh(coreGeo, coreMat);
    this._core.scale.set(0.85, 1.65, 0.85);
    this._core.position.set(x, y + 2.1, z);
    this._worldRoot.add(this._core);

    const innerGeo = new THREE.OctahedronGeometry(1.18, 0);
    const innerMat = new THREE.MeshBasicMaterial({
      color: PALETTE.violetGlow,
      wireframe: true,
      transparent: true,
      opacity: 0.6,
    });
    this._innerCore = new THREE.Mesh(innerGeo, innerMat);
    this._innerCore.scale.set(0.92, 1.78, 0.92);
    this._innerCore.position.set(x, y + 2.1, z);
    this._worldRoot.add(this._innerCore);

    const ringSpecs = [
      { radius: 1.9, tube: 0.025, color: PALETTE.electricCyan, sx: 0.25, sy: 0.5, sz: 0.12 },
      { radius: 2.35, tube: 0.02, color: PALETTE.violetGlow, sx: -0.2, sy: 0.34, sz: -0.24 },
      { radius: 2.75, tube: 0.016, color: PALETTE.arcaneBlue, sx: 0.12, sy: -0.26, sz: 0.2 },
    ];

    for (const spec of ringSpecs) {
      const geo = new THREE.TorusGeometry(spec.radius, spec.tube, 12, 96);
      const mat = new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: 0.78,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y + 2.1, z);
      this._worldRoot.add(mesh);
      this._rings.push({ mesh, sx: spec.sx, sy: spec.sy, sz: spec.sz });
    }
  }

  _setupParticleField() {
    const count = 200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    this._particleSpeeds = new Float32Array(count);

    const blue = new THREE.Color(PALETTE.electricCyan);
    const purple = new THREE.Color(PALETTE.violetGlow);
    const amber = new THREE.Color(PALETTE.amberMote);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 70;
      positions[i * 3 + 1] = Math.random() * 22;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 70;

      const roll = Math.random();
      const c =
        roll < 0.45
          ? blue.clone().lerp(purple, Math.random())
          : purple.clone().lerp(amber, Math.random() * 0.85);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;

      this._particleSpeeds[i] = 0.22 + Math.random() * 0.45;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 0.35,
      map: createMoteTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this._particles = new THREE.Points(geometry, material);
    this._worldRoot.add(this._particles);
  }
}
