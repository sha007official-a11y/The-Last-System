/**
 * Centralized damage resolution system.
 * Enforces single-hit-per-attack deduplication, dodge invulnerability, and hit event dispatch.
 */
export class DamageSystem {
  constructor() {
    this._processedAttackHits = new Map();
    this._listeners = new Set();
  }

  /**
   * Subscribe to resolved hit events (used for VFX, damage popups, and camera shake).
   * @param {(event: object) => void} listener
   * @returns {() => void}
   */
  onHit(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  /**
   * Clear hit tracking records (e.g., on encounter reset).
   */
  reset() {
    this._processedAttackHits.clear();
  }

  /**
   * Attempt to apply damage from an attack instance to a target.
   * Guarantees an attackId can damage a specific targetId at most once.
   *
   * @param {object} params
   * @param {string} params.attackId
   * @param {string} params.attackerId
   * @param {string} params.targetId
   * @param {number} params.amount
   * @param {boolean} [params.isCritical]
   * @param {boolean} [params.isStrongHit]
   * @param {{ x: number, y: number, z: number }} params.hitPosition
   * @param {{ takeDamage: (amount: number) => { applied: number, dodged?: boolean, defeated?: boolean }, isInvulnerable?: () => boolean }} params.target
   * @returns {{ hit: boolean, dodged: boolean, damage: number, defeated: boolean }}
   */
  applyDamage({
    attackId,
    attackerId,
    targetId,
    amount,
    isCritical = false,
    isStrongHit = false,
    hitPosition,
    target,
  }) {
    if (!target || amount <= 0) {
      return { hit: false, dodged: false, damage: 0, defeated: false };
    }

    let hitSet = this._processedAttackHits.get(attackId);
    if (hitSet && hitSet.has(targetId)) {
      return { hit: false, dodged: false, damage: 0, defeated: false };
    }

    if (!hitSet) {
      hitSet = new Set();
      this._processedAttackHits.set(attackId, hitSet);
      // Keep map bounded cleanly across long play sessions
      if (this._processedAttackHits.size > 64) {
        const oldestKey = this._processedAttackHits.keys().next().value;
        this._processedAttackHits.delete(oldestKey);
      }
    }

    hitSet.add(targetId);

    if (target.isInvulnerable && target.isInvulnerable()) {
      this._emit({
        attackId,
        attackerId,
        targetId,
        damage: 0,
        dodged: true,
        isCritical: false,
        isStrongHit: false,
        defeated: false,
        hitPosition,
      });
      return { hit: false, dodged: true, damage: 0, defeated: false };
    }

    const result = target.takeDamage(amount);
    const applied = result?.applied ?? 0;
    const defeated = Boolean(result?.defeated);

    if (applied > 0) {
      this._emit({
        attackId,
        attackerId,
        targetId,
        damage: applied,
        dodged: false,
        isCritical,
        isStrongHit,
        defeated,
        hitPosition,
      });
    }

    return {
      hit: applied > 0,
      dodged: false,
      damage: applied,
      defeated,
    };
  }

  _emit(payload) {
    for (const listener of this._listeners) {
      listener(payload);
    }
  }
}
