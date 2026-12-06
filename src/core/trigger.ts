/**
 * Dungeon Starter 3D - doorway trigger zones (pure logic).
 *
 * Walking into a doorway is what moves the hero to the next (or previous) room.
 * Since the generator places the doorways anywhere along a wall, a zone is just
 * a centre, a boundary line and a fixed width/depth.
 *
 * The zones are deliberately narrow: a fresh spawn sits far enough inside the
 * room that it never triggers a room change by itself - that bug would bounce the
 * hero back and forth between two rooms forever.
 */
import type { Point2 } from './grid';

/** Half width of the trigger zone (the doorway is two tiles wide). */
export const DOORWAY_HALF_WIDTH = 1.2;
/** How deep into the doorway the hero has to walk. */
export const DOORWAY_DEPTH = 0.75;

export type DoorZoneSide = 'north' | 'south';

export interface DoorZone {
  readonly side: DoorZoneSide;
  /** World X of the middle of the doorway. */
  readonly centerX: number;
  /** World Z where the zone starts (north) or ends (south). */
  readonly boundaryZ: number;
}

/** Zone of a north doorway (the way deeper into the floor). */
export function northDoorZone(centerX: number): DoorZone {
  return { side: 'north', centerX, boundaryZ: DOORWAY_DEPTH };
}

/** Zone of a south doorway (the way back), `rows` = grid rows of the room. */
export function southDoorZone(centerX: number, rows: number): DoorZone {
  return { side: 'south', centerX, boundaryZ: rows - DOORWAY_DEPTH };
}

/** True when the given spot is inside the zone. */
export function insideDoorZone(x: number, z: number, zone: DoorZone): boolean {
  if (Math.abs(x - zone.centerX) >= DOORWAY_HALF_WIDTH) {
    return false;
  }
  return zone.side === 'north' ? z < zone.boundaryZ : z > zone.boundaryZ;
}

/** True when a spot would already trigger one of the zones. */
export function spawnInsideAnyDoorZone(spawn: Point2, zones: readonly DoorZone[]): boolean {
  return zones.some((zone) => insideDoorZone(spawn.x, spawn.z, zone));
}
