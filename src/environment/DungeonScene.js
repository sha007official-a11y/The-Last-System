import * as THREE from 'three';
import {
  DUNGEON_ASSET_FILES,
  DUNGEON_GLTF_BASE_PATH,
  DUNGEON_TEXTURES_BASE_PATH,
} from '../assets/dungeonAssetCatalog.js';
import { AssetLoader } from '../engine/AssetLoader.js';
import { MagicGate } from './MagicGate.js';

const DUNGEON_PALETTE = Object.freeze({
  background: 0x050510,
  fog: 0x080718,
  metalTint: 0x626a8a,
  floorTint: 0x4f5672,
  columnTint: 0x6a7294,
  crystalCore: 0xa855f7,
  crystalDeep: 0x6d28d9,
  arcaneBlue: 0x60a5fa,
});

const WALKABLE_ZONES = [
  // 1. Entrance vestibule
  { minX: -9.1, maxX: 9.1, minZ: 10.6, maxZ: 24.4 },
  // Entrance -> Upper Corridor threshold
  { minX: -1.65, maxX: 1.65, minZ: 8.8, maxZ: 11.4 },
  // 2. Upper Abyssal Corridor & First Crossroads
  { minX: -3.25, maxX: 3.25, minZ: -14.6, maxZ: 10.0 },
  // First Crossroads -> West Catacomb bridge
  { minX: -9.2, maxX: -2.2, minZ: -3.5, maxZ: -0.5 },
  // West Catacomb Chamber
  { minX: -23.0, maxX: -8.7, minZ: -11.1, maxZ: 7.1 },
  // First Crossroads -> East Exploration bridge
  { minX: 2.2, maxX: 9.2, minZ: -3.5, maxZ: -0.5 },
  // East Exploration Chamber (Relic sanctum)
  { minX: 8.7, maxX: 23.0, minZ: -11.1, maxZ: 7.1 },
  // Upper Corridor -> Sanctum Guardian Hall threshold
  { minX: -1.65, maxX: 1.65, minZ: -15.4, maxZ: -13.2 },
  // 3. Sanctum Guardian Hall (Central Chamber 1)
  { minX: -11.1, maxX: 11.1, minZ: -41.1, maxZ: -14.6 },
  // Sanctum Hall -> Lower Ruined Corridor threshold
  { minX: -2.25, maxX: 2.25, minZ: -42.5, maxZ: -40.2 },
  // 4. Lower Ruined Corridor & Second Crossroads
  { minX: -3.25, maxX: 3.25, minZ: -69.5, maxZ: -41.5 },
  // Second Crossroads -> West Ruined Crypt bridge
  { minX: -9.2, maxX: -2.2, minZ: -57.5, maxZ: -54.5 },
  // West Ruined Crypt Chamber
  { minX: -23.0, maxX: -8.7, minZ: -65.1, maxZ: -46.9 },
  // Second Crossroads -> East Shattered Crystal Vault bridge
  { minX: 2.2, maxX: 9.2, minZ: -57.5, maxZ: -54.5 },
  // East Shattered Crystal Vault
  { minX: 8.7, maxX: 23.0, minZ: -65.1, maxZ: -46.9 },
  // Lower Corridor -> Shattered Underhalls threshold
  { minX: -2.25, maxX: 2.25, minZ: -71.0, maxZ: -68.0 },
  // 5. Shattered Underhalls (Combat Chamber 2)
  { minX: -11.1, maxX: 11.1, minZ: -101.1, maxZ: -69.6 },
  // Shattered Underhalls -> Grand Processional threshold
  { minX: -2.4, maxX: 2.4, minZ: -103.0, maxZ: -99.8 },
  // 6. Grand Eclipse Processional Corridor
  { minX: -3.25, maxX: 3.25, minZ: -122.0, maxZ: -101.5 },
  // Processional -> Final Boss Arena threshold
  { minX: -2.6, maxX: 2.6, minZ: -123.5, maxZ: -120.5 },
  // 7. Final Boss Arena (Sanctum of the Eclipse, 32m x 32m)
  { minX: -15.2, maxX: 15.2, minZ: -153.5, maxZ: -121.5 },
  // Boss Arena -> Far-End Portal Terrace Stairway
  { minX: -3.6, maxX: 3.6, minZ: -158.2, maxZ: -153.0 },
  // Far-End Northern Portal Terrace
  { minX: -7.5, maxX: 7.5, minZ: -165.4, maxZ: -157.8 },
];

/**
 * Radial glow texture for subterranean abyssal mana particles.
 * @returns {THREE.CanvasTexture}
 */
function createAbyssalMoteTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.32, 'rgba(192, 132, 252, 0.85)');
  grad.addColorStop(0.7, 'rgba(59, 130, 246, 0.25)');
  grad.addColorStop(1, 'rgba(5, 5, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Dungeon Environment Phase 2: Playable Prototype built with Modular SciFi MegaKit [Standard]
 * re-themed into a dark-fantasy ancient alien sanctum:
 * - Large Dungeon Entrance with return MagicGate
 * - Main Corridor with abyss chasm glass walkways and breached walls
 * - East Exploration Chamber with raised relic alcove, animated chest & ventilation fan
 * - Combat Chamber with 10 m colonnade, central ritual dais, and elevated flanking galleries
 * - Visible deeper north passage behind a sealed arcane gate
 */
export class DungeonScene {
  /**
   * @param {THREE.Scene} scene
   * @param {THREE.PerspectiveCamera} [camera]
   */
  constructor(scene, camera = null) {
    this.scene = scene;
    this.camera = camera;

    this._loader = new AssetLoader(DUNGEON_GLTF_BASE_PATH, {
      textureResourcePath: DUNGEON_TEXTURES_BASE_PATH,
    });
    this._root = null;
    this._templates = {};
    this._placements = new Map();
    this._instancedMeshes = [];
    this._colliders = [];
    this._mixers = [];
    this._crystalMats = [];
    this._torchFlames = [];
    this._sealShaderMat = null;
    this._extraDisposables = [];
    this._particles = null;
    this._particleSpeeds = null;
    this.magicGate = null;
    this.exitPortal = null;
    this._exitPortalActive = false;
    this._exitPortalRise = 0;
    this._exitVortexGroup = null;
    this._portalSealVeil = null;
    this._isBuilt = false;

    this.spawnPosition = new THREE.Vector3(0, 0, 15.5);
    this.spawnYaw = Math.PI; // Facing North (-Z) down the Dungeon
  }

  /**
   * Load selected MegaKit glTF assets, apply dark-fantasy materials, batch instanced geometry,
   * set up lighting/fog/crystals/cables, and place the entrance MagicGate.
   * @returns {Promise<void>}
   */
  async build() {
    if (this._isBuilt) return;
    this._isBuilt = true;

    this._placements.clear();
    this._instancedMeshes = [];
    this._colliders = [];
    this._mixers = [];
    this._crystalMats = [];
    this._torchFlames = [];
    this._extraDisposables = [];
    this._exitPortalActive = false;
    this._exitPortalRise = 0;
    this._exitVortexGroup = null;
    this._portalSealVeil = null;

    this._root = new THREE.Group();
    this._root.name = 'DungeonPrototypeRoot';
    this.scene.add(this._root);

    this.scene.background = new THREE.Color(DUNGEON_PALETTE.background);
    this.scene.environment = null;
    this.scene.fog = new THREE.FogExp2(DUNGEON_PALETTE.fog, 0.019);

    const [templates, magicGate, exitPortal] = await Promise.all([
      this._loader.loadCatalog(DUNGEON_ASSET_FILES, { isCityAsset: false }),
      new MagicGate({ scale: 0.0076, interactRadius: 4.6 }).load(),
      new MagicGate({
        scale: 0.0086,
        interactRadius: 5.4,
        runeColor: 0xdc2626,
        lightColor: 0xa855f7,
        portalColorA: 0x7e22ce,
        portalColorB: 0xe11d48,
        rimColor: 0xfca5a5,
      }).load(),
    ]);
    this._templates = templates;
    this._rethemeAllTemplates();

    this._setupLighting();
    this._buildAbyssBackdrop();
    this._buildEntranceZone();
    this._buildMainCorridor();
    this._buildWestCatacombChamber();
    this._buildExplorationChamber();
    this._buildCombatChamber();
    this._buildLowerCorridorAndRuinedWings();
    this._buildShatteredUnderhalls();
    this._buildBossCorridorAndArena();
    this._buildCrystalClusters();
    this._buildDungeonTorchesAndRocks();
    this._setupParticleField();

    this._flushInstancedPlacements();

    // Place Entrance MagicGate at South Vestibule facing North (-Z)
    magicGate.setPlacement(0, 0, 22.0, -Math.PI / 2);
    this._root.add(magicGate.root);
    this._colliders.push(...magicGate.getColliders());
    this.magicGate = magicGate;

    // Cache far-end Dark Forest Portal Gate off-scene until Final Boss is defeated
    exitPortal.root.visible = false;
    this.exitPortal = exitPortal;
  }

  /**
   * Dissolve the northern boss-sanctum seal and reveal the full 3D Portal Gate
   * on the far-end Portal Terrace at the deepest north edge of the dungeon.
   */
  spawnExitPortalAt() {
    if (!this._root || !this.exitPortal || this._exitPortalActive) return;

    if (this._portalSealVeil) {
      this._portalSealVeil.visible = false;
    }

    const px = 0;
    const pz = -162.5;
    const py = this.getGroundHeight(px, pz); // 2.0 on the far-end Portal Terrace

    // Facing South (+Z) down the grand axis of the dungeon
    this.exitPortal.setPlacement(px, py - 4.8, pz, Math.PI / 2);
    this.exitPortal.root.visible = true;
    this._root.add(this.exitPortal.root);

    // Dramatic dark-purple + crimson vortex erupting on the northern Portal Terrace
    const vortex = new THREE.Group();
    vortex.position.set(px, py + 0.14, pz);

    const outerRingGeo = new THREE.RingGeometry(2.8, 3.85, 48);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x9333ea,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;

    const innerRingGeo = new THREE.RingGeometry(1.2, 2.4, 40);
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.06;

    const corePillarGeo = new THREE.CylinderGeometry(1.25, 2.45, 7.2, 24, 1, true);
    const corePillarMat = new THREE.MeshBasicMaterial({
      color: 0x7e22ce,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const corePillar = new THREE.Mesh(corePillarGeo, corePillarMat);
    corePillar.position.y = 3.6;

    vortex.add(outerRing, innerRing, corePillar);
    this._root.add(vortex);
    this._exitVortexGroup = vortex;
    this._extraDisposables.push(
      outerRingGeo,
      outerRingMat,
      innerRingGeo,
      innerRingMat,
      corePillarGeo,
      corePillarMat
    );

    this._exitPortalActive = true;
    this._exitPortalRise = 0;
  }

  /**
   * Check whether Hero is within interaction distance of the Boss-Defeat Dark Forest Portal.
   * @param {THREE.Vector3} position
   * @returns {boolean}
   */
  isNearExitPortal(position) {
    return Boolean(this._exitPortalActive && this.exitPortal?.isPlayerNear(position));
  }

  /**
   * Check whether the Hero is within [E] interaction range of the return MagicGate.
   * @param {THREE.Vector3} position
   * @returns {boolean}
   */
  isNearMagicGate(position) {
    return Boolean(this.magicGate && this.magicGate.isPlayerNear(position));
  }

  /**
   * Exact walkable floor/stair/dais elevation across all Dungeon zones.
   * @param {number} x
   * @param {number} z
   * @returns {number}
   */
  getGroundHeight(x, z) {
    // 1. Exploration Chamber raised Relic Alcove (x = 19..24, z = -4..0, height 1.0)
    if (x >= 18.9 && x <= 24.0 && z >= -4.1 && z <= 0.1) {
      return 1.0;
    }
    if (x >= 16.9 && x < 18.9 && z >= -3.15 && z <= -0.85) {
      return ((x - 16.9) / 2.0) * 1.0;
    }

    // 2. Sanctum Hall Flanking Galleries (West x: -12..-8, East x: +8..+12, z: -34..-22, height 2.0)
    if (Math.abs(x) >= 7.85 && Math.abs(x) <= 12.2) {
      if (z <= -22.0 && z >= -34.2) return 2.0;
      if (z < -18.0 && z > -22.0) return ((-18.0 - z) / 4.0) * 2.0;
    }

    // 3. Sanctum Hall circular ritual dais (Platform_Round1 scaled 1.35 at (0, 0, -28))
    const daisDist = Math.hypot(x, z + 28.0);
    if (daisDist <= 3.65) return 0.19;
    if (daisDist < 4.15) return ((4.15 - daisDist) / 0.5) * 0.19;

    // 4. Shattered Underhall ritual dais (Platform_Round1 scaled 1.35 at (0, 0, -86))
    const underhallDaisDist = Math.hypot(x, z + 86.0);
    if (underhallDaisDist <= 3.65) return 0.19;
    if (underhallDaisDist < 4.15) return ((4.15 - underhallDaisDist) / 0.5) * 0.19;

    // 5. Final Boss Arena Eclipse Ritual Dais (Platform_Round1 scaled 1.65 at (0, 0, -138))
    const arenaDaisDist = Math.hypot(x, z + 138.0);
    if (arenaDaisDist <= 4.35) return 0.22;
    if (arenaDaisDist < 4.95) return ((4.95 - arenaDaisDist) / 0.6) * 0.22;

    // 6. Far-End Northern Portal Stairway & Terrace (z: -154..-158 ramp, z <= -158 terrace height 2.0)
    if (Math.abs(x) <= 4.1 && z <= -154.0 && z > -158.0) {
      return ((-154.0 - z) / 4.0) * 2.0;
    }
    if (Math.abs(x) <= 8.0 && z <= -158.0 && z >= -166.0) {
      return 2.0;
    }

    return 0;
  }

  /**
   * Enforce airtight walkable zone bounds, gallery edges, and solid column/prop colliders.
   * @param {THREE.Vector3} pos
   * @param {number} radius
   */
  resolveCollision(pos, radius) {
    this._clampToWalkableZones(pos, radius);

    // Keep northern Portal Stairway sealed until the Final Boss is defeated
    if (!this._exitPortalActive && pos.z < -153.2) {
      pos.z = -153.2;
    }

    // Keep player out from under raised exploration alcove if approaching from sides
    if (pos.y < 0.65) {
      const alcoveBox = new THREE.Box3(
        new THREE.Vector3(18.95, 0, -4.05),
        new THREE.Vector3(24.0, 1.05, 0.05)
      );
      this._pushOutOfBox(pos, radius, alcoveBox);
    }

    // Combat Chamber flanking gallery collision: solid side under-deck when below, rail guard when above
    if (pos.z <= -21.8 && pos.z >= -34.2) {
      if (pos.y < 1.35) {
        if (pos.x < -7.55) pos.x = -7.55;
        if (pos.x > 7.55) pos.x = 7.55;
      } else {
        if (pos.x < 0 && pos.x > -8.45) pos.x = -8.45;
        if (pos.x > 0 && pos.x < 8.45) pos.x = 8.45;
      }
    }

    for (const box of this._colliders) {
      if (pos.y >= box.max.y - 0.18) continue;
      this._pushOutOfBox(pos, radius, box);
    }
  }

  /**
   * Check whether a position (x, z) lies cleanly inside any walkable dungeon floor zone.
   */
  _isPointInWalkableZone(x, z, margin = 0.0) {
    for (const zone of WALKABLE_ZONES) {
      if (
        x >= zone.minX - margin &&
        x <= zone.maxX + margin &&
        z >= zone.minZ - margin &&
        z <= zone.maxZ + margin
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Fast 2D line-of-sight check preventing enemies from attacking or aggroing directly through walls.
   * @param {THREE.Vector3} fromPos
   * @param {THREE.Vector3} toPos
   * @returns {boolean}
   */
  hasLineOfSight(fromPos, toPos) {
    const dx = toPos.x - fromPos.x;
    const dz = toPos.z - fromPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.6) return true;

    const steps = Math.min(28, Math.max(4, Math.ceil(dist / 0.85)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = fromPos.x + dx * t;
      const sz = fromPos.z + dz * t;
      if (!this._isPointInWalkableZone(sx, sz, 0.25)) {
        return false;
      }
      for (const box of this._colliders) {
        if (box.max.y < 1.2) continue;
        if (sx >= box.min.x && sx <= box.max.x && sz >= box.min.z && sz <= box.max.z) {
          return false;
        }
      }
    }
    return true;
  }

  /**
   * Pull the follow camera inward if it leaves narrow corridors or clips behind dungeon walls.
   * @param {THREE.Vector3} lookAtPos
   * @param {THREE.Vector3} camPos
   */
  clampCameraPosition(lookAtPos, camPos) {
    const dx = camPos.x - lookAtPos.x;
    const dy = camPos.y - lookAtPos.y;
    const dz = camPos.z - lookAtPos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist <= 1.2) return;

    const steps = Math.min(20, Math.max(6, Math.ceil(dist / 0.45)));
    let lastSafeT = 0;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sx = lookAtPos.x + dx * t;
      const sz = lookAtPos.z + dz * t;
      if (!this._isPointInWalkableZone(sx, sz, 0.45)) {
        const pullT = Math.max(0.28, lastSafeT);
        camPos.set(
          lookAtPos.x + dx * pullT,
          lookAtPos.y + dy * pullT,
          lookAtPos.z + dz * pullT
        );
        return;
      }
      lastSafeT = t;
    }
  }

  /**
   * Advance portal animation, animated facility props, glowing crystals, and abyss particles.
   * @param {number} delta
   * @param {number} elapsed
   */
  update(delta, elapsed) {
    this.magicGate?.update(delta, elapsed);
    if (this._exitPortalActive && this.exitPortal) {
      this.exitPortal.update(delta, elapsed);
      if (this._exitPortalRise < 1) {
        this._exitPortalRise = Math.min(1, this._exitPortalRise + delta / 0.48);
        const eased = 1 - (1 - this._exitPortalRise) ** 3;
        const baseGround = this.getGroundHeight(
          this.exitPortal.root.position.x,
          this.exitPortal.root.position.z
        );
        this.exitPortal.root.position.y = baseGround - 4.8 * (1 - eased);
        if (this._exitPortalRise >= 1) {
          this.exitPortal.setPlacement(
            this.exitPortal.root.position.x,
            baseGround,
            this.exitPortal.root.position.z,
            Math.PI / 2
          );
          this._colliders.push(...this.exitPortal.getColliders());
        }
      }
      if (this._exitVortexGroup) {
        const [outer, inner, pillar] = this._exitVortexGroup.children;
        if (outer) outer.rotation.z += delta * 1.4;
        if (inner) inner.rotation.z -= delta * 2.3;
        if (pillar) pillar.rotation.y += delta * 1.8;
      }
    }

    for (const mixer of this._mixers) {
      mixer.update(delta);
    }

    for (const mat of this._crystalMats) {
      mat.emissiveIntensity = 1.45 + Math.sin(elapsed * 2.2) * 0.25;
    }

    for (let i = 0; i < this._torchFlames.length; i++) {
      const f = this._torchFlames[i];
      const pulse = 0.9 + Math.sin(elapsed * 7.4 + i * 1.7) * 0.14 + Math.cos(elapsed * 13.1 + i) * 0.06;
      f.scale.set(pulse * 0.92, pulse * 1.15, pulse * 0.92);
    }

    if (this._sealShaderMat) {
      this._sealShaderMat.uniforms.uTime.value = elapsed;
    }

    if (this._particles && this._particleSpeeds) {
      const posAttr = this._particles.geometry.getAttribute('position');
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) + this._particleSpeeds[i] * delta;
        if (y > 8.2) y = 0.25;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }
  }

  /**
   * Safely release all MegaKit geometries, materials, shared textures, MagicGate, and fog.
   */
  dispose() {
    if (!this._isBuilt) return;
    this._isBuilt = false;

    for (const mixer of this._mixers) {
      mixer.stopAllAction();
    }
    this._mixers = [];

    if (this.magicGate) {
      this.magicGate.dispose();
      this.magicGate = null;
    }
    if (this.exitPortal) {
      this.exitPortal.dispose();
      this.exitPortal = null;
    }
    this._exitPortalActive = false;
    this._exitVortexGroup = null;

    for (const item of this._extraDisposables) {
      item.dispose();
    }
    this._extraDisposables = [];

    for (const inst of this._instancedMeshes) {
      inst.dispose();
    }
    this._instancedMeshes = [];

    if (this._root) {
      this._root.traverse((node) => {
        if (node.isMesh && !node.isInstancedMesh) {
          node.geometry?.dispose();
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          for (const m of mats) m?.dispose();
        }
      });
      this.scene.remove(this._root);
      this._root = null;
    }

    this._loader.dispose();
    this._placements.clear();
    this._templates = {};
    this._crystalMats = [];
    this._torchFlames = [];
    this._sealShaderMat = null;
    this._portalSealVeil = null;
    this._colliders = [];
    this._particles = null;
    this.scene.fog = null;
    this.scene.background = null;
  }

  // ---------------------------------------------------------------------------
  // Template Material Dark-Fantasy Re-theming
  // ---------------------------------------------------------------------------

  _rethemeAllTemplates() {
    const visited = new Set();

    for (const [key, root] of Object.entries(this._templates)) {
      const isFloor =
        key.startsWith('platform') || key.startsWith('stairs');
      const isColumn = key.startsWith('column');

      root.traverse((node) => {
        if (!node.isMesh) return;
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of mats) {
          if (!mat || visited.has(mat)) continue;
          visited.add(mat);

          const name = mat.name || '';
          if (name === 'M_Glass') {
            mat.color.setHex(0x161430);
            mat.emissive = new THREE.Color(0x312e81);
            mat.emissiveIntensity = 0.48;
            mat.transparent = true;
            mat.opacity = 0.42;
            mat.roughness = 0.16;
            mat.metalness = 0.28;
          } else if (
            name === 'M_Light' ||
            name === 'M_LightFade_Red' ||
            name === 'M_Decal_Screen' ||
            name === 'MI_Decal_Red'
          ) {
            mat.color.setHex(0xc4b5fd);
            mat.emissive = new THREE.Color(name === 'M_Decal_Screen' ? 0x60a5fa : 0x9333ea);
            mat.emissiveIntensity = 1.55;
          } else {
            const tintHex = isFloor
              ? DUNGEON_PALETTE.floorTint
              : isColumn
                ? DUNGEON_PALETTE.columnTint
                : DUNGEON_PALETTE.metalTint;
            mat.color.multiply(new THREE.Color(tintHex));
            mat.roughness = Math.max(mat.roughness ?? 0.5, 0.56);
            mat.metalness = Math.min(0.62, Math.max(0.28, mat.metalness ?? 0.35));
          }
          mat.needsUpdate = true;
        }
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Zone Assembly
  // ---------------------------------------------------------------------------

  _buildAbyssBackdrop() {
    // Abyssal void plane far beneath glass chasm grates and perimeter walls
    const voidGeo = new THREE.PlaneGeometry(420, 420);
    const voidMat = new THREE.MeshBasicMaterial({ color: 0x04030c });
    const voidPlane = new THREE.Mesh(voidGeo, voidMat);
    voidPlane.rotation.x = -Math.PI / 2;
    voidPlane.position.set(0, -5.2, -72);
    this._root.add(voidPlane);
    this._extraDisposables.push(voidGeo, voidMat);

    // Chasm base stone shelves beneath upper/lower glass grates and processional bridge
    const chasmGeo = new THREE.BoxGeometry(12, 0.6, 150);
    const chasmMat = new THREE.MeshStandardMaterial({
      color: 0x111226,
      roughness: 0.9,
      metalness: 0.15,
    });
    const chasmFloor = new THREE.Mesh(chasmGeo, chasmMat);
    chasmFloor.position.set(0, -4.4, -64);
    this._root.add(chasmFloor);
    this._extraDisposables.push(chasmGeo, chasmMat);
  }

  _buildEntranceZone() {
    // 5x4 floor grid (x: -8,-4,0,4,8; z: 12,16,20,24 -> covers [-10..10] x [10..26])
    const xs = [-8, -4, 0, 4, 8];
    const zs = [12, 16, 20, 24];
    for (const x of xs) {
      for (const z of zs) {
        const key = x === 0 ? 'platformSquares' : 'platformDark';
        this._queueInstance(key, x, 0, z, 0, 1, { castShadow: false, receiveShadow: true });
      }
    }

    // West & East perimeter walls (5 m high = 3m wall + 2m TopCables/TopAstra)
    for (const z of zs) {
      const westKey = z === 16 ? 'wallWindow' : 'wallAstraDivided';
      const eastKey = z === 20 ? 'wallWindow' : 'wallAstra';
      this._queueInstance(westKey, -8, 0, z, 0);
      this._queueInstance('topCables', -8, 0, z, 0, 1, { castShadow: false });
      this._queueInstance(eastKey, 8, 0, z, Math.PI);
      this._queueInstance('topCables', 8, 0, z, Math.PI, 1, { castShadow: false });
    }

    // South enclosure behind MagicGate (z = 24, +Z face)
    for (const x of xs) {
      this._queueInstance('wallAstraDivided', x, 0, 24, Math.PI / 2);
      this._queueInstance('topAstra', x, 0, 24, Math.PI / 2, 1, { castShadow: false });
    }

    // North wall (z = 12, -Z face) with center doorway gap at x = 0
    for (const x of [-8, -4, 4, 8]) {
      this._queueInstance('wallAstra', x, 0, 12, -Math.PI / 2);
      this._queueInstance('topCables', x, 0, 12, -Math.PI / 2, 1, { castShadow: false });
    }
    this._queueInstance('doorFrameSquareTall', 0, 0, 10.0, 0);
    // Parted ancient bulkhead doors framing entrance exit
    this._queueInstance('doorDarkMetal', -1.5, 0, 10.0, 0, 1, { withCollider: true });
    this._queueInstance('doorDarkMetal', 3.6, 0, 10.0, 0, 1, { withCollider: true });

    // Corner columns & lighting accents
    for (const [cx, cz] of [[-9.1, 24.4], [9.1, 24.4], [-9.1, 10.9], [9.1, 10.9], [-4.4, 15.5], [4.4, 15.5]]) {
      this._queueInstance('columnHollow', cx, 0, cz, 0, 1, { withCollider: true });
    }

    // Ancient System access monolith mounted on West entrance wall & floor lights
    this._queueInstance('propAccessPoint', -9.1, 0.0, 14.0, 0, 1.0, { withCollider: true });
    this._queueInstance('propLightFloor', -2.6, 0, 18.0, Math.PI / 2);
    this._queueInstance('propLightFloor', 2.6, 0, 18.0, Math.PI / 2);
    this._queueInstance('propCrate3', 7.2, 0.5, 13.4, 0.35, 1, { withCollider: true });
  }

  _buildMainCorridor() {
    // 2x6 floor corridor (x: -2, +2; z: +8, +4, 0, -4, -8, -12)
    const zs = [8, 4, 0, -4, -8, -12];
    for (const z of zs) {
      const centerGlass = z === 4 || z === -4 || z === -8;
      if (centerGlass) {
        this._queueInstance('platformWindowWide', -2, 0, z, 0, 1, { castShadow: false });
        this._queueInstance('platformWindowWide', 2, 0, z, 0, 1, { castShadow: false });
      } else {
        this._queueInstance('platformDark', -2, 0, z, 0, 1, { castShadow: false });
        this._queueInstance('platformSquares', 2, 0, z, 0, 1, { castShadow: false });
      }

      // West wall (-X side): leave z = 0 / -4 doorway opening at z = -2 into West Catacomb Chamber
      if (z !== 0 && z !== -4) {
        const westWall = z === -8 ? 'wallAstraBroken' : z === 4 ? 'wallWindow' : 'wallAstra';
        this._queueInstance(westWall, -2, 0, z, 0);
        this._queueInstance('topCables', -2, 0, z, 0, 1, { castShadow: false });
      } else {
        this._queueInstance('topAstra', -2, 0, z, 0, 1, { castShadow: false });
      }

      // East wall (+X side): leave z = 0 / -4 doorway opening at z = -2 into Exploration Chamber
      if (z !== 0 && z !== -4) {
        const eastWall = z === 4 ? 'wallAstraBroken' : 'wallWindow';
        this._queueInstance(eastWall, 2, 0, z, Math.PI);
        this._queueInstance('topCables', 2, 0, z, Math.PI, 1, { castShadow: false });
      } else {
        this._queueInstance('topAstra', 2, 0, z, Math.PI, 1, { castShadow: false });
      }

      // Structural wall ribs & ceiling truss beams every 4 m
      if (z !== 0 && z !== -4) {
        this._queueInstance('columnAstra', -3.6, 0, z, 0);
        this._queueInstance('columnAstra', 3.6, 0, z, Math.PI);
      }
      if (z === 8 || z === 0 || z === -8) {
        this._queueInstance('columnSupport', -2, 4.95, z, 0, 1, { castShadow: false });
        this._queueInstance('columnSupport', 2, 4.95, z, 0, 1, { castShadow: false });
      }
    }

    // West corridor edge gaps flanking the z = -2 Door_Frame_A opening + West Catacomb bridge
    this._queueInstance('wallAstraDivided', -2, 0, 2, 0);
    this._queueInstance('wallAstraDivided', -2, 0, -6, 0);
    this._queueInstance('doorFrameA', -4.0, 0, -2.0, Math.PI / 2);
    this._queueInstance('platformMetal2', -6.0, 0, -2.0, 0, 1, { castShadow: false });
    this._queueInstance('propRail4', -8.0, 0, -0.05, Math.PI / 2);
    this._queueInstance('propRail4', -8.0, 0, -3.95, Math.PI / 2);

    // Fill East corridor edge gaps flanking the z = -2 Door_Frame_A opening (z = +2..-6)
    this._queueInstance('wallAstraDivided', 2, 0, 2, Math.PI);
    this._queueInstance('wallAstraDivided', 2, 0, -6, Math.PI);
    // East Branch Doorway (rotY = Math.PI/2 aligns door across Z spanning -4.4..+0.4 around z=-2)
    this._queueInstance('doorFrameA', 4.0, 0, -2.0, Math.PI / 2);

    // Bridge tile connecting Corridor East Doorway (x=4) -> Exploration Chamber (x=8)
    this._queueInstance('platformMetal2', 6.0, 0, -2.0, 0, 1, { castShadow: false });
    this._queueInstance('propRail4', 8.0, 0, -0.05, Math.PI / 2);
    this._queueInstance('propRail4', 8.0, 0, -3.95, Math.PI / 2);

    // Subtle guiding rune lights leading straight North into Combat Chamber
    this._queueInstance('propLightFloor', 0, 0.02, 5.0, 0);
    this._queueInstance('propLightFloor', 0, 0.02, -9.5, 0);

    // North Combat Chamber portal frame
    this._queueInstance('doorFrameSquare', 0, 0, -14.0, 0);
  }

  _buildWestCatacombChamber() {
    // 4x5 floor grid (x: -10, -14, -18, -22; z: -10, -6, -2, +2, +6 -> spans x=[-24..-8], z=[-12..8])
    const xs = [-10, -14, -18, -22];
    const zs = [-10, -6, -2, 2, 6];

    for (const x of xs) {
      for (const z of zs) {
        const key = (x + z) % 8 === 0 ? 'platformSquares' : 'platformDark';
        this._queueInstance(key, x, 0, z, 0, 1, { castShadow: false });
      }
    }

    for (const x of xs) {
      this._queueInstance(x === -18 ? 'wallBandBroken' : 'wallAstra', x, 0, -10, -Math.PI / 2);
      this._queueInstance('topWindow', x, 0, -10, -Math.PI / 2, 1, { castShadow: false });

      this._queueInstance(x === -14 ? 'wallAstraBroken' : 'wallAstraDivided', x, 0, 6, Math.PI / 2);
      this._queueInstance('topCables', x, 0, 6, Math.PI / 2, 1, { castShadow: false });
    }

    for (const z of zs) {
      const westWall = z === 2 ? 'wallAstraBroken' : 'wallAstra';
      this._queueInstance(westWall, -22, 0, z, 0);
      this._queueInstance('topAstra', -22, 0, z, 0, 1, { castShadow: false });

      // East inner wall (skip z = -2 doorway back to Main Corridor)
      if (z !== -2) {
        this._queueInstance('wallAstra', -10, 0, z, Math.PI);
        this._queueInstance('topCables', -10, 0, z, Math.PI, 1, { castShadow: false });
      } else {
        this._queueInstance('topAstra', -10, 0, z, Math.PI, 1, { castShadow: false });
      }
    }

    // Broken stone pillars & ancient monolith storytelling props
    this._queueInstance('columnHollow', -13.5, 0, -6.5, 0, 1, { withCollider: true });
    this._queueInstance('columnHollow', -13.5, 0, 2.5, 0, 1, { withCollider: true });
    this._queueInstance('columnRound', -18.2, 0, 3.2, 0, 1, { withCollider: true });
    this._queueInstance('propAccessPoint', -21.5, 0, -2.0, 0, 1, { withCollider: true });
    this._queueInstance('propCrate3', -19.2, 0.5, 4.4, 0.4, 1, { withCollider: true });
    this._queueInstance('propBarrel', -20.5, 0, -7.2, 0.3, 1, { withCollider: true });

    // Fallen slab ruin near south-west catacomb corner
    const fallen = this._loader.instantiate(this._templates.columnRound);
    fallen.position.set(-17.8, 0.52, -7.0);
    fallen.rotation.set(Math.PI / 2, -0.5, 0.08);
    fallen.scale.set(0.85, 0.8, 0.85);
    this._root.add(fallen);
    this._colliders.push(
      new THREE.Box3(new THREE.Vector3(-20.0, 0, -8.3), new THREE.Vector3(-15.5, 1.1, -5.7))
    );
  }

  _buildExplorationChamber() {
    // 4x5 tile hall (x: 10, 14, 18, 22; z: -10, -6, -2, +2, +6 -> covers x=[8..24], z=[-12..8])
    const xs = [10, 14, 18, 22];
    const zs = [-10, -6, -2, 2, 6];

    for (const x of xs) {
      for (const z of zs) {
        const key = (x + z) % 8 === 0 ? 'platform3Plates' : 'platformDark';
        this._queueInstance(key, x, 0, z, 0, 1, { castShadow: false });
      }
    }

    // Perimeter walls (leaving x=10, z=-2 open from West bridge)
    for (const x of xs) {
      this._queueInstance(x === 18 ? 'wallAstraBroken' : 'wallAstra', x, 0, -10, -Math.PI / 2);
      this._queueInstance('topWindow', x, 0, -10, -Math.PI / 2, 1, { castShadow: false });

      this._queueInstance(x === 14 ? 'wallBandBroken' : 'wallAstraDivided', x, 0, 6, Math.PI / 2);
      this._queueInstance('topCables', x, 0, 6, Math.PI / 2, 1, { castShadow: false });
    }

    for (const z of zs) {
      // East outer wall
      const eastWall = z === -2 ? 'wallWindow' : z === 2 ? 'wallAstraBroken' : 'wallAstra';
      this._queueInstance(eastWall, 22, 0, z, Math.PI);
      this._queueInstance(
        z === -6 ? 'topCablesHanging' : 'topWindow',
        22,
        0,
        z,
        Math.PI,
        1,
        { castShadow: false }
      );

      // West outer wall (skip z = -2 doorway)
      if (z !== -2) {
        this._queueInstance('wallAstra', 10, 0, z, 0);
        this._queueInstance('topAstra', 10, 0, z, 0, 1, { castShadow: false });
      } else {
        this._queueInstance('topCables', 10, 0, z, 0, 1, { castShadow: false });
      }
    }

    // Interior Columns + Fallen Ruined Column on floor
    this._queueInstance('columnHollow', 13.5, 0, -6.5, 0, 1, { withCollider: true });
    this._queueInstance('columnHollow', 13.5, 0, 2.5, 0, 1, { withCollider: true });
    this._queueInstance('columnRound', 18.0, 0, 3.0, 0, 1, { withCollider: true });
    // Fallen broken cylinder column resting diagonally near south-east ruin
    const fallenCol = this._loader.instantiate(this._templates.columnRound);
    fallenCol.position.set(17.5, 0.52, -7.2);
    fallenCol.rotation.set(Math.PI / 2, 0.45, 0.04);
    fallenCol.scale.set(0.85, 0.8, 0.85);
    this._root.add(fallenCol);
    this._colliders.push(new THREE.Box3(
      new THREE.Vector3(15.2, 0, -8.5),
      new THREE.Vector3(19.8, 1.1, -6.0)
    ));

    // Raised East Relic Alcove (x: 19..24, z: -4..0, y = 1.0) + walkable Stairs_2
    this._queueInstance('platformMetal2', 21.0, 1.0, -2.0, 0, 1, { castShadow: false });
    this._queueInstance('stairs2', 17.0, 0, -2.0, Math.PI / 2, 1, { castShadow: false });
    this._queueInstance('propRail4', 23.0, 1.0, -4.02, Math.PI / 2, 1.0);
    this._queueInstance('propRail4', 23.0, 1.0, 0.02, Math.PI / 2, 1.0);

    // Animated Relic Chest on top of raised alcove
    const chest = this._loader.instantiate(this._templates.propChest);
    chest.position.set(21.6, 1.0, -2.0);
    chest.rotation.y = -Math.PI / 2;
    this._root.add(chest);
    this._colliders.push(new THREE.Box3(
      new THREE.Vector3(20.9, 1.0, -2.85),
      new THREE.Vector3(22.3, 1.85, -1.15)
    ));
    const chestAnims = this._templates.propChest.userData.animations;
    if (chestAnims?.length) {
      const mixer = new THREE.AnimationMixer(chest);
      const idleClip = THREE.AnimationClip.findByName(chestAnims, 'Chest_Idle_Closed') || chestAnims[0];
      mixer.clipAction(idleClip).play();
      this._mixers.push(mixer);
    }

    // Dark-fantasy relic altar crystal instead of sci-fi terminal console
    const altarShard = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x7e22ce,
        emissiveIntensity: 1.6,
        roughness: 0.2,
        metalness: 0.35,
      })
    );
    altarShard.position.set(19.5, 1.55, -3.3);
    this._root.add(altarShard);
    this._crystalMats.push(altarShard.material);
    this._extraDisposables.push(altarShard.geometry, altarShard.material);

    this._queueInstance('propCrate3', 11.4, 0.5, 4.8, 0.25, 1, { withCollider: true });
    this._queueInstance('propCrate4', 12.6, 0.56, 4.9, -0.4, 1, { withCollider: true });
    this._queueInstance('propBarrel', 21.6, 0, 4.6, 0, 1, { withCollider: true });
    this._queueInstance('propBarrel', 22.3, 0, 4.1, 0.8, 1, { withCollider: true });
  }

  _buildCombatChamber() {
    // 6x7 floor grid (x: -10,-6,-2,2,6,10; z: -16,-20,-24,-28,-32,-36,-40)
    const xs = [-10, -6, -2, 2, 6, 10];
    const zs = [-16, -20, -24, -28, -32, -36, -40];

    for (const x of xs) {
      for (const z of zs) {
        const isCornerGlass = Math.abs(x) === 6 && (z === -20 || z === -36);
        const key = isCornerGlass
          ? 'platformWindowWide'
          : Math.abs(x) <= 6 && z <= -20 && z >= -36
            ? 'platformMetal2'
            : 'platformDark';
        this._queueInstance(key, x, 0, z, 0, 1, { castShadow: false });
      }
    }

    // Central raised ritual combat plinth
    this._queueInstance('platformRound', 0, 0, -28.0, 0, 1.35, { castShadow: false });

    // Elevated Flanking Galleries (y = 2.0 m) + Stairs + Safety Railings
    for (const side of [-1, 1]) {
      const gx = side * 10;
      for (const gz of [-24, -28, -32]) {
        this._queueInstance('platformDark', gx, 2.0, gz, 0, 1, { castShadow: false });
        // Inner edge safety rails overlooking central battle ring
        this._queueInstance('propRail4', side * 8.05, 2.0, gz + 2.0, 0);
      }
      // Approach stairs climbing South (-18) -> North (-22)
      this._queueInstance('stairs4Wide', gx, 0, -18.0, Math.PI, 1, { castShadow: false });
      // Balustrade at north gallery drop-off
      this._queueInstance('propRail4', side === -1 ? -8.0 : 12.0, 2.0, -34.0, Math.PI / 2);
    }

    // Perimeter Walls (West & East x = ±10, South z = -16, North z = -40)
    for (const z of zs) {
      const wKey = z === -28 ? 'wallAstraBroken' : z === -20 || z === -36 ? 'wallWindow' : 'wallAstra';
      this._queueInstance(wKey, -10, 0, z, 0);
      this._queueInstance('topAstra', -10, 0, z, 0, 1, { castShadow: false });
      this._queueInstance(wKey, 10, 0, z, Math.PI);
      this._queueInstance('topAstra', 10, 0, z, Math.PI, 1, { castShadow: false });
    }

    for (const x of xs) {
      if (x !== -2 && x !== 2) {
        this._queueInstance('wallAstraDivided', x, 0, -16, Math.PI / 2);
        this._queueInstance('topCables', x, 0, -16, Math.PI / 2, 1, { castShadow: false });
        this._queueInstance('wallAstra', x, 0, -40, -Math.PI / 2);
        this._queueInstance('topCables', x, 0, -40, -Math.PI / 2, 1, { castShadow: false });
      }
    }
    this._queueInstance('topCables', -2, 0, -16, Math.PI / 2, 1, { castShadow: false });
    this._queueInstance('topCables', 2, 0, -16, Math.PI / 2, 1, { castShadow: false });
    this._queueInstance('topCables', -2, 0, -40, -Math.PI / 2, 1, { castShadow: false });
    this._queueInstance('topCables', 2, 0, -40, -Math.PI / 2, 1, { castShadow: false });

    // Monumental 10 m ancient colonnade pillars & tactical cover
    for (const [cx, cz] of [
      [-6.8, -22.5], [6.8, -22.5],
      [-6.8, -33.5], [6.8, -33.5],
      [-3.4, -15.2], [3.4, -15.2],
      [-3.4, -40.8], [3.4, -40.8],
    ]) {
      this._queueInstance('columnLarge', cx, 0, cz, cz < -28 ? Math.PI : 0, 1, { withCollider: true });
    }
    this._queueInstance('columnRound', -4.2, 0, -28.0, 0, 1, { withCollider: true });
    this._queueInstance('columnRound', 4.2, 0, -28.0, 0, 1, { withCollider: true });

    // Distinct glowing Sanctum arena rings around the central ritual dais
    const sanctumOuterGeo = new THREE.RingGeometry(4.15, 4.5, 48);
    const sanctumInnerGeo = new THREE.RingGeometry(2.85, 3.08, 40);
    const sanctumRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sanctumInnerMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sanctumOuter = new THREE.Mesh(sanctumOuterGeo, sanctumRingMat);
    sanctumOuter.rotation.x = -Math.PI / 2;
    sanctumOuter.position.set(0, 0.04, -28.0);
    const sanctumInner = new THREE.Mesh(sanctumInnerGeo, sanctumInnerMat);
    sanctumInner.rotation.x = -Math.PI / 2;
    sanctumInner.position.set(0, 0.22, -28.0);
    this._root.add(sanctumOuter, sanctumInner);
    this._crystalMats.push(sanctumRingMat, sanctumInnerMat);
    this._extraDisposables.push(sanctumOuterGeo, sanctumInnerGeo, sanctumRingMat, sanctumInnerMat);

    // Lower Ruined Corridor archway leading North (z = -40..-42)
    this._queueInstance('doorFrameSquareTall', 0, 0, -40.2, 0);
  }

  _buildLowerCorridorAndRuinedWings() {
    // Lower Ruined Corridor (x: -2, +2; z: -44, -48, -52, -56, -60, -64, -68)
    const zs = [-44, -48, -52, -56, -60, -64, -68];
    for (const z of zs) {
      const isGlass = z === -48 || z === -52 || z === -64;
      this._queueInstance(isGlass ? 'platformWindowWide' : 'platformDark', -2, 0, z, 0, 1, {
        castShadow: false,
      });
      this._queueInstance(isGlass ? 'platformWindowWide' : 'platformSquares', 2, 0, z, 0, 1, {
        castShadow: false,
      });

      // Leave z = -56 open on both West and East sides for the Second Crossroads intersection
      if (z !== -56) {
        this._queueInstance(z === -52 ? 'wallAstraBroken' : 'wallWindow', -2, 0, z, 0);
        this._queueInstance('topCables', -2, 0, z, 0, 1, { castShadow: false });
        this._queueInstance(z === -48 || z === -64 ? 'wallAstraBroken' : 'wallAstra', 2, 0, z, Math.PI);
        this._queueInstance('topCables', 2, 0, z, Math.PI, 1, { castShadow: false });
        this._queueInstance('columnAstra', -3.6, 0, z, 0);
        this._queueInstance('columnAstra', 3.6, 0, z, Math.PI);
      } else {
        this._queueInstance('topAstra', -2, 0, z, 0, 1, { castShadow: false });
        this._queueInstance('topAstra', 2, 0, z, Math.PI, 1, { castShadow: false });
      }
      if (z === -44 || z === -60) {
        this._queueInstance('columnSupport', -2, 4.95, z, 0, 1, { castShadow: false });
        this._queueInstance('columnSupport', 2, 4.95, z, 0, 1, { castShadow: false });
      }
    }

    // Second Crossroads branch doorways (z = -56) & chasm bridges into West Crypt / East Crystal Vault
    this._queueInstance('doorFrameA', -4.0, 0, -56.0, Math.PI / 2);
    this._queueInstance('platformMetal2', -6.0, 0, -56.0, 0, 1, { castShadow: false });
    this._queueInstance('propRail4', -8.0, 0, -54.05, Math.PI / 2);
    this._queueInstance('propRail4', -8.0, 0, -57.95, Math.PI / 2);

    this._queueInstance('doorFrameA', 4.0, 0, -56.0, Math.PI / 2);
    this._queueInstance('platformMetal2', 6.0, 0, -56.0, 0, 1, { castShadow: false });
    this._queueInstance('propRail4', 8.0, 0, -54.05, Math.PI / 2);
    this._queueInstance('propRail4', 8.0, 0, -57.95, Math.PI / 2);

    this._queueInstance('propLightFloor', 0, 0.02, -46.0, 0);
    this._queueInstance('propLightFloor', 0, 0.02, -62.0, 0);
    this._queueInstance('doorFrameSquareTall', 0, 0, -69.8, 0);

    // West Ruined Crypt Chamber (x: -10..-22, z: -64..-48)
    const westXs = [-10, -14, -18, -22];
    const wingZs = [-64, -60, -56, -52, -48];
    for (const x of westXs) {
      for (const z of wingZs) {
        this._queueInstance((x + z) % 8 === 0 ? 'platform3Plates' : 'platformDark', x, 0, z, 0, 1, {
          castShadow: false,
        });
      }
      this._queueInstance(x === -18 ? 'wallBandBroken' : 'wallAstra', x, 0, -64, -Math.PI / 2);
      this._queueInstance('topWindow', x, 0, -64, -Math.PI / 2, 1, { castShadow: false });
      this._queueInstance(x === -14 ? 'wallAstraBroken' : 'wallAstraDivided', x, 0, -48, Math.PI / 2);
      this._queueInstance('topCables', x, 0, -48, Math.PI / 2, 1, { castShadow: false });
    }
    for (const z of wingZs) {
      this._queueInstance(z === -52 ? 'wallAstraBroken' : 'wallAstra', -22, 0, z, 0);
      this._queueInstance('topAstra', -22, 0, z, 0, 1, { castShadow: false });
      if (z !== -56) {
        this._queueInstance('wallAstra', -10, 0, z, Math.PI);
        this._queueInstance('topCables', -10, 0, z, Math.PI, 1, { castShadow: false });
      } else {
        this._queueInstance('topAstra', -10, 0, z, Math.PI, 1, { castShadow: false });
      }
    }
    this._queueInstance('columnHollow', -13.5, 0, -60.5, 0, 1, { withCollider: true });
    this._queueInstance('columnHollow', -13.5, 0, -51.5, 0, 1, { withCollider: true });
    this._queueInstance('columnRound', -18.5, 0, -51.5, 0, 1, { withCollider: true });
    this._queueInstance('propCrate3', -20.5, 0.5, -50.2, 0.4, 1, { withCollider: true });
    this._queueInstance('propBarrel', -20.8, 0, -62.2, 0.25, 1, { withCollider: true });

    const cryptFallen = this._loader.instantiate(this._templates.columnRound);
    cryptFallen.position.set(-18.2, 0.52, -60.8);
    cryptFallen.rotation.set(Math.PI / 2, -0.45, 0.06);
    cryptFallen.scale.set(0.85, 0.8, 0.85);
    this._root.add(cryptFallen);
    this._colliders.push(
      new THREE.Box3(new THREE.Vector3(-20.4, 0, -62.1), new THREE.Vector3(-16.0, 1.1, -59.5))
    );

    // East Shattered Crystal Vault (x: +10..+22, z: -64..-48)
    const eastXs = [10, 14, 18, 22];
    for (const x of eastXs) {
      for (const z of wingZs) {
        this._queueInstance((x + z) % 8 === 0 ? 'platformMetal2' : 'platformDark', x, 0, z, 0, 1, {
          castShadow: false,
        });
      }
      this._queueInstance(x === 14 ? 'wallAstraBroken' : 'wallAstra', x, 0, -64, -Math.PI / 2);
      this._queueInstance('topWindow', x, 0, -64, -Math.PI / 2, 1, { castShadow: false });
      this._queueInstance(x === 18 ? 'wallBandBroken' : 'wallAstraDivided', x, 0, -48, Math.PI / 2);
      this._queueInstance('topCables', x, 0, -48, Math.PI / 2, 1, { castShadow: false });
    }
    for (const z of wingZs) {
      this._queueInstance(z === -56 ? 'wallWindow' : 'wallAstraBroken', 22, 0, z, Math.PI);
      this._queueInstance(
        z === -60 ? 'topCablesHanging' : 'topWindow',
        22,
        0,
        z,
        Math.PI,
        1,
        { castShadow: false }
      );
      if (z !== -56) {
        this._queueInstance('wallAstra', 10, 0, z, 0);
        this._queueInstance('topAstra', 10, 0, z, 0, 1, { castShadow: false });
      } else {
        this._queueInstance('topCables', 10, 0, z, 0, 1, { castShadow: false });
      }
    }
    this._queueInstance('columnHollow', 13.5, 0, -60.5, 0, 1, { withCollider: true });
    this._queueInstance('columnHollow', 13.5, 0, -51.5, 0, 1, { withCollider: true });
    this._queueInstance('columnRound', 18.5, 0, -51.5, 0, 1, { withCollider: true });
    this._queueInstance('propAccessPoint', 21.4, 0, -56.0, 0, 1, { withCollider: true });
    this._queueInstance('propCrate4', 20.6, 0.56, -50.2, -0.35, 1, { withCollider: true });
  }

  _buildShatteredUnderhalls() {
    // 6x8 Shattered Underhalls (x: -10..10; z: -72..-100 -> [-12..12] x [-102..-70])
    const xs = [-10, -6, -2, 2, 6, 10];
    const zs = [-72, -76, -80, -84, -88, -92, -96, -100];

    for (const x of xs) {
      for (const z of zs) {
        const isGlass = Math.abs(x) === 6 && (z === -76 || z === -86 || z === -96);
        const key = isGlass
          ? 'platformWindowWide'
          : Math.abs(x) <= 6 && z <= -76 && z >= -96
            ? 'platformMetal2'
            : 'platformDark';
        this._queueInstance(key, x, 0, z, 0, 1, { castShadow: false });
      }
    }

    // Central Underhall ritual dais (z = -86) + glowing violet/blue ground ring
    this._queueInstance('platformRound', 0, 0, -86.0, 0, 1.35, { castShadow: false });

    const underOuterGeo = new THREE.RingGeometry(4.15, 4.5, 48);
    const underRingMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const underOuter = new THREE.Mesh(underOuterGeo, underRingMat);
    underOuter.rotation.x = -Math.PI / 2;
    underOuter.position.set(0, 0.04, -86.0);
    this._root.add(underOuter);
    this._crystalMats.push(underRingMat);
    this._extraDisposables.push(underOuterGeo, underRingMat);

    // Perimeter Walls
    for (const z of zs) {
      const wKey = z === -84 || z === -88 ? 'wallAstraBroken' : z === -76 || z === -96 ? 'wallWindow' : 'wallAstra';
      this._queueInstance(wKey, -10, 0, z, 0);
      this._queueInstance('topAstra', -10, 0, z, 0, 1, { castShadow: false });
      this._queueInstance(wKey, 10, 0, z, Math.PI);
      this._queueInstance('topAstra', 10, 0, z, Math.PI, 1, { castShadow: false });
    }
    for (const x of xs) {
      if (x !== -2 && x !== 2) {
        this._queueInstance('wallAstraDivided', x, 0, -72, Math.PI / 2);
        this._queueInstance('topCables', x, 0, -72, Math.PI / 2, 1, { castShadow: false });
        this._queueInstance('wallAstra', x, 0, -100, -Math.PI / 2);
        this._queueInstance('topCables', x, 0, -100, -Math.PI / 2, 1, { castShadow: false });
      } else {
        this._queueInstance('topCables', x, 0, -72, Math.PI / 2, 1, { castShadow: false });
        this._queueInstance('topCables', x, 0, -100, -Math.PI / 2, 1, { castShadow: false });
      }
    }

    // Colonnade & ruined tactical cover
    for (const [cx, cz] of [
      [-7.2, -78.0], [7.2, -78.0],
      [-7.2, -94.0], [7.2, -94.0],
      [-3.5, -72.8], [3.5, -72.8],
      [-3.5, -99.2], [3.5, -99.2],
    ]) {
      this._queueInstance('columnLarge', cx, 0, cz, cz < -86 ? Math.PI : 0, 1, { withCollider: true });
    }
    this._queueInstance('columnRound', -4.5, 0, -86.0, 0, 1, { withCollider: true });
    this._queueInstance('columnRound', 4.5, 0, -86.0, 0, 1, { withCollider: true });

    const underFallen = this._loader.instantiate(this._templates.columnRound);
    underFallen.position.set(8.6, 0.52, -88.5);
    underFallen.rotation.set(Math.PI / 2, 0.65, 0.05);
    underFallen.scale.set(0.85, 0.8, 0.85);
    this._root.add(underFallen);
    this._colliders.push(
      new THREE.Box3(new THREE.Vector3(6.6, 0, -90.0), new THREE.Vector3(10.6, 1.1, -87.0))
    );

    // North Processional archway
    this._queueInstance('doorFrameSquareTall', 0, 0, -101.2, 0);
  }

  _buildBossCorridorAndArena() {
    // 1. Grand Eclipse Processional connecting Shattered Underhalls (-100) -> Final Boss Arena (-122)
    for (const z of [-104, -108, -112, -116, -120]) {
      const isGlass = z === -108 || z === -112 || z === -116;
      this._queueInstance(isGlass ? 'platformWindowWide' : 'platformDark', -2, 0, z, 0, 1, {
        castShadow: false,
      });
      this._queueInstance(isGlass ? 'platformWindowWide' : 'platformSquares', 2, 0, z, 0, 1, {
        castShadow: false,
      });

      this._queueInstance(z === -112 ? 'wallAstraBroken' : 'wallWindow', -2, 0, z, 0);
      this._queueInstance('topCables', -2, 0, z, 0, 1, { castShadow: false });
      this._queueInstance(z === -108 ? 'wallAstraBroken' : 'wallWindow', 2, 0, z, Math.PI);
      this._queueInstance('topCables', 2, 0, z, Math.PI, 1, { castShadow: false });

      this._queueInstance('columnAstra', -3.6, 0, z, 0);
      this._queueInstance('columnAstra', 3.6, 0, z, Math.PI);
    }
    this._queueInstance('propLightFloor', 0, 0.02, -106.0, 0);
    this._queueInstance('propLightFloor', 0, 0.02, -114.0, 0);
    this._queueInstance('doorFrameSquareTall', 0, 0, -121.2, 0);

    // 2. Final Boss Arena (SANCTUM OF THE ECLIPSE): 8x8 floor (x = -14..14, z = -124..-152)
    const arenaXs = [-14, -10, -6, -2, 2, 6, 10, 14];
    const arenaZs = [-124, -128, -132, -136, -140, -144, -148, -152];

    for (const x of arenaXs) {
      for (const z of arenaZs) {
        const isCornerGlass = Math.abs(x) === 10 && (z === -128 || z === -148);
        const key = isCornerGlass
          ? 'platformWindowWide'
          : Math.abs(x) <= 6 && z <= -128 && z >= -148
            ? 'platformMetal2'
            : 'platformDark';
        this._queueInstance(key, x, 0, z, 0, 1, { castShadow: false });
      }
    }

    // Central Boss Ritual Dais at (0, 0, -138) + dual glowing crimson/violet arena sigil rings
    this._queueInstance('platformRound', 0, 0, -138.0, 0, 1.65, { castShadow: false });

    const bossOuterGeo = new THREE.RingGeometry(5.35, 5.75, 52);
    const bossInnerGeo = new THREE.RingGeometry(3.55, 3.82, 44);
    const bossOuterMat = new THREE.MeshBasicMaterial({
      color: 0x9333ea,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const bossInnerMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const bossOuter = new THREE.Mesh(bossOuterGeo, bossOuterMat);
    bossOuter.rotation.x = -Math.PI / 2;
    bossOuter.position.set(0, 0.04, -138.0);
    const bossInner = new THREE.Mesh(bossInnerGeo, bossInnerMat);
    bossInner.rotation.x = -Math.PI / 2;
    bossInner.position.set(0, 0.25, -138.0);
    this._root.add(bossOuter, bossInner);
    this._crystalMats.push(bossOuterMat, bossInnerMat);
    this._extraDisposables.push(bossOuterGeo, bossInnerGeo, bossOuterMat, bossInnerMat);

    // Arena perimeter walls (leave South doorway x = -2, 2 AND North portal terrace archway x = -2, 2 open)
    for (const z of arenaZs) {
      const wKey = z === -136 || z === -140 ? 'wallAstraBroken' : z === -128 || z === -148 ? 'wallWindow' : 'wallAstra';
      this._queueInstance(wKey, -14, 0, z, 0);
      this._queueInstance('topAstra', -14, 0, z, 0, 1, { castShadow: false });
      this._queueInstance(wKey, 14, 0, z, Math.PI);
      this._queueInstance('topAstra', 14, 0, z, Math.PI, 1, { castShadow: false });
    }
    for (const x of arenaXs) {
      if (x !== -2 && x !== 2) {
        this._queueInstance('wallAstraDivided', x, 0, -124, Math.PI / 2);
        this._queueInstance('topCables', x, 0, -124, Math.PI / 2, 1, { castShadow: false });
        const northKey = Math.abs(x) === 10 ? 'wallWindow' : 'wallAstra';
        this._queueInstance(northKey, x, 0, -152, -Math.PI / 2);
        this._queueInstance('topCablesHanging', x, 0, -152, -Math.PI / 2, 1, { castShadow: false });
      } else {
        this._queueInstance('topAstra', x, 0, -124, Math.PI / 2, 1, { castShadow: false });
        this._queueInstance('topAstra', x, 0, -152, -Math.PI / 2, 1, { castShadow: false });
      }
    }

    // Perimeter 10 m colonnade pillars + broken ruins tucked outside central combat area (|x| >= 11.4m)
    for (const [cx, cz] of [
      [-11.6, -127.0], [11.6, -127.0],
      [-11.6, -138.0], [11.6, -138.0],
      [-11.6, -149.0], [11.6, -149.0],
      [-4.6, -153.2], [4.6, -153.2],
    ]) {
      this._queueInstance('columnLarge', cx, 0, cz, cz < -138 ? Math.PI : 0, 1, { withCollider: true });
    }
    this._queueInstance('columnHollow', -13.0, 0, -132.5, 0, 1, { withCollider: true });
    this._queueInstance('columnHollow', 13.0, 0, -132.5, 0, 1, { withCollider: true });
    this._queueInstance('propAccessPoint', -13.8, 0, -143.5, 0, 1, { withCollider: true });
    this._queueInstance('propCrate3', 13.5, 0.5, -144.0, 0.4, 1, { withCollider: true });
    this._queueInstance('propBarrel', 13.6, 0, -142.6, 0.2, 1, { withCollider: true });

    // Fallen broken column rubble along outer arena corner
    const arenaFallen = this._loader.instantiate(this._templates.columnRound);
    arenaFallen.position.set(-12.2, 0.52, -150.2);
    arenaFallen.rotation.set(Math.PI / 2, 0.55, 0.05);
    arenaFallen.scale.set(0.85, 0.85, 0.85);
    this._root.add(arenaFallen);
    this._colliders.push(
      new THREE.Box3(new THREE.Vector3(-14.5, 0, -151.6), new THREE.Vector3(-10.0, 1.1, -148.8))
    );

    // 3. Far-End Northern Portal Stairway & Ceremonial Terrace (z: -154..-166, y = 2.0)
    // Remains sealed behind a dark veil until the Final Boss is defeated; then reveals the 3D Portal Gate
    this._queueInstance('stairs4Wide', -2, 0, -154.0, Math.PI, 1, { castShadow: false });
    this._queueInstance('stairs4Wide', 2, 0, -154.0, Math.PI, 1, { castShadow: false });
    this._queueInstance('propRail4', -4.02, 0.9, -156.0, 0);
    this._queueInstance('propRail4', 4.02, 0.9, -156.0, 0);

    for (const tx of [-6, -2, 2, 6]) {
      for (const tz of [-160, -164]) {
        const key = Math.abs(tx) === 2 ? 'platformMetal2' : 'platformDark';
        this._queueInstance(key, tx, 2.0, tz, 0, 1, { castShadow: false });
      }
      this._queueInstance('wallAstra', tx, 2.0, -164, -Math.PI / 2);
      this._queueInstance('topAstra', tx, 2.0, -164, -Math.PI / 2, 1, { castShadow: false });
    }
    for (const tz of [-160, -164]) {
      this._queueInstance('wallAstra', -6, 2.0, tz, 0);
      this._queueInstance('topAstra', -6, 2.0, tz, 0, 1, { castShadow: false });
      this._queueInstance('wallAstra', 6, 2.0, tz, Math.PI);
      this._queueInstance('topAstra', 6, 2.0, tz, Math.PI, 1, { castShadow: false });
    }
    this._queueInstance('columnLarge', -5.8, 2.0, -162.5, Math.PI, 1, { withCollider: true });
    this._queueInstance('columnLarge', 5.8, 2.0, -162.5, Math.PI, 1, { withCollider: true });

    // Shimmering Abyssal Seal Veil blocking the northern stairs while the Final Boss lives
    const sealGeo = new THREE.PlaneGeometry(8.2, 6.0);
    const sealMat = new THREE.MeshBasicMaterial({
      color: 0x581c87,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sealVeil = new THREE.Mesh(sealGeo, sealMat);
    sealVeil.position.set(0, 3.0, -153.6);
    this._root.add(sealVeil);
    this._portalSealVeil = sealVeil;
    this._extraDisposables.push(sealGeo, sealMat);
  }

  _buildDungeonTorchesAndRocks() {
    // 1. Batched dark-fantasy cave rock clusters along ruined walls & pillars
    const rockGeo = new THREE.DodecahedronGeometry(0.55, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x1e1f33,
      roughness: 0.94,
      metalness: 0.08,
      flatShading: true,
    });
    const rockPlacements = [
      [-8.4, 0.28, 17.8, 1.1, 0.7, 1.0],
      [8.4, 0.24, 18.2, 0.95, 0.65, 1.15],
      [-3.15, 0.22, 6.2, 0.85, 0.6, 0.9],
      [3.15, 0.26, -6.5, 0.9, 0.65, 0.85],
      [-3.2, 0.24, -10.8, 1.0, 0.7, 0.95],
      [-21.2, 0.28, -9.8, 1.2, 0.8, 1.1],
      [-12.0, 0.24, 5.8, 1.0, 0.65, 0.95],
      [11.0, 0.28, -9.8, 1.25, 0.8, 1.1],
      [21.8, 0.28, -9.6, 1.15, 0.75, 1.2],
      [-10.4, 0.32, -16.8, 1.35, 0.85, 1.1],
      [10.4, 0.32, -16.8, 1.25, 0.85, 1.2],
      [-10.2, 0.3, -38.8, 1.4, 0.9, 1.3],
      [10.2, 0.3, -38.8, 1.3, 0.85, 1.2],
      [-3.1, 0.24, -46.5, 0.95, 0.65, 0.9],
      [3.1, 0.24, -61.5, 0.95, 0.65, 0.9],
      [-20.8, 0.28, -49.5, 1.25, 0.8, 1.1],
      [20.8, 0.28, -62.5, 1.25, 0.8, 1.1],
      [-10.4, 0.32, -73.0, 1.35, 0.85, 1.1],
      [10.4, 0.32, -73.0, 1.25, 0.85, 1.2],
      [-10.2, 0.3, -97.8, 1.4, 0.9, 1.3],
      [10.2, 0.3, -97.8, 1.3, 0.85, 1.2],
      [-3.1, 0.24, -108.5, 0.95, 0.65, 0.9],
      [3.1, 0.24, -116.5, 0.95, 0.65, 0.9],
      [-13.8, 0.34, -127.5, 1.35, 0.85, 1.2],
      [13.8, 0.34, -127.5, 1.25, 0.85, 1.2],
      [-13.8, 0.34, -149.5, 1.45, 0.95, 1.3],
      [13.8, 0.34, -149.5, 1.4, 0.9, 1.25],
    ];
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockPlacements.length);
    rockInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < rockPlacements.length; i++) {
      const [rx, ry, rz, sx, sy, sz] = rockPlacements[i];
      dummy.position.set(rx, ry, rz);
      dummy.rotation.set(i * 0.4, i * 1.1, i * 0.25);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    this._root.add(rockInst);
    this._extraDisposables.push(rockGeo, rockMat);
    this._instancedMeshes.push(rockInst);

    // 2. Dark wrought-iron Dungeon Torch Braziers + flickering arcane amber flames
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.14, 1.55, 7);
    const bowlGeo = new THREE.CylinderGeometry(0.28, 0.14, 0.24, 8);
    const flameGeo = new THREE.ConeGeometry(0.18, 0.52, 6);
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x1a1c28,
      roughness: 0.72,
      metalness: 0.68,
    });
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const torchSpecs = [
      { pos: [-3.8, 0, 12.2], light: true },
      { pos: [3.8, 0, 12.2], light: false },
      { pos: [-2.85, 0, 1.0], light: false },
      { pos: [2.85, 0, -9.5], light: true },
      { pos: [-16.0, 0, 4.5], light: true },
      { pos: [-16.0, 0, -9.0], light: false },
      { pos: [-6.6, 0, -21.0], light: false },
      { pos: [6.6, 0, -21.0], light: true },
      { pos: [-6.6, 0, -34.8], light: false },
      { pos: [6.6, 0, -34.8], light: false },
      { pos: [-2.85, 0, -47.0], light: true },
      { pos: [2.85, 0, -61.0], light: false },
      { pos: [-16.0, 0, -50.5], light: false },
      { pos: [16.0, 0, -61.5], light: true },
      { pos: [-6.6, 0, -76.0], light: false },
      { pos: [6.6, 0, -76.0], light: true },
      { pos: [-6.6, 0, -96.0], light: false },
      { pos: [6.6, 0, -96.0], light: false },
      { pos: [-2.85, 0, -108.0], light: true },
      { pos: [2.85, 0, -116.0], light: false },
      { pos: [-10.2, 0, -128.5], light: false },
      { pos: [10.2, 0, -128.5], light: true },
      { pos: [-10.2, 0, -147.5], light: true },
      { pos: [10.2, 0, -147.5], light: false },
      { pos: [-4.8, 2.0, -160.2], light: false },
      { pos: [4.8, 2.0, -160.2], light: false },
    ];

    for (const spec of torchSpecs) {
      const g = new THREE.Group();
      g.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);

      const pole = new THREE.Mesh(poleGeo, ironMat);
      pole.position.y = 0.78;
      const bowl = new THREE.Mesh(bowlGeo, ironMat);
      bowl.position.y = 1.62;
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.y = 1.92;
      g.add(pole, bowl, flame);
      this._torchFlames.push(flame);

      if (spec.light) {
        const pt = new THREE.PointLight(0xf97316, 14, 15, 1.5);
        pt.position.set(0, 2.2, 0);
        g.add(pt);
      }

      this._root.add(g);
    }

    this._extraDisposables.push(poleGeo, bowlGeo, flameGeo, ironMat, flameMat);
  }

  _buildCrystalClusters() {
    const shardGeo = new THREE.ConeGeometry(0.32, 1.65, 5);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xd8b4fe,
      emissive: new THREE.Color(DUNGEON_PALETTE.crystalCore),
      emissiveIntensity: 1.55,
      roughness: 0.18,
      metalness: 0.22,
      flatShading: true,
    });
    this._crystalMats.push(crystalMat);
    this._extraDisposables.push(shardGeo, crystalMat);

    const clusters = [
      { pos: [-7.2, 0, 20.5], scale: 1.15, collide: true },
      { pos: [7.2, 0, 20.5], scale: 1.15, collide: true },
      { pos: [-3.4, -4.1, -2.0], scale: 1.45, collide: false },
      { pos: [3.2, -4.1, -6.5], scale: 1.35, collide: false },
      { pos: [-3.3, 0, -4.0], scale: 0.9, collide: true },
      { pos: [-20.5, 0, 5.5], scale: 1.3, collide: true },
      { pos: [-12.5, 0, -9.2], scale: 1.25, collide: true },
      { pos: [21.5, 0, 6.2], scale: 1.35, collide: true },
      { pos: [12.0, 0, -9.2], scale: 1.25, collide: true },
      { pos: [-9.2, 0, -38.8], scale: 1.5, collide: true },
      { pos: [9.2, 0, -38.8], scale: 1.5, collide: true },
      { pos: [-4.6, -4.1, -48.0], scale: 1.6, collide: false },
      { pos: [4.6, -4.1, -60.0], scale: 1.6, collide: false },
      { pos: [-19.5, 0, -56.0], scale: 1.35, collide: true },
      { pos: [18.5, 0, -56.0], scale: 1.65, collide: true },
      { pos: [-9.2, 0, -98.8], scale: 1.5, collide: true },
      { pos: [9.2, 0, -98.8], scale: 1.5, collide: true },
      { pos: [-4.6, -4.1, -112.0], scale: 1.6, collide: false },
      { pos: [4.6, -4.1, -116.0], scale: 1.6, collide: false },
      { pos: [-14.2, 0, -124.8], scale: 1.4, collide: true },
      { pos: [14.2, 0, -124.8], scale: 1.4, collide: true },
      { pos: [-14.2, 0, -151.4], scale: 1.6, collide: true },
      { pos: [14.2, 0, -151.4], scale: 1.6, collide: true },
      { pos: [-5.8, 2.0, -163.8], scale: 1.3, collide: true },
      { pos: [5.8, 2.0, -163.8], scale: 1.3, collide: true },
      { pos: [0, 0.5, -172.0], scale: 3.6, collide: false },
    ];

    for (const c of clusters) {
      const group = new THREE.Group();
      group.position.set(...c.pos);
      for (let i = 0; i < 4; i++) {
        const shard = new THREE.Mesh(shardGeo, crystalMat);
        const angle = (i / 4) * Math.PI * 2;
        const hScale = (i === 0 ? 1.35 : 0.72 + i * 0.14) * c.scale;
        shard.scale.set(c.scale * 0.8, hScale, c.scale * 0.8);
        shard.position.set(
          Math.cos(angle) * 0.34 * c.scale,
          (hScale * 1.65) * 0.42,
          Math.sin(angle) * 0.34 * c.scale
        );
        shard.rotation.set(
          (i === 0 ? 0.05 : 0.35) * Math.sin(angle),
          angle,
          (i === 0 ? 0.05 : 0.35) * Math.cos(angle)
        );
        group.add(shard);
      }
      this._root.add(group);

      if (c.collide) {
        const r = 0.72 * c.scale;
        this._colliders.push(
          new THREE.Box3(
            new THREE.Vector3(c.pos[0] - r, c.pos[1], c.pos[2] - r),
            new THREE.Vector3(c.pos[0] + r, c.pos[1] + 2.4 * c.scale, c.pos[2] + r)
          )
        );
      }
    }
  }

  _setupLighting() {
    const hemi = new THREE.HemisphereLight(0x5b6fe0, 0x0b0818, 1.05);
    this._root.add(hemi);

    const cavernDir = new THREE.DirectionalLight(0x7c8cff, 1.25);
    cavernDir.position.set(-22, 46, -68);
    cavernDir.target.position.set(0, 0, -68);
    cavernDir.castShadow = true;
    cavernDir.shadow.mapSize.set(1024, 1024);
    cavernDir.shadow.camera.near = 4;
    cavernDir.shadow.camera.far = 200;
    const d = 104;
    cavernDir.shadow.camera.left = -d;
    cavernDir.shadow.camera.right = d;
    cavernDir.shadow.camera.top = d;
    cavernDir.shadow.camera.bottom = -d;
    cavernDir.shadow.bias = -0.0008;
    this._root.add(cavernDir, cavernDir.target);

    // Budgeted non-shadow PointLights for each Dungeon zone
    const zoneLights = [
      { pos: [0, 3.8, 16.0], color: 0x6366f1, intensity: 22, dist: 24 },
      { pos: [0, 3.2, -2.0], color: 0x9333ea, intensity: 24, dist: 24 },
      { pos: [-16.5, 3.8, -2.0], color: 0x7e22ce, intensity: 28, dist: 26 },
      { pos: [16.5, 3.8, -2.0], color: 0xa855f7, intensity: 30, dist: 26 },
      { pos: [0, 5.5, -28.0], color: 0xa855f7, intensity: 40, dist: 34 },
      { pos: [0, 4.4, -56.0], color: 0x7e22ce, intensity: 30, dist: 28 },
      { pos: [16.5, 4.0, -56.0], color: 0xa855f7, intensity: 30, dist: 26 },
      { pos: [0, 5.5, -86.0], color: 0x6366f1, intensity: 42, dist: 36 },
      { pos: [0, 6.4, -138.0], color: 0xa855f7, intensity: 54, dist: 44 },
      { pos: [0, 5.5, -161.5], color: 0x9333ea, intensity: 34, dist: 26 },
    ];
    for (const l of zoneLights) {
      const pt = new THREE.PointLight(l.color, l.intensity, l.dist, 1.35);
      pt.position.set(...l.pos);
      this._root.add(pt);
    }
  }

  _setupParticleField() {
    const count = 280;
    const positions = new Float32Array(count * 3);
    this._particleSpeeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 44;
      positions[i * 3 + 1] = Math.random() * 7.5 + 0.3;
      positions[i * 3 + 2] = 24 - Math.random() * 192;
      this._particleSpeeds[i] = 0.22 + Math.random() * 0.42;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const tex = createAbyssalMoteTexture();
    const mat = new THREE.PointsMaterial({
      size: 0.24,
      map: tex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._particles = new THREE.Points(geo, mat);
    this._root.add(this._particles);
    this._extraDisposables.push(geo, mat, tex);
  }

  // ---------------------------------------------------------------------------
  // InstancedMesh Batching & Collision Utilities
  // ---------------------------------------------------------------------------

  _queueInstance(
    key,
    x,
    y,
    z,
    rotY = 0,
    scale = 1,
    { castShadow = true, receiveShadow = true, withCollider = false } = {}
  ) {
    if (!this._templates[key]) return;
    if (!this._placements.has(key)) {
      this._placements.set(key, []);
    }
    this._placements.get(key).push({
      x,
      y,
      z,
      rotY,
      scale,
      castShadow,
      receiveShadow,
      withCollider,
    });
  }

  _removePlacedAt(key, x, y, z) {
    const list = this._placements.get(key);
    if (!list) return;
    const idx = list.findIndex(
      (p) => Math.abs(p.x - x) < 0.05 && Math.abs(p.y - y) < 0.05 && Math.abs(p.z - z) < 0.05
    );
    if (idx !== -1) list.splice(idx, 1);
  }

  _flushInstancedPlacements() {
    const worldMat = new THREE.Matrix4();
    const childMat = new THREE.Matrix4();
    const combinedMat = new THREE.Matrix4();
    const euler = new THREE.Euler();
    const quat = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();

    for (const [key, list] of this._placements.entries()) {
      if (list.length === 0) continue;
      const template = this._templates[key];
      template.updateMatrixWorld(true);

      const templateBox = new THREE.Box3().setFromObject(template);

      // Register requested colliders per placement
      for (const p of list) {
        if (!p.withCollider) continue;
        pos.set(p.x, p.y, p.z);
        euler.set(0, p.rotY, 0);
        quat.setFromEuler(euler);
        scl.setScalar(p.scale);
        worldMat.compose(pos, quat, scl);
        this._colliders.push(templateBox.clone().applyMatrix4(worldMat));
      }

      // Collect sub-meshes and emit one InstancedMesh per sub-mesh primitive
      template.traverse((node) => {
        if (!node.isMesh) return;
        childMat.copy(node.matrixWorld);
        const inst = new THREE.InstancedMesh(node.geometry, node.material, list.length);
        inst.castShadow = list.some((p) => p.castShadow);
        inst.receiveShadow = list.some((p) => p.receiveShadow);

        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          pos.set(p.x, p.y, p.z);
          euler.set(0, p.rotY, 0);
          quat.setFromEuler(euler);
          scl.setScalar(p.scale);
          worldMat.compose(pos, quat, scl);
          combinedMat.multiplyMatrices(worldMat, childMat);
          inst.setMatrixAt(i, combinedMat);
        }

        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        this._root.add(inst);
        this._instancedMeshes.push(inst);
      });
    }
  }

  _clampToWalkableZones(pos, radius) {
    let bestDistSq = Infinity;
    let bestX = pos.x;
    let bestZ = pos.z;

    for (const z of WALKABLE_ZONES) {
      const cx = THREE.MathUtils.clamp(pos.x, z.minX + radius, z.maxX - radius);
      const cz = THREE.MathUtils.clamp(pos.z, z.minZ + radius, z.maxZ - radius);
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq === 0) return; // Already cleanly inside a walkable zone
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestX = cx;
        bestZ = cz;
      }
    }

    pos.x = bestX;
    pos.z = bestZ;
  }

  _pushOutOfBox(pos, radius, box) {
    const minX = box.min.x - radius;
    const maxX = box.max.x + radius;
    const minZ = box.min.z - radius;
    const maxZ = box.max.z + radius;

    if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
      const dLeft = pos.x - minX;
      const dRight = maxX - pos.x;
      const dBack = pos.z - minZ;
      const dFront = maxZ - pos.z;
      const smallest = Math.min(dLeft, dRight, dBack, dFront);

      if (smallest === dLeft) pos.x = minX;
      else if (smallest === dRight) pos.x = maxX;
      else if (smallest === dBack) pos.z = minZ;
      else pos.z = maxZ;
    }
  }
}
