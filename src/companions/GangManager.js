import { COMPANION_SLOTS, MAX_COMPANION_SLOTS } from '../assets/characterCatalog.js';
import { CompanionCharacter } from './CompanionCharacter.js';
import { CompanionAIState, CompanionCombatAI } from './CompanionCombatAI.js';

/**
 * Unified party manager handling Hero (Slot 0) + supporting companion slots (Slot 1..Slot 3),
 * dynamic leader assignment, target spreading, autonomous AI combat, retreat, and regeneration.
 */
export class GangManager {
  /**
   * @param {object} options
   * @param {THREE.Scene} options.scene
   * @param {{ getGroundHeight: (x: number, z: number) => number, resolveCollision: (pos: THREE.Vector3, radius: number) => void }} options.world
   * @param {import('../engine/AssetLoader.js').AssetLoader} options.assetLoader
   * @param {import('../combat/DamageSystem.js').DamageSystem} [options.damageSystem]
   * @param {import('../combat/CombatEffects.js').CombatEffects} [options.effects]
   */
  constructor({
    scene,
    world,
    assetLoader,
    damageSystem = null,
    effects = null,
    magicManager = null,
    progressionManager = null,
    inventoryManager = null,
  }) {
    this.scene = scene;
    this.world = world;
    this.assetLoader = assetLoader;
    this.damageSystem = damageSystem;
    this.effects = effects;
    this.magicManager = magicManager;
    this.progressionManager = progressionManager;
    this.inventoryManager = inventoryManager;

    this.hero = null;
    this.activeLeader = null;

    /** @type {Array<CompanionCharacter | null>} */
    this.slots = new Array(MAX_COMPANION_SLOTS).fill(null);
    this._slotSpecs = [...COMPANION_SLOTS];
    this._aiByMember = new WeakMap();
    this._active = false;
  }

  /**
   * Register the primary protagonist so party AI can treat them symmetrically when switched out.
   * @param {object} heroMember
   */
  setHeroMember(heroMember) {
    this.hero = heroMember;
    if (!this.activeLeader) {
      this.activeLeader = heroMember;
    }
    this._ensureMemberAI(heroMember);
  }

  /**
   * Attach DamageSystem / CombatEffects instances once initialized.
   */
  setCombatSystems({
    damageSystem,
    effects,
    magicManager = this.magicManager,
    progressionManager = this.progressionManager,
    inventoryManager = this.inventoryManager,
  }) {
    this.damageSystem = damageSystem;
    this.effects = effects;
    this.magicManager = magicManager;
    this.progressionManager = progressionManager;
    this.inventoryManager = inventoryManager;
    for (const member of this.getPartyMembers()) {
      const ai = this._aiByMember.get(member);
      if (ai) {
        ai.damageSystem = damageSystem;
        ai.effects = effects;
        ai.magicManager = magicManager;
        ai.progressionManager = progressionManager;
        ai.inventoryManager = inventoryManager;
      }
    }
  }

  /**
   * Register a verified companion spec into one of the three gang slots (0..2).
   * @param {number} slotIndex
   * @param {object | null} spec
   */
  setSlotSpec(slotIndex, spec) {
    if (slotIndex < 0 || slotIndex >= MAX_COMPANION_SLOTS) return;
    this._slotSpecs[slotIndex] = spec;
  }

  /**
   * Load all occupied companion slots reusing the protagonist's verified combat/locomotion clips.
   * @param {Record<string, THREE.AnimationClip>} sharedClips
   */
  async load(sharedClips) {
    const loadTasks = [];

    for (let i = 0; i < MAX_COMPANION_SLOTS; i++) {
      const spec = this._slotSpecs[i];
      if (!spec || this.slots[i]) continue;

      const companion = new CompanionCharacter({
        spec,
        assetLoader: this.assetLoader,
        world: this.world,
      });
      this.slots[i] = companion;
      this.scene.add(companion.root);
      this._ensureMemberAI(companion);
      loadTasks.push(companion.load(sharedClips));
    }

    await Promise.all(loadTasks);
  }

  /**
   * Update which party member is the active leader (controlled directly by player).
   * @param {object} leaderMember
   */
  setActiveLeader(leaderMember) {
    if (!leaderMember) return;
    this.activeLeader = leaderMember;

    for (const member of this.getPartyMembers()) {
      const isLeader = member === leaderMember;
      member.isPlayerControlled = isLeader;
      if (isLeader) {
        const ai = this._aiByMember.get(member);
        ai?.cancelCombat();
      }
    }
  }

  /**
   * Return all loaded party members ([Hero, ...companions]).
   */
  getPartyMembers() {
    const list = [];
    if (this.hero) list.push(this.hero);
    for (const c of this.slots) {
      if (c) list.push(c);
    }
    return list;
  }

