import * as THREE from 'three';
import {
  RPG_ITEMS_OBJ_BASE,
  WORLD_CHEST_DEFINITIONS,
} from '../data/rpgEquipmentCatalog.js';
import { loadUltimateObjCatalog } from './scifiModelUtils.js';

export { WORLD_CHEST_DEFINITIONS };

/**
 * Spawns and manages interactive RPG Treasure Chests (`Chest_Closed` / `Chest_Open` OBJs)
 * across Mission 01-05 environments while blocking duplicate reward claims via InventoryManager.
 */
export class TreasureChestManager {
  constructor({ scene, inventoryManager, effects = null }) {
    this.scene = scene;
    this.inventoryManager = inventoryManager;
    this.effects = effects;

    this._templates = null;
    this._disposables = [];
    this._loadPromise = null;
    this._mounted = [];
    this._group = new THREE.Group();
    this._group.name = 'WorldTreasureChests';
    this.scene.add(this._group);
  }

  async ensureLoaded() {
    if (this._templates) return this._templates;
    if (!this._loadPromise) {
      this._loadPromise = loadUltimateObjCatalog(
        RPG_ITEMS_OBJ_BASE,
        { Chest_Closed: 'Chest_Closed', Chest_Open: 'Chest_Open' },
        (mat, matName) => {
          const lower = matName.toLowerCase();
          if (lower.includes('metal')) {
            mat.metalness = 0.78;
            mat.roughness = 0.34;
          } else {
            mat.metalness = 0.16;
            mat.roughness = 0.78;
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

  clear() {
    for (const item of this._mounted) {
      if (item.beacon) {
        item.beacon.geometry?.dispose?.();
        item.beacon.material?.dispose?.();
      }
      this._group.remove(item.root);
    }
    this._mounted = [];
  }

  async mountForWorld(worldId, world) {
    this.clear();
    const defs = WORLD_CHEST_DEFINITIONS[worldId];
    if (!defs || defs.length === 0) return;

    await this.ensureLoaded();
    if (!this._templates) return;

    for (const def of defs) {
      const claimed = this.inventoryManager.hasClaimedChest(def.id);
      const y = world?.getGroundHeight ? world.getGroundHeight(def.x, def.z) : 0;

      const root = new THREE.Group();
      root.position.set(def.x, y, def.z);
      root.rotation.y = def.rotY || 0;

      const closedMesh = this._templates.Chest_Closed.clone(true);
      closedMesh.scale.setScalar(1.35);
      closedMesh.visible = !claimed;

      const openMesh = this._templates.Chest_Open.clone(true);
      openMesh.scale.setScalar(1.35);
      openMesh.visible = claimed;

      let beacon = null;
      if (!claimed) {
        const ringGeo = new THREE.RingGeometry(0.75, 1.0, 28);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        beacon = new THREE.Mesh(ringGeo, ringMat);
        beacon.rotation.x = -Math.PI / 2;
        beacon.position.y = 0.05;
        root.add(beacon);
      }

      root.add(closedMesh, openMesh);
      this._group.add(root);
      this._mounted.push({
        def,
        root,
        closedMesh,
        openMesh,
        beacon,
        claimed,
      });
    }
  }

  getNearestUnclaimed(playerPos, maxDist = 3.2) {
    if (!playerPos) return null;
    let best = null;
    let bestDist = maxDist;
    for (const entry of this._mounted) {
      if (entry.claimed) continue;
      const d = Math.hypot(entry.def.x - playerPos.x, entry.def.z - playerPos.z);
      if (d <= bestDist) {
        bestDist = d;
        best = entry;
      }
    }
    return best;
  }

  tryOpenNearest(playerPos) {
    const entry = this.getNearestUnclaimed(playerPos);
    if (!entry) return null;

    const granted = this.inventoryManager.claimChest(entry.def.id, entry.def.reward);
    if (!granted) {
      entry.claimed = true;
      entry.closedMesh.visible = false;
      entry.openMesh.visible = true;
      if (entry.beacon) entry.beacon.visible = false;
      return null;
    }

    entry.claimed = true;
    entry.closedMesh.visible = false;
    entry.openMesh.visible = true;
    if (entry.beacon) entry.beacon.visible = false;

    this.effects?.spawnHitParticles?.(
      { x: entry.def.x, y: entry.root.position.y + 0.8, z: entry.def.z },
      0xfbbf24,
      28
    );

    return { chestId: entry.def.id, granted };
  }

  update(elapsed) {
    for (const entry of this._mounted) {
      if (!entry.claimed && entry.beacon) {
        const s = 0.94 + Math.sin(elapsed * 3.2) * 0.08;
        entry.beacon.scale.setScalar(s);
      }
    }
  }
}
