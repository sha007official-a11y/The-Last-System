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
 * 8 Connected Royal Fortress zones for Mission 05 ("FINAL CONFRONTATION").
 * Coordinates remain aligned 1:1 with MISSION_05_WAVES, MISSION_05_ADVANCE_Z, and Boss trigger Z (-99).
 */
export function getFortressSectorName(z) {
  if (z > 39.5) return 'OUTER BATTLEFIELD';
  if (z > 18.0) return 'ROYAL ENTRANCE';
  if (z > -18.5) return 'GRAND PALACE COURTYARD';
  if (z > -33.0) return 'LONG ROYAL CORRIDOR';
  if (z > -64.0) return 'LARGE INTERIOR HALLS';
  if (z > -99.0) return 'THRONE APPROACH';
  return 'ENORMOUS THRONE ROOM';
}

const WALKABLE_SECTORS = [
  // 1. Outer Fortress & Battlefield (Wave 1, Player Spawn z = 58)
  { name: 'outer_battlefield', minX: -18.5, maxX: 18.5, minZ: 39.5, maxZ: 64.5 },
  // 2. Massive Royal Entrance Gatehouse (Wave 2)
  { name: 'royal_entrance', minX: -13.5, maxX: 13.5, minZ: 17.5, maxZ: 40.5 },
  // 3. Grand Palace Courtyard (Wave 3)
  { name: 'palace_courtyard', minX: -22.5, maxX: 22.5, minZ: -19.0, maxZ: 18.5 },
  // 4. Long Royal Corridors
  { name: 'royal_corridor', minX: -11.0, maxX: 11.0, minZ: -34.0, maxZ: -18.0 },
  // 5. Large Interior Halls (Wave 4)
  { name: 'interior_halls', minX: -20.5, maxX: 20.5, minZ: -65.0, maxZ: -32.5 },
  // 6. Throne Approach Overlook (Wave 5, elevated y = +1.2)
  { name: 'throne_approach', minX: -12.5, maxX: 12.5, minZ: -100.0, maxZ: -64.0 },
  // 7 & 8. Enormous Final Throne Room & Unique King Boss Arena
  { name: 'throne_room_arena', minX: -25.0, maxX: 25.0, minZ: -154.0, maxZ: -98.5 },
];

const PALACE_PALETTE = {
  skyTop: 0x05030a,
  skyMid: 0x160922,
  skyHorizon: 0x2c0e22,
  fogColor: 0x110718,
  obsidianDark: 0x191822,
  royalSteel: 0x2b2c3b,
  gildedTrim: 0x8a6d3b,
  crimsonGlow: 0xdc2626,
  violetGlow: 0x8b5cf6,
};

function createPalaceObsidianFloorTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#14131c';
  ctx.fillRect(0, 0, size, size);

  const tile = 64;
  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const shade = 20 + (((x * 11 + y * 23) / 64) % 8);
      ctx.fillStyle = `rgb(${shade + 2}, ${shade}, ${shade + 8})`;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
    }
  }

  ctx.strokeStyle = 'rgba(220, 38, 38, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, size - 16, size - 16);

  ctx.strokeStyle = 'rgba(139, 92, 246, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(128, 128, size - 256, size - 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 18);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Mission 05 Environment: Enormous Royal Palace Fortress ("FINAL CONFRONTATION").
 * Combines all 3 Sci-Fi packs into an imposing dark crimson/violet sovereign fortress across 8 connected zones:
 * Outer Fortress & Battlefield -> Massive Royal Entrance -> Grand Palace Courtyard ->
 * Long Royal Corridors -> Large Interior Halls -> Throne Approach ->
 * Enormous Final Throne Room -> Unique King Boss Arena.
 */
export class FortressScene {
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
    this._batcher = new InstancedPlacementBatcher('PalaceInst');

    this._colliders = [];
    this._extraDisposables = [];
    this._mechMixers = [];
    this._embers = null;
    this._emberSpeeds = null;
    this._brazierFlames = [];
    this._victorySealGroup = null;
    this._victorySealRevealed = false;
    this._throneAuraRing = null;