  /**
   * Retrieve the CompanionCombatAI driver for any party member.
   * @param {object} member
   * @returns {CompanionCombatAI | null}
   */
  getMemberAI(member) {
    return member ? this._aiByMember.get(member) || null : null;
  }

  /**
   * Find the best living, sufficiently healthy ally to take over if the active leader drops <= 20% HP.
   * Prefers non-retreating members at >= 35% HP, falling back to any living member above 20% HP.
   * @param {object} excludeMember
   */
  findHealthySwitchCandidate(excludeMember) {
    const members = this.getPartyMembers().filter(
      (m) => m && m !== excludeMember && m.model && m.isAlive?.()
    );

    const optimal = members.find((m) => !m.isRetreating && m.getHealthRatio() >= 0.35);
    if (optimal) return optimal;

    return members.find((m) => !m.isRetreating && m.getHealthRatio() > 0.2) || null;
  }

  /**
   * Apply incoming damage to any party member and cancel AI swing if forced into retreat or death.
   * @param {object} member
   * @param {number} amount
   */
  applyDamageToMember(member, amount) {
    if (!member?.applyDamage) {
      return { applied: 0, defeated: false, enteredRetreat: false };
    }
    const result = member.applyDamage(amount);
    if (result.defeated || result.enteredRetreat) {
      this._aiByMember.get(member)?.cancelCombat();
    }
    return result;
  }

  /**
   * Revive every party member to full health and return AI state to FOLLOW.
   */
  reviveAll() {
    for (const member of this.getPartyMembers()) {
      member.revive?.();
      const ai = this._aiByMember.get(member);
      if (ai) {
        ai.state = CompanionAIState.FOLLOW;
        ai.cancelCombat();
      }
    }
  }

  /**
   * Toggle companion visibility for active gameplay (hidden on title/cutscene/transition).
   * @param {boolean} active
   */
  setActive(active) {
    this._active = active;
    for (const companion of this.slots) {
      if (companion) {
        companion.setVisible(active);
      }
    }
  }

  /**
   * Snap all non-leader living party members smoothly into formation around the current leader.
   * @param {THREE.Vector3} leaderPos
   * @param {number} leaderYaw
   */
  snapToFormation(leaderPos, leaderYaw) {
    const leader = this.activeLeader || this.hero;
    for (const member of this.getPartyMembers()) {
      if (member === leader || !member.isAlive?.()) continue;
      this._aiByMember.get(member)?.snapToFormation(leaderPos, leaderYaw);
    }
  }

  /**
   * Advance inactive party AI (target selection, combat, retreat, following, and regeneration).
   * @param {number} delta
   * @param {{ leader?: object, enemies?: Array<object> }} context
   */
  update(delta, context = {}) {
    if (!this._active) return;

    const leader = context.leader || this.activeLeader || this.hero;
    if (!leader) return;
    const enemies = context.enemies || [];
    const leaderSpeed = typeof context.leaderSpeed === 'number' ? context.leaderSpeed : null;
    const leaderIsSprinting = Boolean(context.leaderIsSprinting);

    const targetClaimCounts = new Map();
    const partyMembers = this.getPartyMembers();

    // Update all non-leader members sequentially while accumulating target claims so companions spread targets
    for (const member of partyMembers) {
      if (!member || member === leader || member.isPlayerControlled) continue;
      const ai = this._ensureMemberAI(member);
      ai.update(delta, {
        leader,
        enemies,
        targetClaimCounts,
        leaderSpeed,
        leaderIsSprinting,
        partyMembers,
      });
    }
  }

  /**
   * Return read-only party status summary (Hero + Slot 1..Slot 3).
   */
  getSlotsSnapshot() {
    return this.slots.map((companion, i) => ({
      slotNumber: i + 1,
      occupied: Boolean(companion),
      id: companion?.id || null,
      name: companion?.name || 'Unassigned',
      health: companion?.health ?? 0,
      maxHealth: companion?.maxHealth ?? 0,
      aiState: companion ? this._aiByMember.get(companion)?.state || null : null,
      isRetreating: Boolean(companion?.isRetreating),
    }));
  }

  /**
   * Dispose companion scene instances cleanly.
   */
  dispose() {
    for (let i = 0; i < MAX_COMPANION_SLOTS; i++) {
      this.slots[i]?.dispose();
      this.slots[i] = null;
    }
  }

  _ensureMemberAI(member) {
    let ai = this._aiByMember.get(member);
    if (!ai && member) {
      ai = new CompanionCombatAI({
        member,
        world: this.world,
        damageSystem: this.damageSystem,
        effects: this.effects,
        magicManager: this.magicManager,
        progressionManager: this.progressionManager,
        inventoryManager: this.inventoryManager,
      });
      this._aiByMember.set(member, ai);
    }
    return ai;
  }
}
