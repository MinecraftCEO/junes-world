/**
 * Dungeon Starter 3D - floor layout (pure logic).
 *
 * One floor is a chain of rooms: exactly one start room, 10 to 25 buffer rooms
 * and one end room. The chain is drawn from a seed made of biome + floor, so the
 * same floor always has the same rooms and the same number of wardens - walking
 * back into a room can never reshuffle it.
 *
 * 25 floors belong to one biome, 16 biomes exist in total.
 */

export const FLOORS_PER_BIOME = 25;
export const BIOMES_TOTAL = 16;
export const MIN_BUFFER_ROOMS = 10;
export const MAX_BUFFER_ROOMS = 25;

export type RoomKind = 'start' | 'buffer' | 'end';

export interface RoomPlan {
  /** 0 = start room, 1 .. bufferCount = buffer rooms, last = end room. */
  readonly index: number;
  readonly kind: RoomKind;
  /** Wardens that have to fall before the north gate opens. */
  readonly wardenCount: number;
  /** True when this room holds the floor boss instead of normal wardens. */
  readonly boss: boolean;
}

export interface FloorPlan {
  readonly biome: number;
  readonly floor: number;
  /** Number of buffer rooms between start and end room (10 .. 25). */
  readonly bufferCount: number;
  /** Start room, every buffer room and the end room, in walking order. */
  readonly rooms: readonly RoomPlan[];
  /** Sum of all wardens of the floor (boss counts as one). */
  readonly totalWardens: number;
}

export interface FloorAddress {
  readonly biome: number;
  readonly floor: number;
}

/** Mulberry32: tiny deterministic random number generator in [0, 1). */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seed of one floor: the same biome + floor always produces the same rooms. */
export function floorSeed(biome: number, floor: number): number {
  return (biome * 73856093) ^ (floor * 19349663) ^ 0x5f356495;
}

/** Random number of buffer rooms of a floor, 10 .. 25. */
export function bufferRoomCount(biome: number, floor: number): number {
  const rng = createRng(floorSeed(biome, floor));
  const span = MAX_BUFFER_ROOMS - MIN_BUFFER_ROOMS + 1;
  return MIN_BUFFER_ROOMS + Math.floor(rng() * span);
}

/**
 * Wardens that guard the gate of the given buffer room. The rooms are big halls
 * (about ten times the floor area of the first prototype), so the first rooms
 * already send three wardens and the last ones before the boss up to eight.
 */
export function wardenCountFor(depth: number, bufferCount: number): number {
  if (bufferCount <= 0) {
    return 3;
  }
  const progress = Math.min(1, Math.max(0, depth / Math.max(1, bufferCount - 1)));
  return Math.min(8, 3 + Math.floor(progress * 5.999));
}

/** Builds the whole room chain of one floor. */
export function createFloorPlan(biome: number, floor: number): FloorPlan {
  const bufferCount = bufferRoomCount(biome, floor);
  const rooms: RoomPlan[] = [
    { index: 0, kind: 'start', wardenCount: 0, boss: false },
  ];

  for (let depth = 0; depth < bufferCount; depth += 1) {
    rooms.push({
      index: depth + 1,
      kind: 'buffer',
      wardenCount: wardenCountFor(depth, bufferCount),
      boss: false,
    });
  }

  rooms.push({
    index: bufferCount + 1,
    kind: 'end',
    wardenCount: 1,
    boss: true,
  });

  const totalWardens = rooms.reduce((sum, room) => sum + room.wardenCount, 0);
  return { biome, floor, bufferCount, rooms, totalWardens };
}

/** The next floor: after floor 25 of a biome the next biome starts at floor 1. */
export function nextFloor(biome: number, floor: number): FloorAddress {
  if (floor < FLOORS_PER_BIOME) {
    return { biome, floor: floor + 1 };
  }
  return { biome: biome >= BIOMES_TOTAL ? 1 : biome + 1, floor: 1 };
}

/** The floor behind: null on the very first floor of the very first biome. */
export function previousFloor(biome: number, floor: number): FloorAddress | null {
  if (floor > 1) {
    return { biome, floor: floor - 1 };
  }
  if (biome > 1) {
    return { biome: biome - 1, floor: FLOORS_PER_BIOME };
  }
  return null;
}

/** True when the floor is the last one of its biome (the deepest dungeon). */
export function isBiomeFinalFloor(floor: number): boolean {
  return floor >= FLOORS_PER_BIOME;
}
