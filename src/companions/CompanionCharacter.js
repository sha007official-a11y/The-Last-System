import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { applyDarkHoodedStyle } from '../character/applyDarkHoodedStyle.js';
import { PlayerAnimation } from '../player/PlayerAnimation.js';
import { ensureCharacterRuneblade } from '../combat/Runeblade.js';
import { attachPartyMemberVitals } from './CompanionCombatAI.js';
import { attachCombatClassState, CombatRole } from '../data/combatClassCatalog.js';
import { loadFemaleMageSpellClips } from '../assets/mageSpellClips.js';

/**
 * Represents a supporting party companion (e.g. Female_Ranger in Slot 1).
 * Shares vitals, weapon attachment, dark-hood visuals, and compatible 65-bone clips
 * so inactive behavior runs through CompanionCombatAI and direct control stays seamless.
 */
export class CompanionCharacter {
  /**
   * @param {object} options
   * @param {object} options.spec
   * @param {import('../engine/AssetLoader.js').AssetLoader} options.assetLoader
   * @param {{ getGroundHeight: (x: number, z: number) => number, resolveCollision: (pos: THREE.Vector3, radius: number) => void }} options.world
   */
  constructor({ spec, assetLoader, world }) {
    this.spec = spec;
    this._loader = assetLoader;
    this.world = world;

    this.root = new THREE.Group();
    this.root.name = `Companion_${spec.id}`;
    this.root.visible = false;

    this.model = null;
    this.animation = null;
    this.colliderRadius = 0.4;
    this.isPlayerControlled = false;

    attachPartyMemberVitals(this, {
      id: spec.id,
      name: spec.name,
      slotIndex: spec.slotIndex + 1,
      maxHealth: 100,
      formationOffset: spec.formationOffset || { lateral: -1.45, back: 1.85 },
    });
    attachCombatClassState(this, spec.combatRole || CombatRole.RUSHER);

    this._arcaneOrbs = [];

    this._shadowDisc = this._createContactShadow();
    this.root.add(this._shadowDisc);
  }

  /**
   * Load the companion glTF model (reusing AssetLoader texture deduplication) and bind shared clips.
   * @param {Record<string, THREE.AnimationClip>} sharedClips
   * @returns {Promise<CompanionCharacter>}
   */
  async load(sharedClips) {
    const template = await this._loader.loadModel(this.spec.path, { isCityAsset: false });

    this.model = cloneSkinned(template);
    this.model.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      node.frustumCulled = false;
    });

    const uniformScale = this.spec.targetHeightMeters / this.spec.rawHeightMeters;
    this.model.scale.setScalar(uniformScale);
    this.model.position.y = (this.spec.groundOffsetY ?? 0) * uniformScale;

    if (this.spec.darkHooded) {
      applyDarkHoodedStyle(this.model);
    }

    this.root.add(this.model);
    this.root.updateMatrixWorld(true);

    let spellClips = {};
    if (this.combatRole === CombatRole.MAGE) {
      try {
        spellClips = await loadFemaleMageSpellClips(this.model);
      } catch (err) {
        console.warn('Failed to load Female Ranger UAL1 spell clips:', err);
      }
    }

    this.animation = new PlayerAnimation(this.model, { ...sharedClips, ...spellClips });
    if (this.classConfig?.usesWeapon !== false) {
      ensureCharacterRuneblade(this);
    } else {
      this._attachArcaneHandGlows();
    }
    return this;
  }

  _attachArcaneHandGlows() {
    for (const [boneName, colorHex] of [
      ['hand_r', 0x38bdf8],
      ['hand_l', 0xa855f7],
    ]) {
      const hand = this.getBone(boneName);
      if (!hand) continue;
      const geo = new THREE.OctahedronGeometry(0.06, 0);
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const orb = new THREE.Mesh(geo, mat);
      orb.position.set(0, 0.06, 0);
      hand.add(orb);
      this._arcaneOrbs.push({ orb, geo, mat });
    }
  }

  /**
   * Look up a bone/joint node by name on the loaded companion skeleton.
   * @param {string} boneName
   * @returns {THREE.Object3D | null}
   */
  getBone(boneName) {
    if (!this.model) return null;
    return this.model.getObjectByName(boneName) || null;
  }

  /**
   * Toggle Runeblade visibility on this companion.
   * @param {boolean} visible
   */
  setWeaponVisible(visible) {
    if (this.classConfig?.usesWeapon === false) {
      for (const item of this._arcaneOrbs) {
        item.orb.visible = visible;
      }
      return;
    }
    const pivot = ensureCharacterRuneblade(this);
    if (pivot) {
      pivot.visible = visible;
    }
  }

  /**
   * Toggle companion visibility in the active scene.
   * @param {boolean} visible
   */
  setVisible(visible) {
    this.root.visible = visible;
  }

  /**
   * Toggle whether this companion is currently directly controlled by the player.
   * @param {boolean} controlled
   */
  setPlayerControlled(controlled) {
    this.isPlayerControlled = Boolean(controlled);
    if (!controlled && this.animation) {
      this.animation.cancelCombatAnimations(0.12);
    }
  }

  /**
   * Direct controller-driven update used when this companion leads the party.
   * @param {number} delta
   * @param {number} groundY
   * @param {object} [locomotion]
   */
  updateDirect(delta, groundY, locomotion) {
    if (this.animation) {
      this.animation.update(delta, locomotion);
    }
    this._updateShadow(groundY);
  }

  /**
   * Clean up local mesh/mixer resources without touching shared protagonist textures.
   */
  dispose() {
    if (this.animation?.mixer) {
      this.animation.mixer.stopAllAction();
    }
    this._shadowDisc.geometry?.dispose();
    this._shadowDisc.material?.dispose();
    for (const item of this._arcaneOrbs) {
      item.orb.parent?.remove(item.orb);
      item.geo.dispose();
      item.mat.dispose();
    }
    this._arcaneOrbs = [];
    if (this.root.parent) {
      this.root.parent.remove(this.root);
    }
  }

  _updateShadow(groundY) {
    const heightAboveGround = Math.max(0, this.root.position.y - groundY);
    this._shadowDisc.position.y = groundY - this.root.position.y + 0.02;
    const shadowScale = Math.max(0.55, 1 - heightAboveGround * 0.18);
    this._shadowDisc.scale.setScalar(shadowScale);
    this._shadowDisc.material.opacity = Math.max(0.14, 0.42 - heightAboveGround * 0.12);
  }

  _createContactShadow() {
    const geo = new THREE.CircleGeometry(0.42, 20);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x03050d,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.02;
    return mesh;
  }
}
