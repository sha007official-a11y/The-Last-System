import * as THREE from 'three';
import {
  ARMOUR_EVOLUTION_TIERS,
  RPG_ITEMS_OBJ_BASE,
  SWORD_EVOLUTION_TIERS,
} from '../data/rpgEquipmentCatalog.js';
import { ensureCharacterRuneblade } from '../combat/Runeblade.js';
import { loadUltimateObjCatalog } from '../environment/scifiModelUtils.js';

const RPG_VISUAL_OBJ_FILES = Object.freeze({
  Sword: 'Sword',
  Sword_big: 'Sword_big',
  Sword_Golden: 'Sword_Golden',
  Sword_big_Golden: 'Sword_big_Golden',
  Armor_Leather: 'Armor_Leather',
  Armor_Metal: 'Armor_Metal',
  Armor_Metal2: 'Armor_Metal2',
  Armor_Black: 'Armor_Black',
  Armor_Golden: 'Armor_Golden',
  Glove: 'Glove',
  Ring1: 'Ring1',
  Ring2: 'Ring2',
  Necklace1: 'Necklace1',
  Crown: 'Crown',
});

/**
 * Loads Ultimate RPG Items Pack sword/armour/crown OBJs once and swaps visible
 * equipped meshes onto Male Ranger's `hand_r`, `spine_03`, and `Head` bones cleanly
 * without modifying the original Male_Ranger model or disrupting animations.
 */
export class RpgEquipmentVisuals {
  constructor() {
    this._templates = null;
    this._disposables = [];
    this._loadPromise = null;
  }

  async ensureLoaded() {
    if (this._templates) return this._templates;
    if (!this._loadPromise) {
      this._loadPromise = loadUltimateObjCatalog(
        RPG_ITEMS_OBJ_BASE,
        RPG_VISUAL_OBJ_FILES,
        (mat, matName) => {
          const lower = matName.toLowerCase();
          if (lower.includes('gold')) {
            mat.metalness = 0.86;
            mat.roughness = 0.24;
          } else if (lower.includes('steel') || lower.includes('metal')) {
            mat.metalness = 0.8;
            mat.roughness = 0.3;
          } else if (lower.includes('black')) {
            mat.metalness = 0.72;
            mat.roughness = 0.36;
          } else if (lower.includes('red')) {
            mat.emissive.setHex(0x7f1d1d);
            mat.emissiveIntensity = 0.45;
            mat.metalness = 0.55;
            mat.roughness = 0.35;
          } else {
            mat.metalness = 0.22;
            mat.roughness = 0.72;
          }
          return mat;
        }
      ).then(({ templates, disposables }) => {
        this._templates = templates;
        this._disposables.push(...disposables);
        return templates;
      });
    }
    return this._loadPromise;
  }

  /**
   * Synchronize equipped Sword, Armour, and Crown meshes on a Rusher protagonist character.
   * @param {object} character
   * @param {{ equippedWeaponId: string | null, swordTier: number, equippedArmourId: string | null, armourTier: number, equippedAccessoryId: string | null }} equipState
   */
  async syncCharacterVisuals(character, equipState) {
    if (!character || !character.model) return;
    await this.ensureLoaded();

    this._syncWeaponVisual(character, equipState);
    this._syncArmourVisual(character, equipState);
    this._syncGlovesVisual(character, equipState);
    this._syncRingVisual(character, equipState);
    this._syncNecklaceVisual(character, equipState);
    this._syncCrownVisual(character, equipState);
  }

  _cloneWithTierStyle(template, { tintHex = null, emissiveHex = 0, emissiveIntensity = 0 } = {}) {
    const clone = template.clone(true);
    clone.traverse((n) => {
      if (!n.isMesh) return;
      n.castShadow = true;
      n.receiveShadow = true;
      if (tintHex || emissiveIntensity > 0) {
        const clonedMats = (Array.isArray(n.material) ? n.material : [n.material]).map((m) => {
          const cm = m.clone();
          if (tintHex && cm.color) {
            cm.color.lerp(new THREE.Color(tintHex), 0.65);
          }
          if (emissiveIntensity > 0 && cm.emissive) {
            cm.emissive.setHex(emissiveHex);
            cm.emissiveIntensity = emissiveIntensity;
          }
          cm.needsUpdate = true;
          return cm;
        });
        n.material = Array.isArray(n.material) ? clonedMats : clonedMats[0];
      }
    });
    return clone;
  }

