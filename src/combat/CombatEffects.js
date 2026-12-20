import * as THREE from 'three';

/**
 * Generates a soft radial glow texture for lightweight hit impact particles.
 * @returns {THREE.CanvasTexture}
 */
function createSparkTexture() {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.4, 'rgba(165, 180, 252, 0.85)');
  grad.addColorStop(1, 'rgba(59, 130, 246, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Manages lightweight combat VFX: sword slash arcs, hit impact particles,
 * enemy defeat shockwaves, and floating screen-projected damage numbers.
 */
export class CombatEffects {
  /**
   * @param {object} options
   * @param {THREE.Scene} options.scene
   * @param {THREE.PerspectiveCamera} options.camera
   * @param {HTMLElement | null} options.damageLayer
   */
  constructor({ scene, camera, damageLayer = null }) {
    this.scene = scene;
    this.camera = camera;
    this.damageLayer = damageLayer;

    this._slashes = [];
    this._bursts = [];
    this._shockwaves = [];
    this._lightningBolts = [];
    this._popups = [];

    this._sparkTexture = createSparkTexture();
    this._slashGeo = new THREE.RingGeometry(1.15, 2.05, 24, 1, -Math.PI * 0.42, Math.PI * 0.84);
    this._shockGeo = new THREE.RingGeometry(0.4, 0.65, 28);
    this._flashGeo = new THREE.SphereGeometry(0.24, 10, 8);
    this._projectedVec = new THREE.Vector3();
    this._disposed = false;
  }

  /**
   * Spawn brief glowing hand-cast burst when launching Arcane Bolt or Lightning Spear.
   * @param {{ position: THREE.Vector3, kind: string }} params
   */
  spawnCastFlash({ position, kind = 'arcane_bolt' }) {
    if (this._disposed) return;
    const isSpear = kind === 'lightning_spear';
    const colorHex = isSpear ? 0x38bdf8 : 0xc084fc;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this._flashGeo, mat);
    mesh.position.copy(position);
    mesh.scale.setScalar(isSpear ? 1.5 : 0.95);
    this.scene.add(mesh);

    this._shockwaves.push({
      mesh,
      material: mat,
      age: 0,
      duration: 0.16,
      targetScale: isSpear ? 2.4 : 1.5,
      isSphereFlash: true,
    });
  }

  /**
   * Spawn Thunder Burst sky-to-ground lightning bolts, expanding ground impact ring, and sparks.
   * Scales bolt density and particle energy with Mage evolution stage (1-5).
   * @param {{ position: { x: number, y: number, z: number }, radius: number, magicStage?: number }} params
   */
  spawnThunderBurst({ position, radius = 6.2, magicStage = 1 }) {
    if (this._disposed) return;
    const particleCount = 30 + (magicStage - 1) * 6;
    this.spawnHitParticles({ x: position.x, y: position.y + 0.6, z: position.z }, 0x38bdf8, particleCount);
    this.spawnHitParticles({ x: position.x, y: position.y + 1.2, z: position.z }, 0xc084fc, 18 + (magicStage - 1) * 4);

    // Ground AoE shockwave ring scaled cleanly to Thunder Burst radius
    const ringMat = new THREE.MeshBasicMaterial({
      color: magicStage >= 3 ? 0xc084fc : 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this._shockGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(position.x, position.y + 0.12, position.z);
    this.scene.add(ringMesh);
    this._shockwaves.push({
      mesh: ringMesh,
      material: ringMat,
      age: 0,
      duration: 0.45,
      targetScale: radius / 0.62,
    });

    // Jagged sky lightning arcs (4 bolts at Stage 1, scaling up to 7 bolts at Stage 4-5)
    const boltCount = Math.min(7, 4 + Math.max(0, magicStage - 1));
    for (let b = 0; b < boltCount; b++) {
      const offsetR = b === 0 ? 0 : radius * (0.38 + (b % 2) * 0.2);
      const offsetA = (b / Math.max(1, boltCount - 1)) * Math.PI * 2 + Math.random() * 0.5;
      const bx = position.x + Math.cos(offsetA) * offsetR;
      const bz = position.z + Math.sin(offsetA) * offsetR;

      const pts = [];
      const segments = 7;
      for (let s = 0; s <= segments; s++) {
        const frac = s / segments;
        const y = position.y + (1 - frac) * 11.5;
        const jitter = s === 0 || s === segments ? 0 : 0.65;
        pts.push(
          new THREE.Vector3(
            bx + (Math.random() - 0.5) * jitter,
            y,
            bz + (Math.random() - 0.5) * jitter
          )
        );
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({
        color: b % 2 === 0 ? 0xe0f2fe : 0xa855f7,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Line(lineGeo, lineMat);
      this.scene.add(line);
      this._lightningBolts.push({
        line,
        geometry: lineGeo,
        material: lineMat,
        age: 0,
        duration: 0.34,
      });
    }
  }

  /**
   * Spawn an anime-styled glowing sword slash crescent in front of the attacker.
   * Color & scale intensify across Runeblade Evolution Stages 1-5.
   * @param {{ position: THREE.Vector3, yaw: number, comboStep: number, swordStage?: number }} params
   */
  spawnSlashArc({ position, yaw, comboStep, swordStage = 1 }) {
    if (this._disposed) return;
    const isFinisher = comboStep === 3;
    const stageColorMap = [0x60a5fa, 0x38bdf8, 0xc084fc, 0x818cf8, 0xe879f9];
    const baseColor = stageColorMap[Math.max(0, Math.min(4, swordStage - 1))];
    const color = comboStep === 2 ? 0xc084fc : baseColor;

    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const mesh = new THREE.Mesh(this._slashGeo, mat);
    const pivot = new THREE.Group();
    pivot.position.set(position.x, position.y + 1.05, position.z);
    pivot.rotation.y = yaw - Math.PI / 2;

    const stageScale = 1 + Math.max(0, swordStage - 1) * 0.06;
    mesh.rotation.x = Math.PI / 2;
    if (comboStep === 1) {
      mesh.rotation.y = 0.15;
      mesh.scale.setScalar(stageScale);
    } else if (comboStep === 2) {
      mesh.rotation.y = -0.35;
      mesh.scale.set(1.05 * stageScale, -1.05 * stageScale, 1.05 * stageScale);
    } else {
      mesh.rotation.y = 0.05;
      mesh.scale.setScalar(1.25 * stageScale);
    }

    pivot.add(mesh);
    this.scene.add(pivot);

    this._slashes.push({
      pivot,
      mesh,
      material: mat,
      age: 0,
      duration: isFinisher ? 0.28 : 0.2,
      spinDir: comboStep === 2 ? -1 : 1,
    });
  }

  /**
   * Spawn radial impact spark particles at a hit coordinate.
   * @param {{ x: number, y: number, z: number }} position
   * @param {number} [colorHex]
   * @param {number} [count]
   */
  spawnHitParticles(position, colorHex = 0x60a5fa, count = 16) {
    if (this._disposed) return;
    const positions = new Float32Array(count * 3);
    const velocities = [];

    for (let i = 0; i < count; i++) {
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y;
      positions[i * 3 + 2] = position.z;

      const theta = Math.random() * Math.PI * 2;
      const up = 1.5 + Math.random() * 3.5;
      const speed = 2.5 + Math.random() * 4.5;
      velocities.push(new THREE.Vector3(Math.cos(theta) * speed, up, Math.sin(theta) * speed));
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const material = new THREE.PointsMaterial({
      color: colorHex,
      size: 0.34,
      map: this._sparkTexture,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geometry, material);
    this.scene.add(points);

    this._bursts.push({
      points,
      geometry,
      material,
      velocities,
      age: 0,
      duration: 0.42,
    });
  }

  /**
   * Spawn an expanding void-blue/violet shockwave on enemy defeat.
   * @param {{ x: number, y: number, z: number }} position
   */
  spawnDefeatEffect(position) {
    if (this._disposed) return;
    this.spawnHitParticles({ x: position.x, y: position.y + 1.0, z: position.z }, 0xc084fc, 28);

    const mat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this._shockGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(position.x, position.y + 0.15, position.z);
    this.scene.add(mesh);

    this._shockwaves.push({
      mesh,
      material: mat,
      age: 0,
      duration: 0.55,
    });
  }

  /**
   * Spawn a floating screen-space damage number or dodge indicator.
   * @param {object} params
   * @param {{ x: number, y: number, z: number }} params.worldPosition
   * @param {string} params.text
   * @param {'playerHit' | 'enemyHit' | 'strongHit' | 'dodge'} params.kind
   */
  spawnDamageNumber({ worldPosition, text, kind }) {
    if (this._disposed || !this.damageLayer) return;

    const el = document.createElement('div');
    el.className = `damage-popup damage-popup--${kind}`;
    el.textContent = text;
    this.damageLayer.appendChild(el);

    this._popups.push({
      el,
      worldPos: new THREE.Vector3(
        worldPosition.x + (Math.random() - 0.5) * 0.4,
        worldPosition.y + 1.4,
        worldPosition.z + (Math.random() - 0.5) * 0.4
      ),
      age: 0,
      duration: 0.8,
    });
  }

  /**
   * Advance active slash arcs, particle bursts, shockwaves, and damage popups.
   * @param {number} delta
   */
  update(delta) {
    if (this._disposed) return;
    for (let i = this._slashes.length - 1; i >= 0; i--) {
      const s = this._slashes[i];
      s.age += delta;
      const t = Math.min(1, s.age / s.duration);
      s.pivot.rotation.y += delta * 9.5 * s.spinDir;
      s.material.opacity = (1 - t) * 0.92;
      s.mesh.scale.multiplyScalar(1 + delta * 1.4);

      if (t >= 1) {
        this.scene.remove(s.pivot);
        s.material.dispose();
        this._slashes.splice(i, 1);
      }
    }

    for (let i = this._bursts.length - 1; i >= 0; i--) {
      const b = this._bursts[i];
      b.age += delta;
      const t = Math.min(1, b.age / b.duration);
      const attr = b.geometry.attributes.position;

      for (let p = 0; p < b.velocities.length; p++) {
        const v = b.velocities[p];
        v.y -= 14 * delta;
        attr.setXYZ(
          p,
          attr.getX(p) + v.x * delta,
          attr.getY(p) + v.y * delta,
          attr.getZ(p) + v.z * delta
        );
      }
      attr.needsUpdate = true;
      b.material.opacity = 1 - t;

      if (t >= 1) {
        this.scene.remove(b.points);
        b.geometry.dispose();
        b.material.dispose();
        this._bursts.splice(i, 1);
      }
    }

    for (let i = this._shockwaves.length - 1; i >= 0; i--) {
      const sw = this._shockwaves[i];
      sw.age += delta;
      const t = Math.min(1, sw.age / sw.duration);
      const maxS = sw.targetScale || 6.2;
      const scale = 1 + t * Math.max(0.5, maxS - 1);
      sw.mesh.scale.setScalar(scale);
      sw.material.opacity = (1 - t) * 0.92;

      if (t >= 1) {
        this.scene.remove(sw.mesh);
        sw.material.dispose();
        this._shockwaves.splice(i, 1);
      }
    }

    for (let i = this._lightningBolts.length - 1; i >= 0; i--) {
      const bolt = this._lightningBolts[i];
      bolt.age += delta;
      const t = Math.min(1, bolt.age / bolt.duration);
      bolt.material.opacity = 1 - t;
      if (t >= 1) {
        this.scene.remove(bolt.line);
        bolt.geometry.dispose();
        bolt.material.dispose();
        this._lightningBolts.splice(i, 1);
      }
    }

    this._updatePopups(delta);
  }

  _updatePopups(delta) {
    const projected = this._projectedVec;
    const width = window.innerWidth;
    const height = window.innerHeight;

    for (let i = this._popups.length - 1; i >= 0; i--) {
      const popup = this._popups[i];
      popup.age += delta;
      const t = Math.min(1, popup.age / popup.duration);
      popup.worldPos.y += delta * 1.15;

      projected.copy(popup.worldPos).project(this.camera);
      const visible = projected.z < 1 && projected.z > -1;

      if (visible) {
        const x = (projected.x * 0.5 + 0.5) * width;
        const y = (-projected.y * 0.5 + 0.5) * height;
        popup.el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(1 + (1 - t) * 0.15).toFixed(3)})`;
        const nextOpacity = (t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3).toFixed(2);
        if (popup.lastOpacity !== nextOpacity) {
          popup.el.style.opacity = nextOpacity;
          popup.lastOpacity = nextOpacity;
        }
      } else if (popup.lastOpacity !== '0') {
        popup.el.style.opacity = '0';
        popup.lastOpacity = '0';
      }

      if (t >= 1) {
        popup.el.remove();
        this._popups.splice(i, 1);
      }
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    for (const s of this._slashes) {
      this.scene.remove(s.pivot);
      s.material.dispose();
    }
    this._slashes.length = 0;
    for (const b of this._bursts) {
      this.scene.remove(b.points);
      b.geometry.dispose();
      b.material.dispose();
    }
    this._bursts.length = 0;
    for (const sw of this._shockwaves) {
      this.scene.remove(sw.mesh);
      sw.material.dispose();
    }
    this._shockwaves.length = 0;
    for (const bolt of this._lightningBolts) {
      this.scene.remove(bolt.line);
      bolt.geometry.dispose();
      bolt.material.dispose();
    }
    this._lightningBolts.length = 0;
    for (const popup of this._popups) {
      popup.el.remove();
    }
    this._popups.length = 0;
    this._slashGeo?.dispose();
    this._shockGeo?.dispose();
    this._flashGeo?.dispose();
    this._sparkTexture?.dispose();
    this._slashGeo = null;
    this._shockGeo = null;
    this._flashGeo = null;
    this._sparkTexture = null;
  }
}
