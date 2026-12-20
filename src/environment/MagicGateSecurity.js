import * as THREE from 'three';

/**
 * Authoritative exclusion zone around the Magic Gate restricted lockdown perimeter.
 * Static crowds and fleeing animated civilians must never spawn inside or cross this zone.
 */
export const MAGIC_GATE_RESTRICTED_ZONE = Object.freeze({
  minX: -27.5,
  maxX: -14.2,
  minZ: -7.5,
  maxZ: 7.5,
});

/**
 * Returns true if world (x, z) falls within the Magic Gate restricted civilian exclusion zone.
 */
export function isInsideMagicGateRestrictedZone(x, z) {
  return (
    x >= MAGIC_GATE_RESTRICTED_ZONE.minX &&
    x <= MAGIC_GATE_RESTRICTED_ZONE.maxX &&
    z >= MAGIC_GATE_RESTRICTED_ZONE.minZ &&
    z <= MAGIC_GATE_RESTRICTED_ZONE.maxZ
  );
}

/**
 * Create a high-contrast hazard warning sign CanvasTexture for the security perimeter.
 */
function createWarningSignTexture(headline, subline) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Dark metallic plaque background
  ctx.fillStyle = '#111521';
  ctx.fillRect(0, 0, 512, 256);

  // Yellow & black hazard border stripes
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 512, 24);
  ctx.fillRect(0, 232, 512, 24);
  ctx.fillStyle = '#090b10';
  for (let sx = -24; sx < 540; sx += 36) {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx + 18, 0);
    ctx.lineTo(sx + 6, 24);
    ctx.lineTo(sx - 12, 24);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(sx, 232);
    ctx.lineTo(sx + 18, 232);
    ctx.lineTo(sx + 6, 256);
    ctx.lineTo(sx - 12, 256);
    ctx.closePath();
    ctx.fill();
  }

  // Red restriction banner
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(24, 42, 464, 56);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(headline, 256, 70);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
  ctx.fillText(subline, 256, 146);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 18px "Segoe UI", Arial, sans-serif';
  ctx.fillText('AUTHORIZED HUNTERS ONLY', 256, 194);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Create striped yellow/black warning tape texture.
 */
function createHazardTapeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 256, 32);
  ctx.fillStyle = '#111827';
  for (let x = -32; x < 280; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 16, 0);
    ctx.lineTo(x + 4, 32);
    ctx.lineTo(x - 12, 32);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(8, 1);
  return tex;
}

/**
 * Builds a realistic tactical lockdown perimeter (barricades, hazard tape, warning signs,
 * cones, and subtle beacons) around the untouched Magic Gate at (-21, -0.15, 0),
 * leaving a clear 3.2m Hero & companion access gap on the East road approach.
 */
export class MagicGateSecurity {
  /**
   * @param {object} options
   * @param {THREE.Scene} options.scene
   * @param {(box: THREE.Box3) => void} options.registerCollider
   */
  constructor({ scene, registerCollider }) {
    this.scene = scene;
    this.registerCollider = registerCollider;

    this.root = new THREE.Group();
    this.root.name = 'MagicGateSecurityPerimeter';
    this.scene.add(this.root);

    this._beaconMeshes = [];
    this._disposables = [];
    this._textures = [];
  }

