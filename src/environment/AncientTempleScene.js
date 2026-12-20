import * as THREE from 'three';
import { AssetLoader } from '../engine/AssetLoader.js';
import {
  ESSENTIALS_SCIFI_FILES,
  MEGAKIT_SCIFI_FILES,
  SCIFI_ESSENTIALS_GLTF_BASE,
  SCIFI_ESSENTIALS_TEX_ALIASES,
  SCIFI_ESSENTIALS_TEX_BASE,
  SCIFI_MEGAKIT_GLTF_BASE,
  SCIFI_MEGAKIT_TEX_BASE,
  ULTIMATE_SCIFI_FILES,
  ULTIMATE_SCIFI_OBJ_BASE,
} from '../assets/scifiPackCatalog.js';
import {
  InstancedPlacementBatcher,
  loadUltimateObjCatalog,
  spawnAnimatedMechanicalUnit,
  tuneSciFiTemplateMaterials,
} from './scifiModelUtils.js';
import { MagicGate } from './MagicGate.js';

/**
 * Connected walkable decks inside the Futuristic Ancient Facility (Mission 04).
 * Aligned 1:1 with getGroundHeight(x, z), MISSION_04_WAVES, and Origin Cipher triggers.
 */
const WALKABLE_ZONES = [
  // 1. Massive Entrance Airlock Plaza
  { name: 'entrance', minX: -12.0, maxX: 12.0, minZ: 36.0, maxZ: 60.5 },
  // 2. Elevated Conduit Transit Bridge spanning Reactor Chasm
  { name: 'bridge', minX: -4.4, maxX: 4.4, minZ: 7.0, maxZ: 37.0 },
  // 2B. West & East Bridge Observation Relays
  { name: 'bridgeWest', minX: -16.2, maxX: -4.0, minZ: 19.6, maxZ: 28.4 },
  { name: 'bridgeEast', minX: 4.0, maxX: 16.2, minZ: 19.6, maxZ: 28.4 },
  // 3. Observation Concourse & Atrium Hall
  { name: 'courtyard', minX: -17.0, maxX: 17.0, minZ: -26.0, maxZ: 8.5 },
  // 4. Advanced Control & Laboratory Wing (Main Hall + West/East Labs)
  { name: 'chambers', minX: -18.5, maxX: 18.5, minZ: -57.5, maxZ: -24.5 },
  // 5. Central Origin Cipher Chamber (Elevated sanctum y = 1.5)
  { name: 'centralChamber', minX: -17.0, maxX: 17.0, minZ: -102.0, maxZ: -56.0 },
  // 6. Final Boss Reactor Arena
  { name: 'bossArena', minX: -17.5, maxX: 17.5, minZ: -151.5, maxZ: -100.5 },
  // 7. Northern Exit Gate Terrace (y = 2.0, sealed behind shimmer veil until Boss defeated)
  { name: 'exitTerrace', minX: -10.0, maxX: 10.0, minZ: -167.5, maxZ: -149.8 },
];

const FACILITY_PALETTE = {
  skyTop: 0x050814,
  skyMid: 0x0e1730,
  skyHorizon: 0x1a2648,
  fogColor: 0x0c1326,
  hullDark: 0x202736,
  hullMid: 0x323b4e,
  alloyTrim: 0x4b5670,
  ancientBronze: 0x7c6848,
  cyanCore: 0x38bdf8,
  violetGlyph: 0x8b5cf6,
  floorSlate: '#1f2533',
};

function createFacilityDeckTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = FACILITY_PALETTE.floorSlate;
  ctx.fillRect(0, 0, size, size);

  // Subtle metallic armor plating tiles with etched cyan/slate conduits
  const step = 64;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const shade = 29 + (((x * 13 + y * 29) / 64) % 9);
      ctx.fillStyle = `rgb(${shade}, ${shade + 6}, ${shade + 18})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }

  ctx.strokeStyle = 'rgba(10, 14, 24, 0.72)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }

  // Faint ancient-tech inlaid circuit seams
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(16, 16, size - 32, size - 32);
  ctx.strokeRect(128, 128, size - 256, size - 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCipherConsoleTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#121827';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  ctx.strokeStyle = 'rgba(139, 92, 246, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(128, 92, 44, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(128, 40);
  ctx.lineTo(174, 92);
  ctx.lineTo(128, 144);
  ctx.lineTo(82, 92);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = 'rgba(167, 139, 250, 0.72)';
  for (let row = 0; row < 4; row++) {
    ctx.fillRect(38, 164 + row * 18, row % 2 === 0 ? 180 : 138, 7);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Mission 04 Environment: Futuristic Ancient Civilization Facility ("THE HIDDEN TRUTH").
 * Built from all three CC0 Sci-Fi packs:
 *  - Modular SciFi MegaKit (primary walls, windows, skybridge rails, bulkheads, arches, cables, spinning fans)
 *  - Sci-Fi Essentials Kit (lab desks, chairs, lockers, shelving, satellite arrays, supply crates, animated EyeDrone/QuadShell/Trilobite/Chest)
 *  - Ultimate Modular Sci-Fi (stasis pods, teleporter rings, laser emitters, containment vessels, guardians, tall columns)
 */
export class AncientTempleScene {
  constructor(scene, camera = null) {
    this.scene = scene;
    this.camera = camera;

    this._root = null;
    this._isBuilt = false;

    this._megaLoader = new AssetLoader(SCIFI_MEGAKIT_GLTF_BASE, {
      textureResourcePath: SCIFI_MEGAKIT_TEX_BASE,
    });
    this._essentialsLoader = new AssetLoader(SCIFI_ESSENTIALS_GLTF_BASE, {
      textureResourcePath: SCIFI_ESSENTIALS_TEX_BASE,
      textureAliases: SCIFI_ESSENTIALS_TEX_ALIASES,
    });

    this._megaTemplates = {};
    this._essentialsTemplates = {};
    this._ultTemplates = {};
    this._batcher = new InstancedPlacementBatcher('FacilityInst');

    this._colliders = [];
    this._extraDisposables = [];
    this._mechMixers = [];
    this._hoverDrones = [];
    this._beaconRings = [];
    this._particles = null;
    this._particleSpeeds = null;

    this._cipherCore = null;
    this._cipherRingOuter = null;
    this._cipherRingInner = null;
    this._exitSealVeil = null;

    this._exitGateRevealed = false;
    this._exitGateRevealAnim = 0;

    this.spawnPosition = new THREE.Vector3(0, 0, 50.0);
    this.spawnYaw = Math.PI;
    this.magicGate = null;
    this.exitGate = null;
  }

  async build() {
    if (this._isBuilt) return this;

    this._root = new THREE.Group();
    this._root.name = 'FuturisticAncientFacilityRoot';
    this.scene.add(this._root);

    this._colliders = [];
    this._mechMixers = [];
    this._hoverDrones = [];
    this._beaconRings = [];
    this._exitGateRevealed = false;
    this._exitGateRevealAnim = 0;

    this._setupSkyAndLighting();
    this._buildContinuousDecksAndAbyss();

    // Load all 3 sci-fi packs in parallel cleanly
    const [megaTemplates, essentialsTemplates, ultPack] = await Promise.all([
      this._megaLoader.loadCatalog(MEGAKIT_SCIFI_FILES, { isCityAsset: false }),
      this._essentialsLoader.loadCatalog(ESSENTIALS_SCIFI_FILES, { isCityAsset: false }),
      loadUltimateObjCatalog(ULTIMATE_SCIFI_OBJ_BASE, ULTIMATE_SCIFI_FILES, (mat, matName, key) => {
        const lower = matName.toLowerCase();
        if (lower.includes('accent') || lower.includes('orange') || lower.includes('red')) {
          mat.color.setHex(
            key.startsWith('pod') || key.startsWith('teleporter') || key.startsWith('laser')
              ? FACILITY_PALETTE.cyanCore
              : FACILITY_PALETTE.ancientBronze
          );
          mat.emissive.setHex(
            key.startsWith('teleporter') || key.startsWith('laser') || key.startsWith('pod')
              ? 0x0ea5e9
              : 0x3b2f63
          );
          mat.emissiveIntensity =
            key.startsWith('teleporter') || key.startsWith('laser') ? 0.85 : 0.25;
          mat.metalness = 0.55;
          mat.roughness = 0.32;
        } else if (lower.includes('dark')) {
          mat.color.setHex(FACILITY_PALETTE.hullDark);
          mat.metalness = 0.45;
          mat.roughness = 0.55;
        } else if (lower.includes('light') || lower.includes('emissive') || lower.includes('screen')) {
          mat.color.setHex(0x60a5fa);
          mat.emissive.setHex(0x38bdf8);
          mat.emissiveIntensity = 0.95;
          mat.roughness = 0.25;
        } else {
          mat.color.setHex(key === 'statue' ? 0x525d78 : FACILITY_PALETTE.hullMid);
          mat.metalness = 0.42;
          mat.roughness = 0.52;
        }
        return mat;
      }),
    ]);

    this._megaTemplates = megaTemplates;
    this._essentialsTemplates = essentialsTemplates;
    this._ultTemplates = ultPack.templates;
    this._extraDisposables.push(...ultPack.disposables);

    tuneSciFiTemplateMaterials(this._megaTemplates, {
      getTintHex: (key) => {
        if (key.startsWith('platform') || key.startsWith('short')) return 0xbac4d8;
        if (key.startsWith('column')) return 0xc7d2e4;
        if (key.startsWith('wall') || key.startsWith('top')) return 0xd2d8e6;
        return 0xdce3ef;
      },
      minRoughness: 0.42,
      maxMetalness: 0.68,
      emissiveScale: 0.9,
      emissiveOverrideHex: 0x38bdf8,
    });

    tuneSciFiTemplateMaterials(this._essentialsTemplates, {
      minRoughness: 0.38,
      maxMetalness: 0.65,
      emissiveScale: 0.95,
    });

    // Assemble the 7 interconnected facility zones
    this._buildMassiveEntrance();
    this._buildTransitSkybridgeAndRelays();
    this._buildObservationAtrium();
    this._buildLabAndControlWings();
    this._buildOriginCipherVault();
    this._buildBossReactorArena();
    this._buildAnimatedMechanicalElements();
    this._buildAtmosphericDetails();

    this._batcher.flush(this._megaTemplates, this._root, this._colliders);
    this._batcher.flush(this._essentialsTemplates, this._root, this._colliders);
    this._batcher.flush(this._ultTemplates, this._root, this._colliders);

    // Build arrival Magic Gate (south z = +58) & sealed exit Magic Gate (north z = -162)
    await this._setupMagicGates();

    this._isBuilt = true;
    return this;
  }

  async _setupMagicGates() {
    const [arrivalGate, exitGate] = await Promise.all([
      new MagicGate().load(),
      new MagicGate().load(),
    ]);

    arrivalGate.setPlacement(0, 0, 58.0, Math.PI / 2);
    this._root.add(arrivalGate.root);
    this._colliders.push(...arrivalGate.getColliders());
    this.magicGate = arrivalGate;

    exitGate.setPlacement(0, 2.0, -162.0, Math.PI / 2);
    exitGate.root.visible = false;
    if (exitGate._gateLight) exitGate._gateLight.intensity = 0;
    this._root.add(exitGate.root);
    this.exitGate = exitGate;
  }

  revealExitGate() {
    if (!this.exitGate || this._exitGateRevealed) return false;
    this._exitGateRevealed = true;
    this._exitGateRevealAnim = 0.01;
    if (this._exitSealVeil) this._exitSealVeil.visible = false;
    this.exitGate.root.visible = true;
    this.exitGate._baseLightIntensity = 22;
    if (this.exitGate._gateLight) this.exitGate._gateLight.intensity = 22;
    this._colliders.push(...this.exitGate.getColliders());
    return true;
  }

  isExitGateRevealed() {
    return this._exitGateRevealed;
  }

  isNearExitGate(position) {
    return Boolean(this._exitGateRevealed && this.exitGate && this.exitGate.isPlayerNear(position));
  }

  isNearMagicGate() {
    return false;
  }

  getGroundHeight(x, z) {
    if (z <= -56.0 && z >= -60.0) {
      return ((z - -56.0) / -4.0) * 1.5;
    }
    if (z < -60.0 && z > -96.0) {
      return 1.5;
    }
    if (z <= -96.0 && z >= -101.0) {
      return (1 - (z - -96.0) / -5.0) * 1.5;
    }
    if (z <= -150.0 && z >= -154.5 && Math.abs(x) <= 4.4) {
      return ((z - -150.0) / -4.5) * 2.0;
    }
    if (z < -154.5) {
      return 2.0;
    }
    return 0;
  }

  resolveCollision(pos, radius) {
    let bestZone = null;
    let bestDistSq = Infinity;

    for (const zDef of WALKABLE_ZONES) {
      const cx = THREE.MathUtils.clamp(pos.x, zDef.minX + radius, zDef.maxX - radius);
      const cz = THREE.MathUtils.clamp(pos.z, zDef.minZ + radius, zDef.maxZ - radius);
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq === 0) {
        bestZone = zDef;
        break;
      }
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestZone = zDef;
      }
    }

    if (bestZone) {
      pos.x = THREE.MathUtils.clamp(pos.x, bestZone.minX + radius, bestZone.maxX - radius);
      pos.z = THREE.MathUtils.clamp(pos.z, bestZone.minZ + radius, bestZone.maxZ - radius);
    }

    if (!this._exitGateRevealed && pos.z < -149.8 + radius && Math.abs(pos.x) <= 5.0) {
      pos.z = -149.8 + radius;
    }

    for (const box of this._colliders) {
      this._pushOutOfBox(pos, radius, box);
    }
  }

  _pushOutOfBox(pos, radius, box) {
    const minX = box.min.x - radius;
    const maxX = box.max.x + radius;
    const minZ = box.min.z - radius;
    const maxZ = box.max.z + radius;
    if (pos.x <= minX || pos.x >= maxX || pos.z <= minZ || pos.z >= maxZ) return;

    const dl = pos.x - minX;
    const dr = maxX - pos.x;
    const df = pos.z - minZ;
    const db = maxZ - pos.z;
    const m = Math.min(dl, dr, df, db);
    if (m === dl) pos.x = minX;
    else if (m === dr) pos.x = maxX;
    else if (m === df) pos.z = minZ;
    else pos.z = maxZ;
  }

  hasLineOfSight(fromPos, toPos) {
    const dx = toPos.x - fromPos.x;
    const dz = toPos.z - fromPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.8) return true;

    const steps = Math.min(18, Math.max(3, Math.ceil(dist / 1.4)));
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

  clampCameraPosition(lookAtPos, camPos) {
    const minFloor = this.getGroundHeight(camPos.x, camPos.z) + 0.55;
    if (camPos.y < minFloor) camPos.y = minFloor;
  }

  update(delta, elapsed) {
    this.magicGate?.update(delta, elapsed);
    if (this._exitGateRevealed) {
      this.exitGate?.update(delta, elapsed);
    }

    for (const mixer of this._mechMixers) {
      mixer.update(delta);
    }

    for (const d of this._hoverDrones) {
      d.root.position.y = d.baseY + Math.sin(elapsed * 2.1 + d.phase) * 0.22;
      d.root.rotation.y = d.baseRot + Math.sin(elapsed * 0.65 + d.phase) * 0.35;
    }

    for (let i = 0; i < this._beaconRings.length; i++) {
      const r = this._beaconRings[i];
      r.rotation.y += delta * (i % 2 === 0 ? 0.55 : -0.45);
    }

    if (this._cipherCore) {
      this._cipherCore.rotation.y += delta * 0.55;
      this._cipherCore.position.y = 4.45 + Math.sin(elapsed * 1.6) * 0.22;
    }
    if (this._cipherRingOuter) {
      this._cipherRingOuter.rotation.z += delta * 0.38;
      this._cipherRingOuter.rotation.x = Math.PI * 0.34 + Math.sin(elapsed * 0.75) * 0.08;
    }
    if (this._cipherRingInner) {
      this._cipherRingInner.rotation.z -= delta * 0.58;
      this._cipherRingInner.rotation.y += delta * 0.32;
    }

    if (this._particles && this._particleSpeeds) {
      const attr = this._particles.geometry.getAttribute('position');
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) + this._particleSpeeds[i] * delta;
        if (y > 12.0) y = 0.5;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
  }

  dispose() {
    if (!this._isBuilt) return;
    this._isBuilt = false;

    this.magicGate?.dispose?.();
    this.exitGate?.dispose?.();
    this.magicGate = null;
    this.exitGate = null;

    this._batcher.dispose();

    for (const mixer of this._mechMixers) {
      mixer.stopAllAction();
    }
    this._mechMixers = [];
    this._hoverDrones = [];
    this._beaconRings = [];

    for (const item of this._extraDisposables) {
      item?.dispose?.();
    }
    this._extraDisposables = [];

    if (this._root) {
      this._root.traverse((node) => {
        if (node.isMesh && !node.isInstancedMesh) {
          node.geometry?.dispose?.();
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          for (const m of mats) m?.dispose?.();
        }
      });
      this.scene.remove(this._root);
      this._root = null;
    }

    this._megaLoader.dispose();
    this._essentialsLoader.dispose();
    this._colliders = [];
    this._particles = null;
    this._cipherCore = null;
    this._cipherRingOuter = null;
    this._cipherRingInner = null;
    this._exitSealVeil = null;
    this.scene.fog = null;
    this.scene.background = null;
  }

  // ---------------------------------------------------------------------------
  // Lighting, Atmosphere & Deck Foundations
  // ---------------------------------------------------------------------------

  _setupSkyAndLighting() {
    const skyGeo = new THREE.SphereGeometry(245, 20, 14);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(FACILITY_PALETTE.skyTop) },
        uMid: { value: new THREE.Color(FACILITY_PALETTE.skyMid) },
        uBot: { value: new THREE.Color(FACILITY_PALETTE.skyHorizon) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uBot;
        varying vec3 vPos;
        void main() {
          float h = clamp(normalize(vPos).y, 0.0, 1.0);
          vec3 col = mix(uBot, uMid, smoothstep(0.0, 0.38, h));
          col = mix(col, uTop, smoothstep(0.32, 0.92, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    skyDome.renderOrder = -10;
    this._root.add(skyDome);
    this._extraDisposables.push(skyGeo, skyMat);

    this.scene.background = new THREE.Color(FACILITY_PALETTE.fogColor);
    this.scene.fog = new THREE.FogExp2(FACILITY_PALETTE.fogColor, 0.0088);

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e2438, 1.05);
    this._root.add(hemi);

    const mainDir = new THREE.DirectionalLight(0xc7d2fe, 1.85);
    mainDir.position.set(24, 46, 20);
    mainDir.castShadow = true;
    mainDir.shadow.mapSize.set(1024, 1024);
    mainDir.shadow.camera.near = 6;
    mainDir.shadow.camera.far = 155;
    mainDir.shadow.camera.left = -45;
    mainDir.shadow.camera.right = 45;
    mainDir.shadow.camera.top = 55;
    mainDir.shadow.camera.bottom = -55;
    mainDir.shadow.bias = -0.0007;
    this._root.add(mainDir);

    const rimDir = new THREE.DirectionalLight(0x7c3aed, 0.82);
    rimDir.position.set(-28, 22, -48);
    this._root.add(rimDir);

    // Focused key point lights across major chambers (<= 5 point lights for iGPU speed)
    const accentLights = [
      [0x38bdf8, 12, 34, 0, 5.2, 46],
      [0x60a5fa, 12, 36, 0, 5.5, -9],
      [0x818cf8, 13, 36, 0, 5.4, -42],
      [0xa78bfa, 18, 42, 0, 6.2, -80],
      [0x38bdf8, 18, 46, 0, 7.0, -130],
    ];
    for (const [color, intensity, distance, x, y, z] of accentLights) {
      const l = new THREE.PointLight(color, intensity, distance, 1.6);
      l.position.set(x, y, z);
      this._root.add(l);
    }
  }

  _buildContinuousDecksAndAbyss() {
    const deckTex = createFacilityDeckTexture();
    const deckMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.56,
      metalness: 0.36,
    });
    this._extraDisposables.push(deckTex, deckMat);

    // Deep reactor chasm floor beneath bridge & outer observation decks
    const abyssGeo = new THREE.PlaneGeometry(220, 270);
    const abyssMat = new THREE.MeshStandardMaterial({
      color: 0x070b14,
      roughness: 0.92,
      metalness: 0.2,
    });
    const abyss = new THREE.Mesh(abyssGeo, abyssMat);
    abyss.rotation.x = -Math.PI / 2;
    abyss.position.set(0, -11.5, -54);
    this._root.add(abyss);
    this._extraDisposables.push(abyssGeo, abyssMat);

    // Glowing subterranean energy strips along chasm floor below skybridge
    const conduitGeo = new THREE.PlaneGeometry(3.2, 76);
    const conduitMat = new THREE.MeshBasicMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    for (const cx of [-6.5, 6.5]) {
      const c = new THREE.Mesh(conduitGeo, conduitMat);
      c.rotation.x = -Math.PI / 2;
      c.position.set(cx, -11.3, 18);
      this._root.add(c);
    }
    this._extraDisposables.push(conduitGeo, conduitMat);

    const decks = [
      { w: 24.4, h: 1.8, d: 25, x: 0, y: -0.9, z: 48.5 },
      { w: 9.0, h: 1.6, d: 31, x: 0, y: -0.8, z: 22.5 },
      { w: 12.6, h: 1.6, d: 9.2, x: -10.3, y: -0.8, z: 24.0 },
      { w: 12.6, h: 1.6, d: 9.2, x: 10.3, y: -0.8, z: 24.0 },
      { w: 34.4, h: 1.8, d: 35, x: 0, y: -0.9, z: -8.8 },
      { w: 37.4, h: 1.8, d: 33.5, x: 0, y: -0.9, z: -41.0 },
      { w: 34.4, h: 3.3, d: 37.5, x: 0, y: -0.15, z: -78.5 },
      { w: 35.4, h: 1.8, d: 51.5, x: 0, y: -0.9, z: -126.0 },
      { w: 20.4, h: 3.8, d: 16.5, x: 0, y: 0.1, z: -159.5 },
    ];

    for (const s of decks) {
      const geo = new THREE.BoxGeometry(s.w, s.h, s.d);
      const mesh = new THREE.Mesh(geo, deckMat);
      mesh.position.set(s.x, s.y, s.z);
      mesh.receiveShadow = true;
      this._root.add(mesh);
      this._extraDisposables.push(geo);
    }

    const buildRampSteps = (z0, z1, y0, y1, width = 9.4) => {
      const steps = 6;
      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps;
        const sy = THREE.MathUtils.lerp(y0, y1, t);
        const sz = THREE.MathUtils.lerp(z0, z1, t);
        const sd = Math.abs(z1 - z0) / steps + 0.16;
        const g = new THREE.BoxGeometry(width, sy + 1.4, sd);
        const m = new THREE.Mesh(g, deckMat);
        m.position.set(0, (sy - 1.4) * 0.5, sz);
        m.receiveShadow = true;
        this._root.add(m);
        this._extraDisposables.push(g);
      }
    };
    buildRampSteps(-56.0, -60.0, 0, 1.5, 9.4);
    buildRampSteps(-96.0, -101.0, 1.5, 0, 9.4);
    buildRampSteps(-150.0, -154.5, 0, 2.0, 8.8);
  }

  // ---------------------------------------------------------------------------
  // Zone 1: Massive Futuristic Bulkhead Entrance (z = +60 .. +36)
  // ---------------------------------------------------------------------------

  _buildMassiveEntrance() {
    // Ground decking inlay & illuminated approach strips
    for (const z of [40, 44, 48, 52, 56]) {
      this._batcher.queue(this._megaTemplates, 'platformSquares', 0, 0.02, z, 0, 1, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'platformMetal', -4.2, 0.02, z, 0, 1, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'platformMetal', 4.2, 0.02, z, 0, 1, {
        castShadow: false,
      });
    }

    // Two-story bulkhead walls with high observation windows
    for (const z of [41, 45, 49, 53, 57]) {
      this._batcher.queue(this._megaTemplates, 'wallAstraWindow', -11.4, 0, z, 0, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'wallAstraWindow', 11.4, 0, z, Math.PI, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'topWindow', -11.4, 0, z, 0, 1, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topWindow', 11.4, 0, z, Math.PI, 1, {
        castShadow: false,
      });
    }

    // Monumental interior columns & overhead girder arches
    for (const z of [42, 48, 54]) {
      this._batcher.queue(this._megaTemplates, 'columnLarge', -9.2, 0, z, 0, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'columnLarge', 9.2, 0, z, Math.PI, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'columnSupport', -4.0, 7.2, z, 0, 1.3, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'columnSupport', 4.0, 7.2, z, 0, 1.3, {
        castShadow: false,
      });
    }

    // Bulkhead threshold gate at north end of Entrance (x = 0, z = 37.5 -> leaves +/-5.5m wide center)
    this._batcher.queue(this._megaTemplates, 'doorFrameSquareTall', 0, 0, 37.4, 0, 1.45);
    this._batcher.queue(this._megaTemplates, 'wallAstraFlat', -7.2, 0, 37.4, Math.PI / 2, 1.15, {
      withCollider: true,
    });
    this._batcher.queue(this._megaTemplates, 'wallAstraFlat', 7.2, 0, 37.4, -Math.PI / 2, 1.15, {
      withCollider: true,
    });

    // Essentials security consoles, lockers, tarped supply crates & overhead comms dish
    this._batcher.queue(this._essentialsTemplates, 'crateTarpLarge', -8.8, 0, 56.2, 0.35, 1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'crateTarp', 8.8, 0, 56.2, -0.4, 1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'deskSmall', -7.6, 0, 44.5, Math.PI / 2, 1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'deskSmall', 7.6, 0, 44.5, -Math.PI / 2, 1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'satelliteDish', -10.0, 5.2, 41.0, 0.6, 1, {
      castShadow: false,
    });
    this._batcher.queue(this._essentialsTemplates, 'satelliteDish', 10.0, 5.2, 41.0, -0.6, 1, {
      castShadow: false,
    });

    this._batcher.queue(this._ultTemplates, 'column3', -5.4, 0, 38.6, 0, 1.25, {
      withCollider: true,
    });
    this._batcher.queue(this._ultTemplates, 'column3', 5.4, 0, 38.6, 0, 1.25, {
      withCollider: true,
    });
  }

  // ---------------------------------------------------------------------------
  // Zone 2: Transit Skybridge & Relay Observation Platforms (z = +36 .. +8)
  // ---------------------------------------------------------------------------

  _buildTransitSkybridgeAndRelays() {
    for (const z of [34, 30, 26, 22, 18, 14, 10]) {
      this._batcher.queue(this._megaTemplates, 'platformDark', -2, 0.02, z, 0, 1, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'platformDark', 2, 0.02, z, 0, 1, {
        castShadow: false,
      });
      if (z !== 26 && z !== 22) {
        this._batcher.queue(this._megaTemplates, 'platformRailsTall', -4.35, 0, z, 0, 1, {
          castShadow: false,
        });
        this._batcher.queue(this._megaTemplates, 'platformRailsTall', 4.35, 0, z, Math.PI, 1, {
          castShadow: false,
        });
      }
      this._batcher.queue(this._megaTemplates, 'propLightWide', 0, 6.6, z, 0, 1.2, {
        castShadow: false,
      });
    }

    // Structural bridge piers & hanging overhead cables over reactor abyss
    for (const z of [31, 23, 15]) {
      this._batcher.queue(this._megaTemplates, 'columnLarge', -4.4, -10.5, z, 0, 1, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'columnLarge', 4.4, -10.5, z, Math.PI, 1, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topCablesHanging', -5.2, 5.2, z, 0, 1.15, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topCablesHanging', 5.2, 5.2, z, Math.PI, 1.15, {
        castShadow: false,
      });
    }

    // West & East Relay Observation Platforms (x = ±10.3, z = 24)
    for (const side of [-1, 1]) {
      this._batcher.queue(this._megaTemplates, 'platform3Plates', side * 8.2, 0.02, 24, 0, 1, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'platformRound', side * 12.6, 0.03, 24, 0, 0.9, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'wallAstraWindow', side * 15.6, 0, 24, side < 0 ? 0 : Math.PI, 1.15, {
        withCollider: true,
      });
      this._batcher.queue(this._essentialsTemplates, 'deskMedium', side * 13.8, 0, 24, side < 0 ? Math.PI / 2 : -Math.PI / 2, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._essentialsTemplates, 'satelliteDish', side * 14.5, 0, 21.0, side < 0 ? 0.45 : -0.45, 0.92, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'computer', side * 13.6, 0, 26.8, side < 0 ? Math.PI / 2 : -Math.PI / 2, 1.1, {
        withCollider: true,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Zone 3: Observation Concourse & Atrium Hall (z = +8 .. -25)
  // ---------------------------------------------------------------------------

  _buildObservationAtrium() {
    this._batcher.queue(this._megaTemplates, 'doorFrameSquareTall', 0, 0, 8.0, 0, 1.45);
    this._batcher.queue(this._megaTemplates, 'platformRound', 0, 0.03, -8.5, 0, 1.7, {
      castShadow: false,
    });

    // Large Perimeter Observation Windows looking over outer abyss
    for (const z of [2, -2, -6, -10, -14, -18, -22]) {
      this._batcher.queue(this._megaTemplates, 'wallAstraFlatWindow', -16.4, 0, z, 0, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'wallAstraFlatWindow', 16.4, 0, z, Math.PI, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'topWindow', -16.4, 0, z, 0, 1, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topWindow', 16.4, 0, z, Math.PI, 1, {
        castShadow: false,
      });
    }

    // Tall pipe columns & curved ceiling girders framing upper skylights
    for (const z of [1, -8.5, -18]) {
      this._batcher.queue(this._megaTemplates, 'columnLarge', -14.2, 0, z, 0, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'columnLarge', 14.2, 0, z, Math.PI, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'columnSupport', -6.0, 8.2, z, 0, 1.35, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'columnSupport', 6.0, 8.2, z, 0, 1.35, {
        castShadow: false,
      });
    }

    // Guardian statues & cryo-relic pods lining observation alcoves (x = ±13.2)
    for (const side of [-1, 1]) {
      const yaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      this._batcher.queue(this._ultTemplates, 'statue', side * 13.6, 0, -4.0, yaw, 1.25, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'statue', side * 13.6, 0, -13.5, yaw, 1.25, {
        withCollider: true,
      });
      this._batcher.queue(this._essentialsTemplates, 'crateTarp', side * 14.2, 0, 4.2, yaw, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._essentialsTemplates, 'barrel1', side * 14.4, 0, -21.0, 0, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'pod', side * 14.0, 0, -23.0, yaw, 0.92, {
        withCollider: true,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Zone 4: Advanced Control & Laboratory Wing (z = -25 .. -56)
  // ---------------------------------------------------------------------------

  _buildLabAndControlWings() {
    this._batcher.queue(this._megaTemplates, 'doorFrameSquareTall', 0, 0, -25.2, 0, 1.45);

    // Interior columns framing main research spine (x = ±5.8 -> keeps Wave 4 spawns at ±7.5 and 0 clear)
    for (const z of [-29, -34, -44, -52]) {
      this._batcher.queue(this._megaTemplates, 'columnPipes', -5.8, 0, z, 0, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'columnPipes', 5.8, 0, z, Math.PI, 1, {
        withCollider: true,
      });
    }

    // Exterior Lab Walls with glass observation panels & upper cable conduits
    for (const z of [-28, -32, -36, -40, -44, -48, -52]) {
      this._batcher.queue(this._megaTemplates, 'wallAstraWindow', -18.0, 0, z, 0, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'wallAstraWindow', 18.0, 0, z, Math.PI, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'topAstra', -18.0, 0, z, 0, 1, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topAstra', 18.0, 0, z, Math.PI, 1, {
        castShadow: false,
      });
    }

    // Ceiling beams & recessed ceiling plates overhead for enclosed laboratory feel
    for (const z of [-30, -38, -46, -53]) {
      for (const x of [-12, 12]) {
        this._batcher.queue(this._megaTemplates, 'platformMetal2', x, 6.2, z, 0, 1.25, {
          castShadow: false,
        });
      }
      this._batcher.queue(this._megaTemplates, 'propVentBig', -12.0, 6.0, z + 2, 0, 1.15, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'propVentBig', 12.0, 6.0, z + 2, 0, 1.15, {
        castShadow: false,
      });
    }

    // West Laboratory Sector (x = -16.2..-14.2 -> Control Desks, Shelves, Cryo-Pods, Vessels)
    this._batcher.queue(this._essentialsTemplates, 'deskL', -15.2, 0, -32.0, Math.PI / 2, 1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'chair', -13.6, 0, -32.0, -Math.PI / 2, 1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'healthPack', -15.2, 0.96, -32.2, 0, 1.1);
    this._batcher.queue(this._essentialsTemplates, 'keyCard', -14.8, 0.96, -31.5, 0.4, 1.1);
    this._batcher.queue(this._essentialsTemplates, 'shelvesWideTall', -16.8, 0, -39.5, Math.PI / 2, 1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'locker', -16.8, 0, -43.5, Math.PI / 2, 1, {
      withCollider: true,
    });
    this._batcher.queue(this._ultTemplates, 'pod', -15.5, 0, -49.5, Math.PI / 4, 1.0, {
      withCollider: true,
    });
    this._batcher.queue(this._ultTemplates, 'vesselTall', -13.4, 0, -49.8, 0, 1.1, {
      withCollider: true,
    });

    // East Server & Telemetry Control Room (x = +14.2..+16.8)
    this._batcher.queue(this._essentialsTemplates, 'deskMedium', 15.6, 0, -32.0, -Math.PI / 2, 1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'chair', 13.9, 0, -32.0, Math.PI / 2, 1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'healthTube', 15.5, 0.96, -31.7, 0, 1.2);
    this._batcher.queue(this._essentialsTemplates, 'shelvesThinTall', 16.8, 0, -38.5, -Math.PI / 2, 1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'locker', 16.8, 0, -43.5, -Math.PI / 2, 1, {
      withCollider: true,
    });
    this._batcher.queue(this._ultTemplates, 'computer', 15.6, 0, -47.5, -Math.PI / 2, 1.15, {
      withCollider: true,
    });
    this._batcher.queue(this._ultTemplates, 'pod', 15.5, 0, -51.5, -Math.PI / 4, 1.0, {
      withCollider: true,
    });
  }

  // ---------------------------------------------------------------------------
  // Zone 5: Central Mysterious Origin Cipher Vault (z = -56 .. -101, y = +1.5)
  // ---------------------------------------------------------------------------

  _buildOriginCipherVault() {
    this._batcher.queue(this._megaTemplates, 'doorFrameSquareTall', 0, 1.5, -60.5, 0, 1.45);
    this._batcher.queue(this._megaTemplates, 'platformRound', 0, 1.54, -80.0, 0, 2.0, {
      castShadow: false,
    });

    // Flanking vaulted chamber walls
    for (const z of [-65, -69, -73, -77, -81, -85, -89, -93]) {
      this._batcher.queue(this._megaTemplates, 'wallAstraWindow', -16.4, 1.5, z, 0, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'wallAstraWindow', 16.4, 1.5, z, Math.PI, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'topWindow', -16.4, 1.5, z, 0, 1, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topWindow', 16.4, 1.5, z, Math.PI, 1, {
        castShadow: false,
      });
    }

    // Perimeter Monolith Columns + Stasis Pods around the Origin Cipher Circle
    const radius = 13.0;
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const cx = Math.cos(ang) * radius;
      const cz = -80.0 + Math.sin(ang) * radius;
      if (Math.abs(cx) < 4.8) continue;
      this._batcher.queue(this._megaTemplates, 'columnLarge', cx, 1.5, cz, -ang, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'pod', cx * 1.08, 1.5, -80.0 + Math.sin(ang) * 14.5, -ang + Math.PI / 2, 0.9, {
        withCollider: true,
      });
    }

    // Teleporter Anchors flanking North & South edges of Cipher Pedestal
    this._batcher.queue(this._ultTemplates, 'teleporter1', -11.5, 1.5, -67.5, 0, 1.05, {
      withCollider: true,
    });
    this._batcher.queue(this._ultTemplates, 'teleporter1', 11.5, 1.5, -67.5, 0, 1.05, {
      withCollider: true,
    });

    // Centerpiece Pedestal + Levitating Origin Cipher Core Crystal + Dual Gyro Rings
    const pedGeo = new THREE.CylinderGeometry(1.78, 2.25, 1.25, 12);
    const pedMat = new THREE.MeshStandardMaterial({
      color: FACILITY_PALETTE.hullDark,
      roughness: 0.45,
      metalness: 0.65,
    });
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.set(0, 1.5 + 0.625, -80.0);
    ped.castShadow = true;
    ped.receiveShadow = true;
    this._root.add(ped);
    this._colliders.push(
      new THREE.Box3(new THREE.Vector3(-1.9, 1.5, -81.9), new THREE.Vector3(1.9, 4.6, -78.1))
    );

    const coreGeo = new THREE.OctahedronGeometry(0.95, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x6366f1,
      emissiveIntensity: 2.2,
      roughness: 0.14,
      metalness: 0.4,
    });
    this._cipherCore = new THREE.Mesh(coreGeo, coreMat);
    this._cipherCore.position.set(0, 4.45, -80.0);
    this._root.add(this._cipherCore);

    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xa78bfa,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.5,
      roughness: 0.25,
      metalness: 0.85,
    });
    const rOuterGeo = new THREE.TorusGeometry(2.15, 0.08, 10, 44);
    const rInnerGeo = new THREE.TorusGeometry(1.52, 0.065, 10, 36);
    this._cipherRingOuter = new THREE.Mesh(rOuterGeo, ringMat);
    this._cipherRingOuter.position.set(0, 4.45, -80.0);
    this._root.add(this._cipherRingOuter);

    this._cipherRingInner = new THREE.Mesh(rInnerGeo, ringMat);
    this._cipherRingInner.position.set(0, 4.45, -80.0);
    this._root.add(this._cipherRingInner);

    // Holographic Origin Data Consoles leading toward Vault
    const consoleTex = createCipherConsoleTexture();
    const screenMat = new THREE.MeshStandardMaterial({
      map: consoleTex,
      emissiveMap: consoleTex,
      emissive: 0x60a5fa,
      emissiveIntensity: 0.85,
      roughness: 0.35,
      metalness: 0.5,
    });
    const steleGeo = new THREE.BoxGeometry(1.45, 2.5, 0.4);
    for (const [sx, sy, sz, yaw] of [
      [-6.5, 0, 46.5, Math.PI * 0.25],
      [6.5, 0, 46.5, -Math.PI * 0.25],
      [-5.2, 1.5, -70.8, Math.PI * 0.2],
      [5.2, 1.5, -70.8, -Math.PI * 0.2],
    ]) {
      const st = new THREE.Mesh(steleGeo, screenMat);
      st.position.set(sx, sy + 1.25, sz);
      st.rotation.y = yaw;
      st.castShadow = true;
      this._root.add(st);
      this._colliders.push(
        new THREE.Box3(
          new THREE.Vector3(sx - 0.8, sy, sz - 0.8),
          new THREE.Vector3(sx + 0.8, sy + 2.6, sz + 0.8)
        )
      );
    }

    this._extraDisposables.push(
      pedGeo,
      pedMat,
      coreGeo,
      coreMat,
      ringMat,
      rOuterGeo,
      rInnerGeo,
      consoleTex,
      screenMat,
      steleGeo
    );
  }

  // ---------------------------------------------------------------------------
  // Zone 6 & 7: Boss Reactor Arena & Northern Exit Terrace (z = -101 .. -167)
  // ---------------------------------------------------------------------------

  _buildBossReactorArena() {
    this._batcher.queue(this._megaTemplates, 'doorFrameSquareTall', 0, 0, -101.2, 0, 1.45);
    this._batcher.queue(this._megaTemplates, 'platformRound', 0, 0.04, -128.0, 0, 2.35, {
      castShadow: false,
    });

    // Dramatic Reactor Arena Wall & Upper Gallery
    for (const z of [-106, -110, -114, -118, -122, -126, -130, -134, -138, -142, -146]) {
      this._batcher.queue(this._megaTemplates, 'wallAstraFlat', -16.8, 0, z, 0, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'wallAstraFlat', 16.8, 0, z, Math.PI, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'topWindow', -16.8, 0, z, 0, 1, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topWindow', 16.8, 0, z, Math.PI, 1, {
        castShadow: false,
      });
    }

    // Perimeter Monoliths + Laser Emitters framing Boss Reactor Deck (|x| >= 14.2)
    for (const z of [-114, -126, -138]) {
      this._batcher.queue(this._megaTemplates, 'columnLarge', -14.8, 0, z, 0, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'columnLarge', 14.8, 0, z, Math.PI, 1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'topCablesHanging', -15.2, 6.4, z, 0, 1.2, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topCablesHanging', 15.2, 6.4, z, Math.PI, 1.2, {
        castShadow: false,
      });
    }

    this._batcher.queue(this._ultTemplates, 'laser', -13.6, 0, -120.5, Math.PI / 2, 0.85, {
      withCollider: true,
    });
    this._batcher.queue(this._ultTemplates, 'laser', 13.6, 0, -120.5, -Math.PI / 2, 0.85, {
      withCollider: true,
    });
    this._batcher.queue(this._ultTemplates, 'statue', -13.2, 0, -144.0, Math.PI * 0.35, 1.35, {
      withCollider: true,
    });
    this._batcher.queue(this._ultTemplates, 'statue', 13.2, 0, -144.0, -Math.PI * 0.35, 1.35, {
      withCollider: true,
    });

    // Northern Exit Gate Sanctuary Framing & Energy Barrier Seal (z = -150)
    this._batcher.queue(this._megaTemplates, 'doorFrameSquareTall', 0, 0, -149.8, 0, 1.5);
    this._batcher.queue(this._megaTemplates, 'wallAstraFlat', -8.0, 2.0, -165.5, Math.PI / 2, 1.2, {
      withCollider: true,
    });
    this._batcher.queue(this._megaTemplates, 'wallAstraFlat', 8.0, 2.0, -165.5, -Math.PI / 2, 1.2, {
      withCollider: true,
    });

    const veilGeo = new THREE.PlaneGeometry(7.2, 6.2);
    const veilMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._exitSealVeil = new THREE.Mesh(veilGeo, veilMat);
    this._exitSealVeil.position.set(0, 3.1, -150.0);
    this._root.add(this._exitSealVeil);
    this._extraDisposables.push(veilGeo, veilMat);
  }

  // ---------------------------------------------------------------------------
  // Animated Mechanical Units & Spinning Turbines (Sci-Fi Essentials + MegaKit)
  // ---------------------------------------------------------------------------

  _buildAnimatedMechanicalElements() {
    // 1. Spinning Industrial Exhaust Fans on walls/ceilings (MegaKit Prop_Fan_Small - Fan_Idle)
    const fanTpl = this._megaTemplates.propFanSmall;
    if (fanTpl) {
      for (const [fx, fy, fz, rotY] of [
        [-10.4, 3.6, 48.0, Math.PI / 2],
        [10.4, 3.6, 48.0, -Math.PI / 2],
        [-17.2, 3.8, -36.0, Math.PI / 2],
        [17.2, 3.8, -36.0, -Math.PI / 2],
        [-15.8, 4.2, -128.0, Math.PI / 2],
        [15.8, 4.2, -128.0, -Math.PI / 2],
      ]) {
        const { root, mixer } = spawnAnimatedMechanicalUnit(fanTpl, ['Fan_Idle'], {
          parent: this._root,
          position: [fx, fy, fz],
          rotationY: rotY,
          scale: 1.35,
          speed: 1.25,
          phase: Math.abs(fx + fz) * 0.13,
          castShadow: false,
        });
        root.rotation.x = Math.PI / 2;
        if (mixer) this._mechMixers.push(mixer);
      }
    }

    // 2. Hovering Observation EyeDrones (Sci-Fi Essentials Enemy_EyeDrone - Look/Idle)
    const droneTpl = this._essentialsTemplates.mechEyeDrone;
    if (droneTpl) {
      const specs = [
        [-10.5, 3.4, 24.0, 0.5],
        [10.5, 3.4, 24.0, -0.5],
        [0.0, 5.2, -40.5, 0],
        [-9.8, 4.8, -80.0, 0.8],
      ];
      specs.forEach(([x, y, z, yaw], idx) => {
        const { root, mixer } = spawnAnimatedMechanicalUnit(droneTpl, ['Look', 'Idle'], {
          parent: this._root,
          position: [x, y, z],
          rotationY: yaw,
          scale: 1.15,
          speed: 0.9,
          phase: idx * 0.27,
          castShadow: false,
        });
        if (mixer) this._mechMixers.push(mixer);
        this._hoverDrones.push({ root, baseY: y, baseRot: yaw, phase: idx * 1.7 });
      });
    }

    // 3. Stationary Diagnostic Mech Walkers in Laboratory Alcoves (QuadShell / Trilobite - Idle/Look)
    const quadTpl = this._essentialsTemplates.mechQuadShell;
    if (quadTpl) {
      const { mixer } = spawnAnimatedMechanicalUnit(quadTpl, ['Idle', 'Look'], {
        parent: this._root,
        position: [-14.2, 0, -45.5],
        rotationY: Math.PI * 0.38,
        scale: 0.92,
        speed: 0.85,
      });
      if (mixer) this._mechMixers.push(mixer);
      this._colliders.push(
        new THREE.Box3(new THREE.Vector3(-15.2, 0, -46.5), new THREE.Vector3(-13.2, 1.8, -44.5))
      );
    }

    const triloTpl = this._essentialsTemplates.mechTrilobite;
    if (triloTpl) {
      const { mixer } = spawnAnimatedMechanicalUnit(triloTpl, ['Look', 'Idle'], {
        parent: this._root,
        position: [14.2, 0, -40.5],
        rotationY: -Math.PI * 0.42,
        scale: 0.85,
        speed: 0.8,
      });
      if (mixer) this._mechMixers.push(mixer);
      this._colliders.push(
        new THREE.Box3(new THREE.Vector3(13.1, 0, -41.6), new THREE.Vector3(15.3, 2.2, -39.4))
      );
    }

    // 4. Automated Vault Archive Chest in Central Chamber (Prop_Chest - Open/Idle_Open)
    const chestTpl = this._essentialsTemplates.mechChest;
    if (chestTpl) {
      for (const sx of [-9.5, 9.5]) {
        const { mixer } = spawnAnimatedMechanicalUnit(chestTpl, ['Idle_Open', 'Open'], {
          parent: this._root,
          position: [sx, 1.5, -88.5],
          rotationY: sx < 0 ? 0.5 : -0.5,
          scale: 1.0,
          speed: 0.7,
        });
        if (mixer) this._mechMixers.push(mixer);
        this._colliders.push(
          new THREE.Box3(
            new THREE.Vector3(sx - 0.95, 1.5, -89.2),
            new THREE.Vector3(sx + 0.95, 2.6, -87.8)
          )
        );
      }
    }
  }

  _buildAtmosphericDetails() {
    // Soft volumetric light shafts descending into Atrium, Labs, Cipher Vault & Reactor Arena
    const rayGeo = new THREE.CylinderGeometry(1.15, 3.8, 17.5, 12, 1, true);
    const rayMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.06,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (const [rx, ry, rz, tiltZ] of [
      [0, 8.2, -8.5, 0.2],
      [-11.0, 7.6, -40.5, 0.16],
      [11.0, 7.6, -40.5, -0.16],
      [0, 9.8, -80.0, 0.14],
      [0, 9.2, -130.0, 0.18],
    ]) {
      const ray = new THREE.Mesh(rayGeo, rayMat);
      ray.position.set(rx, ry, rz);
      ray.rotation.z = tiltZ;
      ray.rotation.x = 0.1;
      this._root.add(ray);
    }

    // Subtle rising facility energy motes
    const pCount = 180;
    const pPositions = new Float32Array(pCount * 3);
    this._particleSpeeds = new Float32Array(pCount);
    for (let i = 0; i < pCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 32;
      pPositions[i * 3 + 1] = 0.6 + Math.random() * 10.5;
      pPositions[i * 3 + 2] = 56 - Math.random() * 214;
      this._particleSpeeds[i] = 0.35 + Math.random() * 0.55;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.24,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._particles = new THREE.Points(pGeo, pMat);
    this._root.add(this._particles);

    this._extraDisposables.push(rayGeo, rayMat, pGeo, pMat);
  }
}