  _disposeVisualChildren(group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse?.((n) => {
        if (!n.isMesh) return;
        const mats = Array.isArray(n.material) ? n.material : [n.material];
        for (const m of mats) {
          if (m && !this._disposables.includes(m)) m.dispose?.();
        }
      });
    }
  }

  _syncWeaponVisual(character, { equippedWeaponId, swordTier }) {
    const pivot = ensureCharacterRuneblade(character);
    if (!pivot) return;

    if (!equippedWeaponId) {
      pivot.visible = false;
      return;
    }

    pivot.visible = true;
    const spec =
      SWORD_EVOLUTION_TIERS[Math.max(0, Math.min(SWORD_EVOLUTION_TIERS.length - 1, (swordTier || 1) - 1))];

    const key = `${equippedWeaponId}:${spec.tier}:${spec.objName}`;
    if (character._equippedWeaponVisualKey === key && character._rpgSwordWrapper) {
      return;
    }
    character._equippedWeaponVisualKey = key;

    // Hide default Runeblade children cleanly while preserving pivot transform
    for (const c of pivot.children) {
      if (c !== character._rpgSwordWrapper) c.visible = false;
    }

    if (!character._rpgSwordWrapper) {
      character._rpgSwordWrapper = new THREE.Group();
      character._rpgSwordWrapper.name = 'RpgEvolvedSword';
      pivot.add(character._rpgSwordWrapper);
    }
    this._disposeVisualChildren(character._rpgSwordWrapper);

    const tpl = this._templates?.[spec.objName];
    if (!tpl) {
      for (const c of pivot.children) {
        if (c !== character._rpgSwordWrapper) c.visible = true;
      }
      return;
    }

    const mesh = this._cloneWithTierStyle(tpl, {
      tintHex: spec.tintHex,
      emissiveHex: spec.emissiveHex,
      emissiveIntensity: spec.emissiveIntensity,
    });

    // Align bottom grip consistently into hand_r palm just like Runeblade
    const box = new THREE.Box3().setFromObject(mesh);
    mesh.scale.setScalar(spec.scale || 0.49);
    mesh.position.y = -box.min.y * (spec.scale || 0.49) - 0.16;
    character._rpgSwordWrapper.add(mesh);
    character._rpgSwordWrapper.visible = true;
  }

  _syncArmourVisual(character, { equippedArmourId, armourTier }) {
    const chestBone = typeof character.getBone === 'function' ? character.getBone('spine_03') : null;
    if (!chestBone) return;

    if (!character._armourPivot) {
      const pivot = new THREE.Group();
      pivot.name = 'RpgEquippedArmourPivot';
      // Counter spine_03's subtle forward pitch so cuirass wraps cleanly over tunic
      pivot.position.set(0, 0.0, 0.025);
      pivot.rotation.set(0.16, 0, 0);
      chestBone.add(pivot);
      character._armourPivot = pivot;
    }

    if (!equippedArmourId) {
      character._armourPivot.visible = false;
      character._equippedArmourVisualKey = null;
      return;
    }

    character._armourPivot.visible = true;
    const spec =
      ARMOUR_EVOLUTION_TIERS[Math.max(0, Math.min(ARMOUR_EVOLUTION_TIERS.length - 1, (armourTier || 1) - 1))];

    const key = `${equippedArmourId}:${spec.tier}:${spec.objName}`;
    if (character._equippedArmourVisualKey === key) return;
    character._equippedArmourVisualKey = key;

    this._disposeVisualChildren(character._armourPivot);
    const tpl = this._templates?.[spec.objName];
    if (!tpl) return;

    const mesh = this._cloneWithTierStyle(tpl, {
      emissiveHex: spec.emissiveHex,
      emissiveIntensity: spec.emissiveIntensity,
    });
    mesh.scale.setScalar(spec.scale || 0.36);
    character._armourPivot.add(mesh);
  }

  _syncGlovesVisual(character, { equippedGlovesId }) {
    const handR = typeof character.getBone === 'function' ? character.getBone('hand_r') : null;
    const handL = typeof character.getBone === 'function' ? character.getBone('hand_l') : null;
    if (!handR && !handL) return;

    if (!character._glovesPivots) {
      character._glovesPivots = [];
      for (const [bone, mirrorX] of [
        [handR, 1],
        [handL, -1],
      ]) {
        if (!bone) continue;
        const pivot = new THREE.Group();
        pivot.name = mirrorX > 0 ? 'RpgEquippedGloveR' : 'RpgEquippedGloveL';
        pivot.position.set(0, 0.04, 0);
        pivot.scale.x = mirrorX;
        bone.add(pivot);
        character._glovesPivots.push(pivot);
      }
    }

    const show = Boolean(equippedGlovesId);
    for (const pivot of character._glovesPivots) {
      pivot.visible = show;
      if (show && pivot.children.length === 0 && this._templates?.Glove) {
        const mesh = this._cloneWithTierStyle(this._templates.Glove, {
          emissiveHex: 0x38bdf8,
          emissiveIntensity: 0.14,
        });
        mesh.scale.setScalar(0.16);
        pivot.add(mesh);
      }
    }
  }

  _syncRingVisual(character, { equippedRingId }) {
    const handR = typeof character.getBone === 'function' ? character.getBone('hand_r') : null;
    if (!handR) return;

    if (!character._ringPivot) {
      const pivot = new THREE.Group();
      pivot.name = 'RpgEquippedRingPivot';
      pivot.position.set(0.015, 0.09, 0.01);
      pivot.rotation.set(Math.PI / 2, 0, 0);
      handR.add(pivot);
      character._ringPivot = pivot;
    }

    if (!equippedRingId) {
      character._ringPivot.visible = false;
      character._equippedRingKey = null;
      return;
    }

    const objName = equippedRingId === 'ring_eclipse' ? 'Ring2' : 'Ring1';
    character._ringPivot.visible = true;
    if (character._equippedRingKey === equippedRingId) return;
    character._equippedRingKey = equippedRingId;

    this._disposeVisualChildren(character._ringPivot);
    const tpl = this._templates?.[objName];
    if (!tpl) return;
    const mesh = this._cloneWithTierStyle(tpl, {
      emissiveHex: equippedRingId === 'ring_eclipse' ? 0xa855f7 : 0xfbbf24,
      emissiveIntensity: 0.25,
    });
    mesh.scale.setScalar(0.055);
    character._ringPivot.add(mesh);
  }

  _syncNecklaceVisual(character, { equippedNecklaceId }) {
    const chestBone = typeof character.getBone === 'function' ? character.getBone('spine_03') : null;
    if (!chestBone) return;

    if (!character._necklacePivot) {
      const pivot = new THREE.Group();
      pivot.name = 'RpgEquippedNecklacePivot';
      pivot.position.set(0, 0.145, 0.085);
      pivot.rotation.set(0.28, 0, 0);
      chestBone.add(pivot);
      character._necklacePivot = pivot;
    }

    const show = Boolean(equippedNecklaceId);
    character._necklacePivot.visible = show;
    if (show && character._necklacePivot.children.length === 0 && this._templates?.Necklace1) {
      const mesh = this._cloneWithTierStyle(this._templates.Necklace1, {
        emissiveHex: 0xa78bfa,
        emissiveIntensity: 0.25,
      });
      mesh.scale.setScalar(0.22);
      character._necklacePivot.add(mesh);
    }
  }

  _syncCrownVisual(character, { equippedAccessoryId }) {
    const headBone = typeof character.getBone === 'function' ? character.getBone('Head') : null;
    if (!headBone) return;

    if (!character._crownPivot) {
      const pivot = new THREE.Group();
      pivot.name = 'RpgEquippedCrownPivot';
      pivot.position.set(0, 0.21, 0.01);
      pivot.rotation.set(-0.12, 0, 0);
      headBone.add(pivot);
      character._crownPivot = pivot;
    }

    const showCrown = equippedAccessoryId === 'crown_sovereign';
    character._crownPivot.visible = showCrown;
    if (showCrown && character._crownPivot.children.length === 0 && this._templates?.Crown) {
      const crownMesh = this._cloneWithTierStyle(this._templates.Crown, {
        emissiveHex: 0xf59e0b,
        emissiveIntensity: 0.28,
      });
      crownMesh.scale.setScalar(0.28);
      character._crownPivot.add(crownMesh);
    }
  }
}