  build() {
    const roadY = -0.15;

    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0x3b4252,
      roughness: 0.9,
      metalness: 0.08,
    });
    const metalFrameMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.55,
      metalness: 0.65,
    });
    const coneMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.55,
      metalness: 0.05,
    });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 1.8,
      roughness: 0.25,
    });

    const tapeTex = createHazardTapeTexture();
    const signTex = createWarningSignTexture('RESTRICTED AREA', 'MAGIC GATE LOCKDOWN — DO NOT CROSS');
    this._textures.push(tapeTex, signTex);

    const tapeMat = new THREE.MeshStandardMaterial({
      map: tapeTex,
      roughness: 0.55,
      side: THREE.DoubleSide,
    });
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.5,
      metalness: 0.15,
    });

    this._disposables.push(concreteMat, metalFrameMat, coneMat, beaconMat, tapeMat, signMat);

    // 1. Concrete jersey barricades around Gate [-26.2..-16.5] x [-5.4..+5.4] with East Hero entry at z in [-1.6, 1.6]
    const barrierGeo = new THREE.BoxGeometry(2.1, 0.85, 0.52);
    const barPlacements = [
      // North side (z = -5.4)
      { x: -25.0, z: -5.4, rotY: 0 },
      { x: -22.6, z: -5.4, rotY: 0 },
      { x: -20.2, z: -5.4, rotY: 0 },
      { x: -17.8, z: -5.4, rotY: 0 },
      // South side (z = +5.4)
      { x: -25.0, z: 5.4, rotY: 0 },
      { x: -22.6, z: 5.4, rotY: 0 },
      { x: -20.2, z: 5.4, rotY: 0 },
      { x: -17.8, z: 5.4, rotY: 0 },
      // West rear cordon (x = -26.2)
      { x: -26.2, z: -3.6, rotY: Math.PI / 2 },
      { x: -26.2, z: -1.2, rotY: Math.PI / 2 },
      { x: -26.2, z: 1.2, rotY: Math.PI / 2 },
      { x: -26.2, z: 3.6, rotY: Math.PI / 2 },
      // East front cordon flanking the 3.2m Hero checkpoint opening (z in [-1.6, 1.6] stays open!)
      { x: -16.5, z: -4.2, rotY: Math.PI / 2 },
      { x: -16.5, z: -2.55, rotY: Math.PI / 2 },
      { x: -16.5, z: 2.55, rotY: Math.PI / 2 },
      { x: -16.5, z: 4.2, rotY: Math.PI / 2 },
    ];

    const barriers = new THREE.InstancedMesh(barrierGeo, concreteMat, barPlacements.length);
    barriers.castShadow = true;
    barriers.receiveShadow = true;

    const dummy = new THREE.Object3D();
    barPlacements.forEach((b, idx) => {
      dummy.position.set(b.x, roadY + 0.425, b.z);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      barriers.setMatrixAt(idx, dummy.matrix);
    });
    barriers.instanceMatrix.needsUpdate = true;
    this.root.add(barriers);
    this._disposables.push(barrierGeo);

    // Register contiguous perimeter collision boxes (leaving central Hero gate opening z in [-1.6, 1.6] open)
    this.registerCollider?.(new THREE.Box3(new THREE.Vector3(-26.5, -0.2, -5.75), new THREE.Vector3(-16.2, 1.4, -5.05)));
    this.registerCollider?.(new THREE.Box3(new THREE.Vector3(-26.5, -0.2, 5.05), new THREE.Vector3(-16.2, 1.4, 5.75)));
    this.registerCollider?.(new THREE.Box3(new THREE.Vector3(-26.6, -0.2, -5.75), new THREE.Vector3(-25.8, 1.4, 5.75)));
    this.registerCollider?.(new THREE.Box3(new THREE.Vector3(-16.85, -0.2, -5.5), new THREE.Vector3(-16.15, 1.4, -1.75)));
    this.registerCollider?.(new THREE.Box3(new THREE.Vector3(-16.85, -0.2, 1.75), new THREE.Vector3(-16.15, 1.4, 5.5)));

    // 2. Stanchion posts & warning tape ribbons
    const postGeo = new THREE.CylinderGeometry(0.045, 0.055, 1.05, 8);
    const postCoords = [
      [-16.4, -5.4],
      [-16.4, -1.72],
      [-16.4, 1.72],
      [-16.4, 5.4],
      [-21.4, -5.4],
      [-21.4, 5.4],
      [-26.2, -5.4],
      [-26.2, 5.4],
    ];
    const posts = new THREE.InstancedMesh(postGeo, metalFrameMat, postCoords.length);
    postCoords.forEach(([px, pz], idx) => {
      dummy.position.set(px, roadY + 0.525, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      posts.setMatrixAt(idx, dummy.matrix);
    });
    posts.instanceMatrix.needsUpdate = true;
    this.root.add(posts);
    this._disposables.push(postGeo);

    const addTapeSpan = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const tapeGeo = new THREE.PlaneGeometry(len, 0.11);
      const mesh = new THREE.Mesh(tapeGeo, tapeMat);
      mesh.position.set((x1 + x2) * 0.5, roadY + 0.92, (z1 + z2) * 0.5);
      mesh.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      this.root.add(mesh);
      this._disposables.push(tapeGeo);
    };

    addTapeSpan(-26.2, -5.4, -16.4, -5.4);
    addTapeSpan(-26.2, 5.4, -16.4, 5.4);
    addTapeSpan(-26.2, -5.4, -26.2, 5.4);
    addTapeSpan(-16.4, -5.4, -16.4, -1.72);
    addTapeSpan(-16.4, 1.72, -16.4, 5.4);

    // 3. Tactical orange cones & low-key corner security beacon lamps
    const coneGeo = new THREE.ConeGeometry(0.18, 0.52, 10);
    const coneCoords = [
      [-15.6, -1.85],
      [-15.6, 1.85],
      [-15.9, -5.4],
      [-15.9, 5.4],
      [-21.2, -5.7],
      [-21.2, 5.7],
    ];
    const cones = new THREE.InstancedMesh(coneGeo, coneMat, coneCoords.length);
    cones.castShadow = true;
    coneCoords.forEach(([cx, cz], idx) => {
      dummy.position.set(cx, roadY + 0.26, cz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cones.setMatrixAt(idx, dummy.matrix);
    });
    cones.instanceMatrix.needsUpdate = true;
    this.root.add(cones);
    this._disposables.push(coneGeo);

    const beaconGeo = new THREE.SphereGeometry(0.085, 10, 8);
    this._disposables.push(beaconGeo);
    for (const [bx, bz] of [
      [-16.4, -1.72],
      [-16.4, 1.72],
      [-16.4, -5.4],
      [-16.4, 5.4],
    ]) {
      const lamp = new THREE.Mesh(beaconGeo, beaconMat);
      lamp.position.set(bx, roadY + 1.09, bz);
      this.root.add(lamp);
      this._beaconMeshes.push(lamp);
    }

    // 4. Two prominent Restricted Area placards flanking the Hero entry corridor facing East
    const signGeo = new THREE.BoxGeometry(1.45, 0.72, 0.06);
    this._disposables.push(signGeo);
    for (const sz of [-2.85, 2.85]) {
      const sign = new THREE.Mesh(signGeo, [
        metalFrameMat,
        metalFrameMat,
        metalFrameMat,
        metalFrameMat,
        signMat,
        metalFrameMat,
      ]);
      // Rotate so front (+Z) placard faces East (+X) toward arriving Hero/crowd
      sign.rotation.y = Math.PI / 2;
      sign.position.set(-16.1, roadY + 1.18, sz);
      this.root.add(sign);
    }

    this._beaconMat = beaconMat;
  }

  update(elapsed) {
    if (this._beaconMat) {
      const pulse = 0.9 + Math.max(0, Math.sin(elapsed * 5.2)) * 1.4;
      this._beaconMat.emissiveIntensity = pulse;
    }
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
