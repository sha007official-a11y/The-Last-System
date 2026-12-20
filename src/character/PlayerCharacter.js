import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { PROTAGONIST_ANIMATIONS, PROTAGONIST_ASSET } from '../assets/characterCatalog.js';
import { AssetLoader } from '../engine/AssetLoader.js';
import { PlayerAnimation } from '../player/PlayerAnimation.js';
import { applyDarkHoodedStyle } from './applyDarkHoodedStyle.js';
import { ensureCharacterRuneblade } from '../combat/Runeblade.js';
import { attachPartyMemberVitals } from '../companions/CompanionCombatAI.js';
import { attachCombatClassState, CombatRole } from '../data/combatClassCatalog.js';

/**
 * Encapsulates the playable Male Ranger protagonist mesh, grounding, and animation system.
 */
export class PlayerCharacter {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'PlayerProtagonist';

    // Default spawn on open SE plaza concrete facing North (-Z) along the central avenue
    this.root.position.set(12.0, 0.0, 12.0);
    this.root.rotation.y = Math.PI;

    this.model = null;
    this.animation = null;
    this.loadedAnimationClips = {};
    this.colliderRadius = 0.42;
    this.height = PROTAGONIST_ASSET.targetHeightMeters;
    this.isPlayerControlled = true;

    attachPartyMemberVitals(this, {
      id: PROTAGONIST_ASSET.id,
      name: 'Male Ranger',
      slotIndex: 0,
      maxHealth: 100,
      formationOffset: { lateral: 1.45, back: 1.85 },
    });
    attachCombatClassState(this, PROTAGONIST_ASSET.combatRole || CombatRole.RUSHER);

    this._loader = new AssetLoader('/');
    this._animLoader = new GLTFLoader();
    this._shadowDisc = this._createContactShadow();
    this.root.add(this._shadowDisc);
  }

  /**
   * Load Male_Ranger.gltf and its verified animation-only GLB clips via GLTFLoader,
   * bind the clips onto the protagonist's skeleton, and preserve PBR textures.
   * @returns {Promise<PlayerCharacter>}
   */
  async load() {
    const [template, clipMap] = await Promise.all([
      this._loader.loadModel(PROTAGONIST_ASSET.path, { isCityAsset: false }),
      this._loadAnimationClips(),
    ]);

    // SkeletonUtils.clone preserves SkinnedMesh skeleton-to-bone bindings
    this.model = cloneSkinned(template);
    this.model.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      node.frustumCulled = false;
    });

    // Male_Ranger.gltf raw bounds are [-0.88, -0.011, -0.19] -> [0.88, 1.814, 0.17] (~1.825m)
    const uniformScale = PROTAGONIST_ASSET.targetHeightMeters / PROTAGONIST_ASSET.rawHeightMeters;
    this.model.scale.setScalar(uniformScale);
    this.model.position.y = 0.011 * uniformScale;

    // Apply dark-hooded face shadow and subtle purple hood rim lighting without modifying outfit/rig
    applyDarkHoodedStyle(this.model);

    this.root.add(this.model);
    this.root.updateMatrixWorld(true);
    this.loadedAnimationClips = clipMap;
    this.animation = new PlayerAnimation(this.model, clipMap);
    ensureCharacterRuneblade(this);
    return this;
  }

  /**
   * Toggle Runeblade weapon mesh visibility on this character.
   * @param {boolean} visible
   */
  setWeaponVisible(visible) {
    const pivot = ensureCharacterRuneblade(this);
    if (pivot) {
      pivot.visible = visible;
    }
  }

  /**
   * Look up a bone/joint node by name on the loaded Male_Ranger skeleton.
   * @param {string} boneName
   * @returns {THREE.Object3D | null}
   */
  getBone(boneName) {
    if (!this.model) return null;
    return this.model.getObjectByName(boneName) || null;
  }

  async _loadAnimationClips() {
    const entries = Object.entries(PROTAGONIST_ANIMATIONS);
    const results = await Promise.allSettled(
      entries.map(async ([state, spec]) => {
        const gltf = await this._animLoader.loadAsync(encodeURI(spec.url));
        const rawClip =
          gltf.animations.find((c) => c.name === spec.clipName) || gltf.animations[0];
        if (!rawClip) {
          throw new Error(`No animation clip found in ${spec.url}`);
        }
        const finalClip = spec.subclip
          ? THREE.AnimationUtils.subclip(
              rawClip,
              spec.subclip.name,
              spec.subclip.startFrame,
              spec.subclip.endFrame,
              spec.subclip.fps
            )
          : rawClip;
        return [state, finalClip];
      })
    );

    const clipMap = {};
    for (let i = 0; i < results.length; i++) {
      const res = results[i];
      const [state, spec] = entries[i];
      if (res.status === 'fulfilled') {
        clipMap[state] = res.value[1];
      } else {
        console.warn(`Failed to load protagonist animation ${state} (${spec.url}):`, res.reason);
      }
    }
    return clipMap;
  }

  /**
   * Update protagonist animation state and contact shadow height relative to ground.
   * @param {number} delta
   * @param {number} groundY
   * @param {{ isGrounded: boolean, isMoving: boolean, isRunning?: boolean, isSprinting: boolean, velocityY: number, justLanded: boolean }} [locomotion]
   */
  update(delta, groundY, locomotion) {
    if (this.animation) {
      this.animation.update(delta, locomotion);
    }

    this._updateShadow(groundY);
  }

  _updateShadow(groundY) {
    const heightAboveGround = Math.max(0, this.root.position.y - groundY);
    this._shadowDisc.position.y = groundY - this.root.position.y + 0.02;
    const shadowScale = Math.max(0.55, 1 - heightAboveGround * 0.18);
    this._shadowDisc.scale.setScalar(shadowScale);
    this._shadowDisc.material.opacity = Math.max(0.14, 0.42 - heightAboveGround * 0.12);
  }

  _createContactShadow() {
    const geo = new THREE.CircleGeometry(0.45, 24);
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
