import * as THREE from 'three';

export const EXPANDED_WORLD_LIMIT = 74;

/**
 * Axis-aligned curb/road centers along +/-48m and +/-84m extensions.
 * Fits Downtown City MegaKit 18m intersections (48 - 9 = 39) flush against existing +/-12..36 street tiles.
 */
const AVENUE_CENTERS = [-48, 0, 48];
const OUTER_INTERSECTION_COORDS = [
  [-48, 0],
  [48, 0],
  [0, -48],
  [0, 48],
  [-48, -48],
  [48, -48],
  [-48, 48],
  [48, 48],
];

const SEGMENT_OFFSETS_BETWEEN_MAIN_AND_RING = [12, 18, 24, 30, 36];
const SEGMENT_OFFSETS_OUTER_EXTENSION = [60, 66, 72, 78, 84];

/**
 * Check whether an (x, z) world coordinate falls on lowered asphalt roadway (y = -0.15)
 * or raised sidewalk / block / pocket park ground (y = 0.0).
 * Matches all inner and expanded 4-lane roads and 18m intersections accurately.
 */
export function isExpandedRoadSurface(x, z) {
  for (const c of AVENUE_CENTERS) {
    if (Math.abs(x - c) < 5.95 || Math.abs(z - c) < 5.95) {
      return true;
    }
  }

  for (const [ix, iz] of OUTER_INTERSECTION_COORDS) {
    if (Math.abs(x - ix) < 8.95 && Math.abs(z - iz) < 8.95) {
      return true;
    }
  }

  if (Math.abs(x) < 8.95 && Math.abs(z) < 8.95) {
    return true;
  }

  return false;
}

/**
 * Create a lightweight repeatable architectural facade texture with glowing dusk windows.
 */