    this.spawnPosition = new THREE.Vector3(0, 0, 58.0);
    this.spawnYaw = Math.PI;
    this.magicGate = null;
  }

  async build() {
    if (this._isBuilt) return this;

    this._root = new THREE.Group();
    this._root.name = 'RoyalPalaceFortressRoot';
    this.scene.add(this._root);

    this._colliders = [];
    this._mechMixers = [];
    this._brazierFlames = [];
    this._victorySealRevealed = false;

    this._setupSkyAndLighting();
    this._buildPalaceDecksAndRoyalCarpet();

    const [megaTemplates, essentialsTemplates, ultPack] = await Promise.all([
      this._megaLoader.loadCatalog(MEGAKIT_SCIFI_FILES, { isCityAsset: false }),
      this._essentialsLoader.loadCatalog(ESSENTIALS_SCIFI_FILES, { isCityAsset: false }),
      loadUltimateObjCatalog(ULTIMATE_SCIFI_OBJ_BASE, ULTIMATE_SCIFI_FILES, (mat, matName, key) => {
        const lower = matName.toLowerCase();
        if (lower.includes('accent') || lower.includes('orange') || lower.includes('red')) {
          mat.color.setHex(
            key.startsWith('column') || key === 'statue'
              ? PALACE_PALETTE.gildedTrim
              : PALACE_PALETTE.crimsonGlow
          );
          mat.emissive.setHex(key.startsWith('laser') || key.startsWith('teleporter') ? 0x991b1b : 0x3b0764);
          mat.emissiveIntensity = key.startsWith('laser') ? 0.9 : 0.22;
          mat.metalness = 0.62;
          mat.roughness = 0.34;
        } else if (lower.includes('dark')) {
          mat.color.setHex(PALACE_PALETTE.obsidianDark);
          mat.metalness = 0.42;
          mat.roughness = 0.56;
        } else if (lower.includes('light') || lower.includes('screen') || lower.includes('emissive')) {
          mat.color.setHex(0xf87171);
          mat.emissive.setHex(0xdc2626);
          mat.emissiveIntensity = 0.88;
        } else {
          mat.color.setHex(key === 'statue' ? 0x373447 : PALACE_PALETTE.royalSteel);
          mat.metalness = 0.48;
          mat.roughness = 0.48;
        }
        return mat;
      }),
    ]);

    this._megaTemplates = megaTemplates;
    this._essentialsTemplates = essentialsTemplates;
    this._ultTemplates = ultPack.templates;
    this._extraDisposables.push(...ultPack.disposables);

    // Unify MegaKit & Essentials with deep royal obsidian & crimson/violet accents
    tuneSciFiTemplateMaterials(this._megaTemplates, {
      getTintHex: (key) => {
        if (key.startsWith('platform')) return 0x8d88a8;
        if (key.startsWith('column')) return 0x9d93b8;
        if (key.startsWith('wall') || key.startsWith('top')) return 0xa79ec4;
        return 0xb4accf;
      },
      minRoughness: 0.46,
      maxMetalness: 0.65,
      emissiveScale: 0.95,
      emissiveOverrideHex: 0xdc2626,
    });

    tuneSciFiTemplateMaterials(this._essentialsTemplates, {
      minRoughness: 0.44,
      maxMetalness: 0.62,
      emissiveScale: 0.85,
      emissiveOverrideHex: 0xef4444,
    });

    // Assemble the 8 Palace Sectors
    this._buildOuterBattlefieldAndEntrance();
    this._buildGrandPalaceCourtyard();
    this._buildLongRoyalCorridorsAndInteriorHalls();
    this._buildThroneApproach();
    this._buildEnormousThroneRoomAndKingArena();
    this._buildAnimatedPalaceElements();
    this._buildBraziersLightShaftsAndEmbers();
    this._buildVictorySeal();

    this._batcher.flush(this._megaTemplates, this._root, this._colliders);
    this._batcher.flush(this._essentialsTemplates, this._root, this._colliders);
    this._batcher.flush(this._ultTemplates, this._root, this._colliders);

    // Arrival Magic Gate behind spawn at south battlefield rim
    const gate = new MagicGate();
    await gate.load();
    gate.setPlacement(0, 0, 62.5, Math.PI / 2);
    this._root.add(gate.root);
    this._colliders.push(...gate.getColliders());
    this.magicGate = gate;

    this._isBuilt = true;
    return this;
  }

  _setupSkyAndLighting() {
    const skyGeo = new THREE.SphereGeometry(275, 22, 14);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(PALACE_PALETTE.skyTop) },
        uMid: { value: new THREE.Color(PALACE_PALETTE.skyMid) },
        uBot: { value: new THREE.Color(PALACE_PALETTE.skyHorizon) },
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
          vec3 col = mix(uBot, uMid, smoothstep(0.0, 0.42, h));
          col = mix(col, uTop, smoothstep(0.35, 0.92, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.renderOrder = -10;
    this._root.add(sky);
    this._extraDisposables.push(skyGeo, skyMat);

    this.scene.background = new THREE.Color(PALACE_PALETTE.fogColor);
    this.scene.fog = new THREE.FogExp2(PALACE_PALETTE.fogColor, 0.0068);

    const hemi = new THREE.HemisphereLight(0xc084fc, 0x241230, 1.38);
    this._root.add(hemi);

    const mainDir = new THREE.DirectionalLight(0xfca5a5, 1.85);
    mainDir.position.set(28, 52, 24);
    mainDir.castShadow = true;
    mainDir.shadow.mapSize.set(1024, 1024);
    mainDir.shadow.camera.near = 6;
    mainDir.shadow.camera.far = 175;
    mainDir.shadow.camera.left = -52;
    mainDir.shadow.camera.right = 52;
    mainDir.shadow.camera.top = 60;
    mainDir.shadow.camera.bottom = -60;
    mainDir.shadow.bias = -0.0007;
    this._root.add(mainDir);

    const rimDir = new THREE.DirectionalLight(0x9333ea, 1.22);
    rimDir.position.set(-30, 28, -64);
    this._root.add(rimDir);

    // 5 dramatic royal lighting nodes along palace progression (friendly to Intel iGPU)
    const palaceLights = [
      [0xf87171, 15, 44, 0, 7.5, 48],
      [0xa78bfa, 16, 52, 0, 8.5, 0],
      [0xe879f9, 15, 48, 0, 8.0, -48],
      [0xef4444, 17, 46, 0, 8.5, -82],
      [0xf87171, 26, 72, 0, 12.5, -138],
    ];
    for (const [color, intensity, dist, x, y, z] of palaceLights) {
      const p = new THREE.PointLight(color, intensity, dist, 1.6);
      p.position.set(x, y, z);
      this._root.add(p);
    }
  }

  _buildPalaceDecksAndRoyalCarpet() {
    const floorTex = createPalaceObsidianFloorTexture();
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.54,
      metalness: 0.38,
    });
    this._extraDisposables.push(floorTex, floorMat);

    const mainSlabGeo = new THREE.BoxGeometry(58, 2.0, 236);
    const mainSlab = new THREE.Mesh(mainSlabGeo, floorMat);
    mainSlab.position.set(0, -1.0, -50);
    mainSlab.receiveShadow = true;
    this._root.add(mainSlab);
    this._extraDisposables.push(mainSlabGeo);

    // Elevated Throne Approach balcony terrace (z = -70..-96, y = +1.2 top) + smooth stair ramps
    const terraceGeo = new THREE.BoxGeometry(25.6, 2.4, 26.0);
    const terrace = new THREE.Mesh(terraceGeo, floorMat);
    terrace.position.set(0, 0.0, -83.0);
    terrace.receiveShadow = true;
    this._root.add(terrace);
    this._extraDisposables.push(terraceGeo);

    const makeRampSteps = (z0, z1, y0, y1, w = 14) => {
      const steps = 6;
      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps;
        const sy = THREE.MathUtils.lerp(y0, y1, t);
        const sz = THREE.MathUtils.lerp(z0, z1, t);
        const sd = Math.abs(z1 - z0) / steps + 0.16;
        const g = new THREE.BoxGeometry(w, sy + 1.2, sd);
        const m = new THREE.Mesh(g, floorMat);
        m.position.set(0, (sy - 1.2) * 0.5, sz);
        m.receiveShadow = true;
        this._root.add(m);
        this._extraDisposables.push(g);
      }
    };
    makeRampSteps(-64.0, -70.0, 0, 1.2, 16);
    makeRampSteps(-95.0, -100.0, 1.2, 0, 16);

    // Crimson Velvet Royal Carpet Spine running from Entrance straight to Throne Dais
    const carpetMat = new THREE.MeshStandardMaterial({
      color: 0x5c0d1b,
      roughness: 0.88,
      metalness: 0.08,
    });
    const carpetTrimMat = new THREE.MeshStandardMaterial({
      color: PALACE_PALETTE.gildedTrim,
      roughness: 0.38,
      metalness: 0.72,
    });
    this._extraDisposables.push(carpetMat, carpetTrimMat);

    const carpetSegments = [
      { z: -4, d: 120, y: 0.03, w: 4.8 },
      { z: -83, d: 26, y: 1.23, w: 4.8 },
      { z: -128, d: 52, y: 0.03, w: 5.4 },
    ];
    for (const seg of carpetSegments) {
      const cg = new THREE.BoxGeometry(seg.w, 0.04, seg.d);
      const cm = new THREE.Mesh(cg, carpetMat);
      cm.position.set(0, seg.y, seg.z);
      cm.receiveShadow = true;
      this._root.add(cm);

      const tg = new THREE.BoxGeometry(seg.w + 0.34, 0.025, seg.d);
      const tm = new THREE.Mesh(tg, carpetTrimMat);
      tm.position.set(0, seg.y - 0.008, seg.z);
      this._root.add(tm);
      this._extraDisposables.push(cg, tg);
    }

    // Surrounding Abyssal Sky Sea outside palace perimeter
    const abyssGeo = new THREE.PlaneGeometry(340, 360);
    const abyssMat = new THREE.MeshStandardMaterial({
      color: 0x07040c,
      roughness: 0.96,
      metalness: 0.1,
    });
    const abyss = new THREE.Mesh(abyssGeo, abyssMat);
    abyss.rotation.x = -Math.PI / 2;
    abyss.position.set(0, -14.0, -50);
    this._root.add(abyss);
    this._extraDisposables.push(abyssGeo, abyssMat);
  }

  _buildOuterBattlefieldAndEntrance() {
    // Zone 1: Outer Battlefield perimeter ruins + tactical siege cover
    for (const z of [44, 52, 60]) {
      this._batcher.queue(this._megaTemplates, 'wallBandBroken', -18.2, 0, z, 0, 1.3, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'wallBandBroken', 18.2, 0, z, Math.PI, 1.3, {
        withCollider: true,
      });
    }
    this._batcher.queue(this._essentialsTemplates, 'crateTarpLarge', -12.5, 0, 52.0, 0.4, 1.1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'crateTarpLarge', 12.5, 0, 52.0, -0.4, 1.1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'barrel1', -9.8, 0, 44.5, 0, 1.1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'barrel1', 9.8, 0, 44.5, 0, 1.1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'satelliteDish', -16.5, 0, 57.5, 0.55, 1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'satelliteDish', 16.5, 0, 57.5, -0.55, 1, {
      withCollider: true,
    });

    // Zone 2: Massive Royal Fortress Gatehouse & Twin Entrance Towers (z = 40 .. 18)
    this._batcher.queue(this._megaTemplates, 'doorFrameSquareTall', 0, 0, 39.2, 0, 1.75);
    this._batcher.queue(this._megaTemplates, 'doorFrameSquareTall', 0, 0, 19.2, 0, 1.75);

    for (const z of [21, 25, 29, 33, 37]) {
      this._batcher.queue(this._megaTemplates, 'wallAstraFlat', -13.2, 0, z, 0, 1.1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'wallAstraFlat', 13.2, 0, z, Math.PI, 1.1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'topAstra', -13.2, 0.3, z, 0, 1.1, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topAstra', 13.2, 0.3, z, Math.PI, 1.1, {
        castShadow: false,
      });
    }
    for (const z of [37, 29, 21]) {
      this._batcher.queue(this._megaTemplates, 'columnLarge', -10.8, 0, z, 0, 1.15, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'columnLarge', 10.8, 0, z, Math.PI, 1.15, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'column3', -7.8, 0, z, 0, 1.4, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'column3', 7.8, 0, z, 0, 1.4, {
        withCollider: true,
      });
    }

    // Colossal Royal Guard Statues flanking outer entrance threshold
    this._batcher.queue(this._ultTemplates, 'statue', -9.2, 0, 41.2, Math.PI * 0.16, 1.5, {
      withCollider: true,
    });
    this._batcher.queue(this._ultTemplates, 'statue', 9.2, 0, 41.2, -Math.PI * 0.16, 1.5, {
      withCollider: true,
    });
  }

  _buildGrandPalaceCourtyard() {
    // Zone 3: Grand Palace Courtyard (z = +18 .. -18, 45m wide!)
    this._batcher.queue(this._megaTemplates, 'platformRound', 0, 0.04, 0, 0, 2.3, {
      castShadow: false,
    });

    for (const z of [14, 10, 6, 2, -2, -6, -10, -14]) {
      this._batcher.queue(this._megaTemplates, 'wallAstraWindow', -22.2, 0, z, 0, 1.1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'wallAstraWindow', 22.2, 0, z, Math.PI, 1.1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'topWindow', -22.2, 0.3, z, 0, 1.1, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topWindow', 22.2, 0.3, z, Math.PI, 1.1, {
        castShadow: false,
      });
    }

    for (const z of [12, 0, -12]) {
      this._batcher.queue(this._megaTemplates, 'columnLarge', -18.5, 0, z, 0, 1.2, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'columnLarge', 18.5, 0, z, Math.PI, 1.2, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'statue', -16.2, 0, z, Math.PI / 2, 1.4, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'statue', 16.2, 0, z, -Math.PI / 2, 1.4, {
        withCollider: true,
      });
    }

    this._batcher.queue(this._ultTemplates, 'teleporter2', -16.5, 0, 6.0, 0, 1.35, {
      withCollider: true,
    });
    this._batcher.queue(this._ultTemplates, 'teleporter2', 16.5, 0, 6.0, 0, 1.35, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'crateTarp', -19.2, 0, -6.0, 0.25, 1.1, {
      withCollider: true,
    });
    this._batcher.queue(this._essentialsTemplates, 'crateTarp', 19.2, 0, -6.0, -0.25, 1.1, {
      withCollider: true,
    });
  }

  _buildLongRoyalCorridorsAndInteriorHalls() {
    // Zone 4: Long Royal Corridors (z = -18 .. -33)
    this._batcher.queue(this._megaTemplates, 'doorFrameSquareTall', 0, 0, -18.4, 0, 1.65);

    for (const z of [-21, -25, -29, -33]) {
      this._batcher.queue(this._ultTemplates, 'wall1', -10.8, 0, z, Math.PI / 2, 1.45, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'wall1', 10.8, 0, z, -Math.PI / 2, 1.45, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'column1', -8.4, 0, z, 0, 1.55, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'column1', 8.4, 0, z, 0, 1.55, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'columnSupport', -4.2, 8.2, z, 0, 1.3, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'columnSupport', 4.2, 8.2, z, 0, 1.3, {
        castShadow: false,
      });
    }

    // Zone 5: Large Interior Cathedral Halls (z = -33 .. -64, 41m wide)
    this._batcher.queue(this._megaTemplates, 'doorFrameSquareTall', 0, 0, -33.2, 0, 1.75);

    for (const z of [-37, -41, -45, -49, -53, -57, -61]) {
      this._batcher.queue(this._megaTemplates, 'wallWindow', -20.2, 0, z, 0, 1.1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'wallWindow', 20.2, 0, z, Math.PI, 1.1, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'topWindow', -20.2, 0.4, z, 0, 1.1, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topWindow', 20.2, 0.4, z, Math.PI, 1.1, {
        castShadow: false,
      });
    }

    for (const z of [-39, -49, -59]) {
      this._batcher.queue(this._megaTemplates, 'columnLarge', -14.8, 0, z, 0, 1.2, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'columnLarge', 14.8, 0, z, Math.PI, 1.2, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'columnSupport', -6.8, 9.8, z, 0, 1.6, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'columnSupport', 6.8, 9.8, z, 0, 1.6, {
        castShadow: false,
      });
    }

    // Royal Armory Racks & War Consoles tucked into outer West/East alcoves
    for (const side of [-1, 1]) {
      const yaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      this._batcher.queue(this._essentialsTemplates, 'shelvesWideTall', side * 18.2, 0, -41.0, yaw, 1.1, {
        withCollider: true,
      });
      this._batcher.queue(this._essentialsTemplates, 'locker', side * 18.2, 0, -45.5, yaw, 1.1, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'pod', side * 17.5, 0, -54.0, yaw, 1.05, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'computer', side * 17.5, 0, -59.5, yaw, 1.15, {
        withCollider: true,
      });
    }
  }

  _buildThroneApproach() {
    // Zone 6: Elevated Royal Throne Approach Balcony (z = -64 .. -100, y = +1.2)
    this._batcher.queue(this._megaTemplates, 'doorFrameSquareTall', 0, 0, -63.8, 0, 1.7);

    for (const z of [-72, -76, -80, -84, -88, -92]) {
      this._batcher.queue(this._ultTemplates, 'wall3', -12.4, 1.2, z, Math.PI / 2, 1.45, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'wall3', 12.4, 1.2, z, -Math.PI / 2, 1.45, {
        withCollider: true,
      });
    }

    for (const z of [-72, -80, -88, -95]) {
      this._batcher.queue(this._ultTemplates, 'column2', -9.8, 1.2, z, 0, 1.65, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'column2', 9.8, 1.2, z, 0, 1.65, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'statue', -8.0, 1.2, z, Math.PI / 2, 1.28, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'statue', 8.0, 1.2, z, -Math.PI / 2, 1.28, {
        withCollider: true,
      });
    }

    this._batcher.queue(this._megaTemplates, 'doorFrameSquareTall', 0, 0, -99.5, 0, 2.35);
  }

  _buildEnormousThroneRoomAndKingArena() {
    // Zone 7 & 8: Enormous Cathedral Throne Room & Unique King Boss Arena (z = -98 .. -165, 50m wide, >18m ceiling)
    this._batcher.queue(this._megaTemplates, 'platformRound', 0, 0.04, -128.0, 0, 3.55, {
      castShadow: false,
    });

    // Colossal Palace Perimeter Walls & Soaring Cathedral Windows
    for (const z of [-104, -110, -116, -122, -128, -134, -140, -146, -152]) {
      this._batcher.queue(this._megaTemplates, 'wallWindow', -24.4, 0, z, 0, 1.45, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'wallWindow', 24.4, 0, z, Math.PI, 1.45, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'topWindow', -24.4, 1.6, z, 0, 1.45, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topWindow', 24.4, 1.6, z, Math.PI, 1.45, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topAstra', -24.4, 4.8, z, 0, 1.45, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topAstra', 24.4, 4.8, z, Math.PI, 1.45, {
        castShadow: false,
      });
    }

    // Colossal Monumental Throne Columns (>18m tall!) + Hanging Chandeliers & Vault Trusses (>16m high!)
    for (const z of [-108, -120, -132, -144]) {
      this._batcher.queue(this._megaTemplates, 'columnLarge', -20.4, 0, z, 0, 1.9, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'columnLarge', 20.4, 0, z, Math.PI, 1.9, {
        withCollider: true,
      });
      this._batcher.queue(this._megaTemplates, 'topCablesHanging', -20.2, 12.2, z, 0, 1.65, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'topCablesHanging', 20.2, 12.2, z, Math.PI, 1.65, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'columnSupport', -8.8, 16.8, z, 0, 2.15, {
        castShadow: false,
      });
      this._batcher.queue(this._megaTemplates, 'columnSupport', 8.8, 16.8, z, 0, 2.15, {
        castShadow: false,
      });
    }

    // Guarding Royal Knights & Perimeter Laser Pylons pushed outward so central 38m battleground stays clear
    for (const side of [-1, 1]) {
      this._batcher.queue(this._ultTemplates, 'statue', side * 19.6, 0, -114.0, side < 0 ? Math.PI * 0.35 : -Math.PI * 0.35, 1.85, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'statue', side * 19.6, 0, -138.0, side < 0 ? Math.PI * 0.25 : -Math.PI * 0.25, 1.85, {
        withCollider: true,
      });
      this._batcher.queue(this._ultTemplates, 'laser', side * 20.2, 0, -126.0, side < 0 ? Math.PI / 2 : -Math.PI / 2, 1.15, {
        withCollider: true,
      });
    }

    // Grand Colossal Sovereign Throne Dais & 11.5m Obsidian-Crimson Throne Backdrop (z = -156..-167)
    const daisMat = new THREE.MeshStandardMaterial({
      color: 0x1a1824,
      roughness: 0.45,
      metalness: 0.62,
    });
    const redGlassMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 1.65,
      roughness: 0.2,
      metalness: 0.72,
    });
    this._extraDisposables.push(daisMat, redGlassMat);

    // 3-tier monumental throne dais scaled for a 7m Sovereign
    for (let t = 0; t < 3; t++) {
      const dg = new THREE.BoxGeometry(22 - t * 3.0, 1.0, 13 - t * 1.8);
      const dm = new THREE.Mesh(dg, daisMat);
      dm.position.set(0, 0.5 + t * 1.0, -159.0 - t * 0.6);
      dm.castShadow = true;
      dm.receiveShadow = true;
      this._root.add(dm);
      this._extraDisposables.push(dg);
    }

    // Giant Obsidian King's Throne Seat, Armrests & 11.5m Spire Backrest
    const seatGeo = new THREE.BoxGeometry(5.6, 1.8, 4.2);
    const seat = new THREE.Mesh(seatGeo, daisMat);
    seat.position.set(0, 3.9, -160.8);
    this._root.add(seat);

    const spireGeo = new THREE.BoxGeometry(6.2, 11.5, 1.3);
    const spire = new THREE.Mesh(spireGeo, daisMat);
    spire.position.set(0, 8.6, -162.4);
    this._root.add(spire);

    const armGeo = new THREE.BoxGeometry(1.1, 3.2, 4.4);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(armGeo, daisMat);
      arm.position.set(s * 2.8, 4.6, -160.6);
      this._root.add(arm);
    }

    const sigilRingGeo = new THREE.TorusGeometry(6.8, 0.2, 10, 52);
    this._throneAuraRing = new THREE.Mesh(sigilRingGeo, redGlassMat);
    this._throneAuraRing.position.set(0, 9.8, -161.4);
    this._root.add(this._throneAuraRing);

    this._colliders.push(
      new THREE.Box3(new THREE.Vector3(-11.2, 0, -165.6), new THREE.Vector3(11.2, 12.0, -152.5))
    );
    this._extraDisposables.push(seatGeo, spireGeo, armGeo, sigilRingGeo);
  }

  _buildAnimatedPalaceElements() {
    const fanTpl = this._megaTemplates.propFanSmall;
    if (fanTpl) {
      for (const [fx, fy, fz, yaw] of [
        [-19.5, 5.2, -45.0, Math.PI / 2],
        [19.5, 5.2, -45.0, -Math.PI / 2],
        [-23.2, 6.5, -124.0, Math.PI / 2],
        [23.2, 6.5, -124.0, -Math.PI / 2],
      ]) {
        const { root, mixer } = spawnAnimatedMechanicalUnit(fanTpl, ['Fan_Idle'], {
          parent: this._root,
          position: [fx, fy, fz],
          rotationY: yaw,
          scale: 1.5,
          speed: 1.15,
          phase: Math.abs(fz) * 0.05,
          castShadow: false,
        });
        root.rotation.x = Math.PI / 2;
        if (mixer) this._mechMixers.push(mixer);
      }
    }
  }

  _buildBraziersLightShaftsAndEmbers() {
    // 1. Slanted Royal Cathedral Light Shafts
    const rayGeo = new THREE.CylinderGeometry(1.5, 4.8, 22.0, 12, 1, true);
    const rayMat = new THREE.MeshBasicMaterial({
      color: 0xf87171,
      transparent: true,
      opacity: 0.052,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (const [rx, ry, rz, tiltZ] of [
      [0, 11.0, 0, 0.2],
      [-10.0, 11.2, -49, 0.16],
      [10.0, 11.2, -49, -0.16],
      [-11.0, 12.2, -126, 0.22],
      [11.0, 12.2, -126, -0.22],
    ]) {
      const ray = new THREE.Mesh(rayGeo, rayMat);
      ray.position.set(rx, ry, rz);
      ray.rotation.z = tiltZ;
      ray.rotation.x = 0.08;
      this._root.add(ray);
    }

    // 2. Crimson Obsidian Braziers (Instanced poles + animated flame cones)
    const brazierGeo = new THREE.CylinderGeometry(0.24, 0.42, 1.55, 8);
    const brazierMat = new THREE.MeshStandardMaterial({
      color: PALACE_PALETTE.gildedTrim,
      roughness: 0.48,
      metalness: 0.65,
    });
    const flameGeo = new THREE.ConeGeometry(0.28, 0.72, 6);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xf87171,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coords = [
      [-6.5, 0, 52.0], [6.5, 0, 52.0],
      [-7.2, 0, 32.0], [7.2, 0, 32.0],
      [-10.5, 0, 8.0], [10.5, 0, 8.0],
      [-10.5, 0, -8.0], [10.5, 0, -8.0],
      [-10.5, 0, -40.0], [10.5, 0, -40.0],
      [-6.8, 1.2, -74.0], [6.8, 1.2, -74.0],
      [-6.8, 1.2, -88.0], [6.8, 1.2, -88.0],
      [-12.5, 0, -110.0], [12.5, 0, -110.0],
      [-12.5, 0, -138.0], [12.5, 0, -138.0],
      [-9.5, 0, -150.0], [9.5, 0, -150.0],
    ];
    const poles = new THREE.InstancedMesh(brazierGeo, brazierMat, coords.length);
    const m = new THREE.Matrix4();
    coords.forEach(([bx, by, bz], idx) => {
      m.makeTranslation(bx, by + 0.78, bz);
      poles.setMatrixAt(idx, m);
      const f = new THREE.Mesh(flameGeo, flameMat);
      f.position.set(bx, by + 1.82, bz);
      this._root.add(f);
      this._brazierFlames.push(f);
    });
    poles.instanceMatrix.needsUpdate = true;
    this._root.add(poles);

    // 3. Rising Ash & Crimson Embers
    const eCount = 210;
    const ePos = new Float32Array(eCount * 3);
    this._emberSpeeds = new Float32Array(eCount);
    for (let i = 0; i < eCount; i++) {
      ePos[i * 3] = (Math.random() - 0.5) * 44;
      ePos[i * 3 + 1] = 0.5 + Math.random() * 14.0;
      ePos[i * 3 + 2] = 60 - Math.random() * 218;
      this._emberSpeeds[i] = 0.45 + Math.random() * 0.75;
    }
    const eGeo = new THREE.BufferGeometry();
    eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
    const eMat = new THREE.PointsMaterial({
      color: 0xfb7185,
      size: 0.28,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._embers = new THREE.Points(eGeo, eMat);
    this._root.add(this._embers);

    this._extraDisposables.push(
      rayGeo,
      rayMat,
      brazierGeo,
      brazierMat,
      flameGeo,
      flameMat,
      eGeo,
      eMat
    );
  }

  _buildVictorySeal() {
    this._victorySealGroup = new THREE.Group();
    this._victorySealGroup.position.set(0, 0.08, -148.0);
    this._victorySealGroup.visible = false;

    const ringGeo = new THREE.TorusGeometry(3.2, 0.14, 10, 44);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x818cf8,
      emissiveIntensity: 1.9,
      roughness: 0.2,
      metalness: 0.8,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    this._victorySealGroup.add(ring);

    const beamGeo = new THREE.CylinderGeometry(2.6, 2.6, 12, 16, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 6.0;
    this._victorySealGroup.add(beam);

    this._root.add(this._victorySealGroup);
    this._extraDisposables.push(ringGeo, ringMat, beamGeo, beamMat);
  }

  revealVictorySeal() {
    if (this._victorySealRevealed) return false;
    this._victorySealRevealed = true;
    if (this._victorySealGroup) this._victorySealGroup.visible = true;
    return true;
  }

  isVictorySealRevealed() {
    return Boolean(this._victorySealRevealed);
  }

  isNearVictorySeal(position) {
    if (!this._victorySealRevealed || !position) return false;
    const dx = position.x - 0;
    const dz = position.z - -148.0;
    return dx * dx + dz * dz <= 4.4 * 4.4;
  }

  isNearMagicGate() {
    return false;
  }

  getGroundHeight(x, z) {
    // Elevated Throne Approach Overlook (y = +1.2 across z = -70..-95)
    if (z <= -64.0 && z >= -70.0) {
      return ((z - -64.0) / -6.0) * 1.2;
    }
    if (z < -70.0 && z > -95.0) {
      return 1.2;
    }
    if (z <= -95.0 && z >= -100.0) {
      return (1 - (z - -95.0) / -5.0) * 1.2;
    }
    return 0;
  }

  resolveCollision(pos, radius) {
    let bestSector = null;
    let bestDistSq = Infinity;

    for (const sDef of WALKABLE_SECTORS) {
      const cx = THREE.MathUtils.clamp(pos.x, sDef.minX + radius, sDef.maxX - radius);
      const cz = THREE.MathUtils.clamp(pos.z, sDef.minZ + radius, sDef.maxZ - radius);
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq === 0) {
        bestSector = sDef;
        break;
      }
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestSector = sDef;
      }
    }

    if (bestSector) {
      pos.x = THREE.MathUtils.clamp(pos.x, bestSector.minX + radius, bestSector.maxX - radius);
      pos.z = THREE.MathUtils.clamp(pos.z, bestSector.minZ + radius, bestSector.maxZ - radius);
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
        if (box.max.y < 1.5) continue;
        if (sx >= box.min.x && sx <= box.max.x && sz >= box.min.z && sz <= box.max.z) {
          return false;
        }
      }
    }
    return true;
  }

  clampCameraPosition(lookAtPos, camPos) {
    const minFloor = this.getGroundHeight(camPos.x, camPos.z) + 0.6;
    if (camPos.y < minFloor) camPos.y = minFloor;
  }

  update(delta, elapsed) {
    this.magicGate?.update(delta, elapsed);

    for (const mixer of this._mechMixers) {
      mixer.update(delta);
    }

    if (this._throneAuraRing) {
      this._throneAuraRing.rotation.z += delta * 0.28;
    }

    if (this._victorySealRevealed && this._victorySealGroup) {
      this._victorySealGroup.rotation.y += delta * 0.85;
    }

    for (let i = 0; i < this._brazierFlames.length; i++) {
      const f = this._brazierFlames[i];
      const s = 0.86 + Math.sin(elapsed * 8.0 + i * 1.7) * 0.16;
      f.scale.set(s, 0.85 + s * 0.25, s);
    }

    if (this._embers && this._emberSpeeds) {
      const attr = this._embers.geometry.getAttribute('position');
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) + this._emberSpeeds[i] * delta;
        if (y > 15.0) y = 0.5;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
  }

  dispose() {
    if (!this._isBuilt) return;
    this._isBuilt = false;

    this.magicGate?.dispose?.();
    this.magicGate = null;

    this._batcher.dispose();

    for (const mixer of this._mechMixers) {
      mixer.stopAllAction();
    }
    this._mechMixers = [];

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
    this._brazierFlames = [];
    this._embers = null;
    this._victorySealGroup = null;
    this._throneAuraRing = null;
    this.scene.fog = null;
    this.scene.background = null;
  }
}
