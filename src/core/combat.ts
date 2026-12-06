/**
 * Dungeon Starter 3D - combat rules.
 *
 * Pure numbers only: health, damage, attack ranges and target selection. The
 * renderer (warden.ts) and the run logic (dungeonRun.ts) read these values, so
 * balancing happens in exactly one place and can be checked headlessly.
 */

/** Hero health at the start of a run. */
export const PLAYER_MAX_HEALTH = 100;

/** Health of a normal warden. */
export const WARDEN_MAX_HEALTH = 55;
/** The floor boss is simply a very tanky warden. */
export const BOSS_HEALTH_MULTIPLIER = 4.6;

/** Damage one warden hit deals to the hero. */
export const WARDEN_DAMAGE = 5;
/** Seconds between two hits of the same warden. */
export const WARDEN_ATTACK_INTERVAL = 1.4;
/** A warden may hit the hero from this far away (world units). */
export const WARDEN_ATTACK_RANGE = 1.55;
/** The warden starts chasing once the hero is this close (big halls need a wide radius). */
export const WARDEN_AGGRO_RANGE = 11;
/** Walking speed of a warden in world units per second. */
export const WARDEN_SPEED = 2.7;
/** Collision radius of a warden body. */
export const WARDEN_RADIUS = 0.36;
/** The boss walks a little slower but hits the same. */
export const BOSS_SPEED_FACTOR = 0.85;

/** Health the hero gets back when a gate opens (a small breather). */
export const GATE_CLEAR_HEAL = 15;
/** After a respawn the hero cannot be hit for this long (seconds). */
export const RESPAWN_INVULNERABLE = 2;

/** A point in world space, enough to measure distances. */
export interface Combatant {
  readonly x: number;
  readonly z: number;
}

/** Health of a warden (or the boss) for a given room. */
export function wardenHealth(boss: boolean): number {
  return boss ? Math.round(WARDEN_MAX_HEALTH * BOSS_HEALTH_MULTIPLIER) : WARDEN_MAX_HEALTH;
}

/** Distance between two combatants on the X/Z plane. */
export function distanceBetween(a: Combatant, b: Combatant): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/**
 * Indices of the targets a skill hits, nearest first.
 *
 * Everything further away than `maxDistance` is ignored, then the list is
 * sorted by distance and cut to `maxCount` (1 = single target, many = cleave).
 */
export function selectTargets(
  origin: Combatant,
  targets: readonly Combatant[],
  maxDistance: number,
  maxCount: number,
): number[] {
  if (maxCount <= 0 || maxDistance <= 0) {
    return [];
  }
  const reachable: { index: number; distance: number }[] = [];
  targets.forEach((target, index) => {
    const distance = distanceBetween(origin, target);
    if (distance <= maxDistance) {
      reachable.push({ index, distance });
    }
  });
  reachable.sort((a, b) => a.distance - b.distance);
  return reachable.slice(0, maxCount).map((entry) => entry.index);
}

/** Clamps a health value into 0 .. max. */
export function clampHealth(health: number, max: number): number {
  return Math.min(max, Math.max(0, health));
}