function createFacadeTexture({ wallHex, bandHex, litHex, cols = 4, rows = 6, accentColor = '#a78bfa' }) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Horizontal architectural floor bands
  const rowH = canvas.height / rows;
  const colW = canvas.width / cols;
  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = bandHex;
    ctx.fillRect(0, r * rowH, canvas.width, 6);

    for (let c = 0; c < cols; c++) {
      const wx = c * colW + 10;
      const wy = r * rowH + 14;
      const ww = colW - 20;
      const wh = rowH - 24;

      // Dark window recess
      ctx.fillStyle = '#090d1c';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      // Deterministic lit / unlit window mix
      const seed = (r * 7 + c * 13) % 11;
      if (seed < 4) {
        ctx.fillStyle = litHex;
        ctx.fillRect(wx, wy, ww, wh);
      } else if (seed === 5) {
        ctx.fillStyle = accentColor;
        ctx.globalAlpha = 0.68;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#162038';
        ctx.fillRect(wx, wy, ww, wh);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Create subtle dark slate urban turf texture for city pocket parks & lawns.
 */
function createParkTurfTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1b2b27';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 650; i++) {
    const px = (i * 73) % 256;
    const py = (i * 137) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(52, 84, 70, 0.35)' : 'rgba(18, 32, 28, 0.35)';
    ctx.fillRect(px, py, 3, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

/**
 * Builds the continuous expanded city road network, sidewalks, pocket parks,
 * unique outer-district buildings, distant skyline silhouettes, and horizon hills.
 */
export class CityExpansion {
  /**
   * @param {object} options
   * @param {THREE.Scene} options.scene
   * @param {import('../engine/AssetLoader.js').AssetLoader} options.assetLoader
   * @param {Record<string, THREE.Object3D>} options.cityTemplates
   * @param {(box: THREE.Box3) => void} options.registerCollider
   */
  constructor({ scene, assetLoader, cityTemplates, registerCollider }) {
    this.scene = scene;
    this.assetLoader = assetLoader;
    this.cityTemplates = cityTemplates;
    this.registerCollider = registerCollider;

    this.root = new THREE.Group();
    this.root.name = 'CityExpansionGroup';
    this.scene.add(this.root);

    this._disposables = [];
    this._textures = [];
  }

  build() {
    this._buildExtendedGroundAndHorizonHills();
    this._buildConnectedRoadNetwork();
    this._buildOuterSidewalkBlocks();
    this._buildPocketParkLawns();
    this._buildUniqueExpandedBuildings();
    this._buildDistantSkylineTowers();
  }

  _trackMesh(geometry, material) {
    if (geometry) this._disposables.push(geometry);
    if (material) this._disposables.push(material);
  }

  _buildExtendedGroundAndHorizonHills() {
    // Seamless dark asphalt / urban under-deck well beyond walkable edges
    const baseGeo = new THREE.PlaneGeometry(640, 640);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x161b2a,
      roughness: 0.94,
      metalness: 0.04,
    });
    const baseGround = new THREE.Mesh(baseGeo, baseMat);
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.y = -0.185;
    baseGround.receiveShadow = true;
    this.root.add(baseGround);
    this._trackMesh(baseGeo, baseMat);

    // Sculpted distant mountain/hill ring (r = 128m to 285m) hiding any terrain cutoff
    const radialSegs = 64;
    const ringSegs = 12;
    const innerR = 126;
    const outerR = 290;
    const hillGeo = new THREE.RingGeometry(innerR, outerR, radialSegs, ringSegs);
    hillGeo.rotateX(-Math.PI / 2);

    const pos = hillGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      const t = THREE.MathUtils.clamp((r - innerR) / (outerR - innerR), 0, 1);
      const angle = Math.atan2(z, x);

      // Keep main cardinal roads (-48, 0, +48 lanes look-through) lower in center valley while rising around flanks
      const ridgeWave =
        Math.sin(angle * 5.0 + 0.6) * 0.45 +
        Math.cos(angle * 9.0 - 1.1) * 0.3 +
        Math.sin(angle * 15.0) * 0.18 +
        1.0;
      const height = Math.pow(t, 1.35) * (14 + ridgeWave * 15);
      pos.setY(i, -0.25 + height);
    }
    hillGeo.computeVertexNormals();

    const hillMat = new THREE.MeshStandardMaterial({
      color: 0x171b2d,
      roughness: 0.96,
      metalness: 0.05,
    });
    const hillMesh = new THREE.Mesh(hillGeo, hillMat);
    hillMesh.receiveShadow = false;
    hillMesh.castShadow = false;
    this.root.add(hillMesh);
    this._trackMesh(hillGeo, hillMat);
  }

  _buildConnectedRoadNetwork() {
    const roadGroup = new THREE.Group();
    roadGroup.name = 'ExpandedRoadNetwork';

    const tIntersection = this.cityTemplates.street4Way;
    const tStreet4Lane = this.cityTemplates.street4Lane;
    if (!tIntersection || !tStreet4Lane) return;

    const placeRoad = (template, x, z, rotY = 0) => {
      const clone = this.assetLoader.instantiate(template, {
        castShadow: false,
        receiveShadow: true,
      });
      clone.position.set(x, 0, z);
      clone.rotation.y = rotY;
      roadGroup.add(clone);
    };

    // 8 new outer intersections forming a complete 3x3 boulevard grid centered around (0, 0)
    for (const [ix, iz] of OUTER_INTERSECTION_COORDS) {
      placeRoad(tIntersection, ix, iz, 0);
    }

    // Fill North-South avenues at x = -48, 0, +48 (Street_4Lane rotated PI/2 runs along Z)
    for (const ax of AVENUE_CENTERS) {
      for (const offset of SEGMENT_OFFSETS_BETWEEN_MAIN_AND_RING) {
        if (ax !== 0) {
          placeRoad(tStreet4Lane, ax, offset, Math.PI / 2);
          placeRoad(tStreet4Lane, ax, -offset, Math.PI / 2);
        }
      }
      for (const offset of SEGMENT_OFFSETS_OUTER_EXTENSION) {
        placeRoad(tStreet4Lane, ax, offset, Math.PI / 2);
        placeRoad(tStreet4Lane, ax, -offset, Math.PI / 2);
      }
    }

    // Fill East-West avenues at z = -48, 0, +48 (unrotated Street_4Lane runs along X)
    for (const az of AVENUE_CENTERS) {
      for (const offset of SEGMENT_OFFSETS_BETWEEN_MAIN_AND_RING) {
        if (az !== 0) {
          placeRoad(tStreet4Lane, offset, az, 0);
          placeRoad(tStreet4Lane, -offset, az, 0);
        }
      }
      for (const offset of SEGMENT_OFFSETS_OUTER_EXTENSION) {
        placeRoad(tStreet4Lane, offset, az, 0);
        placeRoad(tStreet4Lane, -offset, az, 0);
      }
    }

    this.root.add(roadGroup);
  }

  _buildOuterSidewalkBlocks() {
    // Ground sidewalk paving slabs aligned cleanly with inner downtown plazas (y = 0.0)
    // Inner quadrants already occupy [9..39, 9..39] around center; cover outer ring blocks [54..86] and middle extensions
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0x262b3d,
      roughness: 0.88,
      metalness: 0.06,
    });

    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x353d56,
      roughness: 0.82,
      metalness: 0.08,
    });

    const blockBounds = [
      // Outer cardinal blocks bordering +/-48m avenue loops
      [-42, -9, -86, -54],
      [9, 42, -86, -54],
      [-42, -9, 54, 86],
      [9, 42, 54, 86],
      [-86, -54, -42, -9],
      [-86, -54, 9, 42],
      [54, 86, -42, -9],
      [54, 86, 9, 42],
      // Four outer corner superblocks
      [-86, -54, -86, -54],
      [54, 86, -86, -54],
      [-86, -54, 54, 86],
      [54, 86, 54, 86],
      // Fill sidewalk strips bridging inner [9..39] up to [-42, 42] curb edges at +/-42
      [-42, -39, -39, -9],
      [-42, -39, 9, 39],
      [39, 42, -39, -9],
      [39, 42, 9, 39],
      [-39, -9, -42, -39],
      [9, 39, -42, -39],
      [-39, -9, 39, 42],
      [9, 39, 39, 42],
    ];

    const unitBoxGeo = new THREE.BoxGeometry(1, 0.16, 1);
    const slabs = new THREE.InstancedMesh(unitBoxGeo, slabMat, blockBounds.length);
    slabs.receiveShadow = true;
    slabs.castShadow = false;

    const dummy = new THREE.Object3D();
    blockBounds.forEach(([minX, maxX, minZ, maxZ], idx) => {
      const w = maxX - minX;
      const d = maxZ - minZ;
      dummy.position.set((minX + maxX) * 0.5, -0.08, (minZ + maxZ) * 0.5);
      dummy.scale.set(w, 1, d);
      dummy.updateMatrix();
      slabs.setMatrixAt(idx, dummy.matrix);
    });
    slabs.instanceMatrix.needsUpdate = true;
    this.root.add(slabs);

    // Low concrete park/block trim curbs on main outer corners
    const trimGeo = new THREE.BoxGeometry(1, 0.08, 1);
    const trims = new THREE.InstancedMesh(trimGeo, curbMat, 8);
    trims.receiveShadow = true;
    const cornerPads = [
      [-55, -10],
      [55, -10],
      [-55, 10],
      [55, 10],
      [-10, -55],
      [10, -55],
      [-10, 55],
      [10, 55],
    ];
    cornerPads.forEach(([cx, cz], idx) => {
      dummy.position.set(cx, 0.04, cz);
      dummy.scale.set(1.6, 1, 1.6);
      dummy.updateMatrix();
      trims.setMatrixAt(idx, dummy.matrix);
    });
    trims.instanceMatrix.needsUpdate = true;
    this.root.add(trims);

    this._trackMesh(unitBoxGeo, slabMat);
    this._trackMesh(trimGeo, curbMat);
  }

  _buildPocketParkLawns() {
    const turfTex = createParkTurfTexture();
    this._textures.push(turfTex);

    const lawnMat = new THREE.MeshStandardMaterial({
      map: turfTex,
      roughness: 0.95,
      metalness: 0.0,
    });
    const borderMat = new THREE.MeshStandardMaterial({
      color: 0x3b4259,
      roughness: 0.85,
      metalness: 0.1,
    });

    const parks = [
      { cx: -30.5, cz: -30.5, w: 12.5, d: 12.5 }, // NW Pocket Park behind Building_Large_2
      { cx: 31.5, cz: -29.5, w: 12.0, d: 13.5 },  // NE Promenade Lawn beside Building_Medium
      { cx: -30.0, cz: 30.0, w: 13.0, d: 12.5 },  // SW Memorial Park behind Building_Small
      { cx: 66.0, cz: 25.0, w: 14.0, d: 20.0 },   // Outer East Park
      { cx: -25.0, cz: 66.0, w: 18.0, d: 14.0 },  // Outer South Park
    ];

    const boxGeo = new THREE.BoxGeometry(1, 0.04, 1);
    const frameGeo = new THREE.BoxGeometry(1, 0.1, 1);
    const lawns = new THREE.InstancedMesh(boxGeo, lawnMat, parks.length);
    const borders = new THREE.InstancedMesh(frameGeo, borderMat, parks.length);
    lawns.receiveShadow = true;
    borders.receiveShadow = true;

    const dummy = new THREE.Object3D();
    parks.forEach((p, idx) => {
      dummy.position.set(p.cx, 0.02, p.cz);
      dummy.scale.set(p.w, 1, p.d);
      dummy.updateMatrix();
      lawns.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.cx, 0.015, p.cz);
      dummy.scale.set(p.w + 0.55, 1, p.d + 0.55);
      dummy.updateMatrix();
      borders.setMatrixAt(idx, dummy.matrix);
    });
    lawns.instanceMatrix.needsUpdate = true;
    borders.instanceMatrix.needsUpdate = true;

    this.root.add(borders, lawns);
    this._trackMesh(boxGeo, lawnMat);
    this._trackMesh(frameGeo, borderMat);
  }

  _buildUniqueExpandedBuildings() {
    // 4 architectural facade themes distinct from the 3 downtown buildings (no cloned landmarks)
    const brickTex = createFacadeTexture({
      wallHex: '#332934',
      bandHex: '#231c26',
      litHex: '#f5b876',
      cols: 4,
      rows: 5,
      accentColor: '#c084fc',
    });
    const steelTex = createFacadeTexture({
      wallHex: '#222b3e',
      bandHex: '#151c2a',
      litHex: '#93c5fd',
      cols: 5,
      rows: 8,
      accentColor: '#a855f7',
    });
    const slateTex = createFacadeTexture({
      wallHex: '#2a2e3b',
      bandHex: '#1d202b',
      litHex: '#fde68a',
      cols: 3,
      rows: 4,
      accentColor: '#818cf8',
    });
    this._textures.push(brickTex, steelTex, slateTex);

    const brickMat = new THREE.MeshStandardMaterial({
      map: brickTex,
      roughness: 0.78,
      metalness: 0.12,
      emissive: new THREE.Color(0x281e30),
      emissiveMap: brickTex,
      emissiveIntensity: 0.48,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      map: steelTex,
      roughness: 0.52,
      metalness: 0.34,
      emissive: new THREE.Color(0x26294a),
      emissiveMap: steelTex,
      emissiveIntensity: 0.58,
    });
    const slateMat = new THREE.MeshStandardMaterial({
      map: slateTex,
      roughness: 0.72,
      metalness: 0.18,
      emissive: new THREE.Color(0x2b2436),
      emissiveMap: slateTex,
      emissiveIntensity: 0.45,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x161924,
      roughness: 0.85,
      metalness: 0.25,
    });

    this._disposables.push(brickMat, steelMat, slateMat, trimMat);

    // Distinct architectural compositions in outer & mid blocks (every one with collider registered)
    const specs = [
      // Inner/mid-block varied commercial pavilion NE & SW
      { x: 18.0, z: -30.5, w: 9.5, d: 8.5, h: 10.5, mat: slateMat, crown: true, stepped: false },
      { x: -13.0, z: 31.0, w: 8.2, d: 8.8, h: 9.2, mat: brickMat, crown: true, stepped: false },
      // Outer North District (z = -64..-72)
      { x: -24.0, z: -66.0, w: 14.5, d: 13.0, h: 22.0, mat: steelMat, crown: true, stepped: true },
      { x: 25.0, z: -66.0, w: 15.0, d: 13.5, h: 17.5, mat: brickMat, crown: true, stepped: false },
      { x: -67.0, z: -66.0, w: 16.0, d: 14.0, h: 26.0, mat: steelMat, crown: true, stepped: true },
      { x: 67.0, z: -66.0, w: 14.5, d: 15.0, h: 19.5, mat: slateMat, crown: true, stepped: false },
      // Outer West District (x = -65..-70)
      { x: -66.0, z: -25.0, w: 13.5, d: 14.5, h: 18.0, mat: brickMat, crown: true, stepped: false },
      { x: -66.5, z: 25.0, w: 14.0, d: 15.5, h: 24.0, mat: steelMat, crown: true, stepped: true },
      // Outer East District (x = 65..70)
      { x: 67.0, z: -25.0, w: 14.0, d: 15.0, h: 21.0, mat: steelMat, crown: true, stepped: true },
      // Outer South District (z = 65..70)
      { x: 25.5, z: 66.5, w: 15.0, d: 13.5, h: 20.5, mat: brickMat, crown: true, stepped: false },
      { x: -67.0, z: 66.5, w: 15.5, d: 14.5, h: 18.5, mat: slateMat, crown: true, stepped: false },
      { x: 67.5, z: 66.5, w: 16.0, d: 15.0, h: 27.0, mat: steelMat, crown: true, stepped: true },
    ];

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    this._disposables.push(unitBox);

    const bldgGroup = new THREE.Group();
    bldgGroup.name = 'ExpandedDistrictBuildings';

    for (const spec of specs) {
      const group = new THREE.Group();
      group.position.set(spec.x, 0, spec.z);

      const main = new THREE.Mesh(unitBox, spec.mat);
      main.scale.set(spec.w, spec.h, spec.d);
      main.position.y = spec.h * 0.5;
      main.castShadow = true;
      main.receiveShadow = true;
      group.add(main);

      // Rooftop cornice lip & utility housing
      if (spec.crown) {
        const cornice = new THREE.Mesh(unitBox, trimMat);
        cornice.scale.set(spec.w + 0.55, 0.55, spec.d + 0.55);
        cornice.position.y = spec.h + 0.275;
        cornice.receiveShadow = true;
        group.add(cornice);
      }

      if (spec.stepped) {
        const upperH = spec.h * 0.34;
        const upper = new THREE.Mesh(unitBox, spec.mat);
        upper.scale.set(spec.w * 0.64, upperH, spec.d * 0.64);
        upper.position.y = spec.h + 0.55 + upperH * 0.5;
        upper.castShadow = true;
        upper.receiveShadow = true;
        group.add(upper);

        const mech = new THREE.Mesh(unitBox, trimMat);
        mech.scale.set(spec.w * 0.26, 1.35, spec.d * 0.26);
        mech.position.y = spec.h + 0.55 + upperH + 0.675;
        group.add(mech);
      }

      bldgGroup.add(group);

      // Register world AABB for collision with players, companions, enemies, civilians
      const box = new THREE.Box3(
        new THREE.Vector3(spec.x - spec.w * 0.5, 0, spec.z - spec.d * 0.5),
        new THREE.Vector3(spec.x + spec.w * 0.5, spec.h, spec.z + spec.d * 0.5)
      );
      this.registerCollider?.(box);
    }

    this.root.add(bldgGroup);
  }

  _buildDistantSkylineTowers() {
    // 44 varied dark skyline silhouette towers surrounding the city (r = 92m..175m)
    const towerTex = createFacadeTexture({
      wallHex: '#151929',
      bandHex: '#101422',
      litHex: '#93c5fd',
      cols: 4,
      rows: 10,
      accentColor: '#c084fc',
    });
    this._textures.push(towerTex);

    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    const towerMat = new THREE.MeshStandardMaterial({
      map: towerTex,
      roughness: 0.82,
      metalness: 0.22,
      emissive: new THREE.Color(0x251d42),
      emissiveMap: towerTex,
      emissiveIntensity: 0.42,
    });

    const towerData = [];
    const rings = [
      { radius: 98, count: 24, minH: 26, maxH: 52 },
      { radius: 138, count: 28, minH: 34, maxH: 74 },
    ];

    for (let rIdx = 0; rIdx < rings.length; rIdx++) {
      const ring = rings[rIdx];
      for (let i = 0; i < ring.count; i++) {
        const angle = (i / ring.count) * Math.PI * 2 + rIdx * 0.14;
        const radJitter = ((i * 37 + rIdx * 19) % 13) - 6;
        const r = ring.radius + radJitter;
        const px = Math.cos(angle) * r;
        const pz = Math.sin(angle) * r;

        // Keep center line of main cardinal roads clear so avenues visually extend deep before skyline bends
        const nearMainAxis =
          Math.abs(px) < 8 || Math.abs(pz) < 8 || Math.abs(Math.abs(px) - 48) < 7 || Math.abs(Math.abs(pz) - 48) < 7;
        if (nearMainAxis && r < 115) continue;

        const w = 10 + ((i * 7 + rIdx * 3) % 9);
        const d = 10 + ((i * 11 + rIdx * 5) % 8);
        const t = ((i * 17 + rIdx * 29) % 100) / 100;
        const h = ring.minH + t * (ring.maxH - ring.minH);

        towerData.push({ px, pz, w, d, h, rotY: angle * 0.5 });
      }
    }

    const inst = new THREE.InstancedMesh(towerGeo, towerMat, towerData.length);
    inst.castShadow = false;
    inst.receiveShadow = false;
    const dummy = new THREE.Object3D();
    towerData.forEach((t, idx) => {
      dummy.position.set(t.px, t.h * 0.5 - 0.2, t.pz);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.w, t.h, t.d);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;

    this.root.add(inst);
    this._trackMesh(towerGeo, towerMat);
  }

  dispose() {
    for (const tex of this._textures) {
      tex?.dispose();
    }
    this._textures = [];

    for (const item of this._disposables) {
      item?.dispose?.();
    }
    this._disposables = [];

    this.scene.remove(this.root);
  }
}
