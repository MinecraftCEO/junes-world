/**
 * Dungeon Starter 3D - procedural room blueprints.
 *
 * Pure logic: a seed plus the room kind produces a complete room plan without
 * touching three.js. A plan says how big the room is, which shape it has, where
 * the doorways sit, where torches, banners, barrels, crates and rubble stand and
 * which spots stay free for the hero, the wardens, the boss and the portals.
 *
 * Shapes are built on a tile mask (1 = walkable floor), so the room builder only
 * has to turn the mask into tiles and walls - and a room with an inner stone
 * block simply gets wall pieces there (they read as pillars).
 *
 * Every plan is validated: the doorways, the boss spot and the portals have to
 * be reachable from the entry, otherwise the shape is thrown away and a plain
 * hall is used. That keeps the generator safe for any seed.
 */
import type { RoomKind } from './dungeon';
import { createRng } from './dungeon';
import type { Point2 } from './grid';

export type RoomShape = 'hall' | 'pillars' | 'cross' | 'lshape' | 'arena';
export type DoorSide = 'north' | 'south';
/** Compass direction, used for wall mounted props. */
export type Facing = 'north' | 'south' | 'east' | 'west';

/** Decoration models that come straight from the KayKit dungeon files. */
export type AssetDecorKind =
  | 'torch'
  | 'banner'
  | 'barrelLarge'
  | 'barrelSmall'
  | 'boxSmall'
  | 'crates'
  | 'chest'
  | 'coins'
  | 'rubble';

/**
 * Crypt furniture the game forges out of raw geometry (`src/game3d/dungeonProps.ts`).
 * The dungeon pack only ships barrels, crates and rubble, which makes a big hall
 * read like a warehouse - a coffin, a broken column, a fire bowl, a pile of bones
 * and a gibbet cage are what turns bare stone into a tomb.
 */
export type ForgedDecorKind = 'sarcophagus' | 'pillarBroken' | 'brazier' | 'bonePile' | 'cage';

/** Every decoration model the generator may place. */
export type DecorKind = AssetDecorKind | ForgedDecorKind;

/** Both doorways are two tiles wide. */
export const DOOR_WIDTH = 2;
/**
 * Rooms are planned in tiles of exactly one world unit, so the tile count *is*
 * the room size. The generator started out with small halls (about 14 x 11
 * tiles); this factor multiplies every inner side by ~sqrt(10), which makes the
 * floor area ten times bigger - while walls, doorways, props and the hero keep
 * their real world size (a doorway has to fit the hero, not the room).
 */
export const ROOM_SCALE = 3.16;
/** Largest room the generator produces (grid size including the wall ring). */
export const MAX_ROOM_COLS = 72;
export const MAX_ROOM_ROWS = 52;

export interface DoorSpan {
  readonly side: DoorSide;
  /** Left tile of the two door tiles. */
  readonly col: number;
  /** Grid row of the doorway: 0 (north) or rows - 1 (south). */
  readonly row: number;
  /** World X between the two door tiles. */
  readonly centerX: number;
}

export interface WallProp {
  readonly kind: 'torch' | 'banner';
  /** Wall tile the prop hangs on. */
  readonly col: number;
  readonly row: number;
  /** Direction the prop looks (into the room). */
  readonly facing: Facing;
}

export interface FloorProp {
  readonly kind: DecorKind;
  /** Floor tile the prop stands on. */
  readonly col: number;
  readonly row: number;
  /** Rotation around Y in radians. */
  readonly yaw: number;
  /** True when the prop blocks movement. */
  readonly solid: boolean;
}

export interface RoomBlueprint {
  readonly kind: RoomKind;
  readonly shape: RoomShape;
  /** Grid size including the one tile thick wall ring. */
  readonly cols: number;
  readonly rows: number;
  /** Row major mask: 1 = walkable floor, 0 = stone. */
  readonly floor: Uint8Array;
  readonly doors: readonly DoorSpan[];
  readonly wallProps: readonly WallProp[];
  readonly floorProps: readonly FloorProp[];
  /** Where the hero appears (world units). */
  readonly spawn: Point2;
  readonly center: Point2;
  /** Free spot for the floor boss (world units). */
  readonly bossSpot: Point2;
  /** Free spots for the floor portals (world units). */
  readonly portalSpots: readonly Point2[];
  /** Free, spread out spots for the wardens (world units). */
  readonly wardenSpots: readonly Point2[];
}

/** Direction vector of a facing (into the room for wall props). */
export const FACING_DIRECTION: Readonly<Record<Facing, Point2>> = {
  north: { x: 0, z: -1 },
  south: { x: 0, z: 1 },
  east: { x: 1, z: 0 },
  west: { x: -1, z: 0 },
};

/** True when the tile is walkable floor in the blueprint. */
export function isFloorCell(blueprint: RoomBlueprint, col: number, row: number): boolean {
  if (col < 0 || row < 0 || col >= blueprint.cols || row >= blueprint.rows) {
    return false;
  }
  return blueprint.floor[row * blueprint.cols + col] === 1;
}

/** Center of a tile in world space. */
function tileToWorld(col: number, row: number): Point2 {
  return { x: col + 0.5, z: row + 0.5 };
}

function randomInt(rng: () => number, max: number): number {
  return Math.min(Math.max(0, Math.floor(rng() * max)), Math.max(0, max - 1));
}

function pick<T>(rng: () => number, values: readonly T[]): T {
  return values[randomInt(rng, values.length)]!;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/* --------------------------------- masks --------------------------------- */

function createMask(cols: number, rows: number): Uint8Array {
  const mask = new Uint8Array(cols * rows);
  for (let row = 1; row < rows - 1; row += 1) {
    for (let col = 1; col < cols - 1; col += 1) {
      mask[row * cols + col] = 1;
    }
  }
  return mask;
}

/** Turns a rectangle of tiles into stone (a pillar or a cut off corner). */
function carveRect(
  mask: Uint8Array,
  cols: number,
  rows: number,
  col0: number,
  row0: number,
  width: number,
  height: number,
): void {
  for (let row = row0; row < row0 + height; row += 1) {
    for (let col = col0; col < col0 + width; col += 1) {
      if (col >= 0 && row >= 0 && col < cols && row < rows) {
        mask[row * cols + col] = 0;
      }
    }
  }
}

/** Diagonal staircase that cuts one corner - the classic arena / cave corner. */
function carveCornerStair(
  mask: Uint8Array,
  cols: number,
  rows: number,
  corner: 'nw' | 'ne' | 'sw' | 'se',
  steps: number,
): void {
  for (let step = 0; step < steps; step += 1) {
    const size = steps - step;
    for (let i = 0; i < size; i += 1) {
      const col =
        corner === 'nw' || corner === 'sw' ? 1 + i : cols - 2 - i;
      const row =
        corner === 'nw' || corner === 'ne' ? 1 + step : rows - 2 - step;
      if (col >= 0 && row >= 0 && col < cols && row < rows) {
        mask[row * cols + col] = 0;
      }
    }
  }
}

/* ------------------------------ connectivity ------------------------------ */

/** Columns where a two tile doorway fits and leads into real floor. */
function doorCandidates(
  mask: Uint8Array,
  cols: number,
  rows: number,
  side: DoorSide,
): number[] {
  const insideRow = side === 'north' ? 1 : rows - 2;
  const result: number[] = [];
  for (let col = 2; col <= cols - DOOR_WIDTH - 1; col += 1) {
    if (mask[insideRow * cols + col] === 1 && mask[insideRow * cols + col + 1] === 1) {
      result.push(col);
    }
  }
  return result;
}

/** Picks a door column close to the room centre, with a little randomness. */
function pickDoorColumn(rng: () => number, candidates: readonly number[], cols: number): number {
  const center = cols / 2 - 1;
  const sorted = [...candidates].sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
  const shortlist = sorted.slice(0, Math.min(4, sorted.length));
  return shortlist[randomInt(rng, shortlist.length)]!;
}

/** Flood fill over floor tiles; `blocked` holds further impassable tile ids. */
function floodFill(
  mask: Uint8Array,
  cols: number,
  rows: number,
  startCol: number,
  startRow: number,
  blocked: ReadonlySet<number> | null,
): Uint8Array {
  const seen = new Uint8Array(cols * rows);
  const start = startRow * cols + startCol;
  if (mask[start] !== 1 || blocked?.has(start)) {
    return seen;
  }
  const queue: number[] = [start];
  seen[start] = 1;
  while (queue.length > 0) {
    const current = queue.pop()!;
    const col = current % cols;
    const row = (current - col) / cols;
    const neighbours = [
      col > 0 ? current - 1 : -1,
      col < cols - 1 ? current + 1 : -1,
      row > 0 ? current - cols : -1,
      row < rows - 1 ? current + cols : -1,
    ];
    for (const next of neighbours) {
      if (next < 0 || seen[next] === 1 || mask[next] !== 1) {
        continue;
      }
      if (blocked?.has(next)) {
        continue;
      }
      seen[next] = 1;
      queue.push(next);
    }
  }
  return seen;
}

function countFloor(mask: Uint8Array): number {
  let total = 0;
  for (let index = 0; index < mask.length; index += 1) {
    total += mask[index] === 1 ? 1 : 0;
  }
  return total;
}

/** Nearest walkable tile to a wanted spot (spiral search, null if none). */
function findFreeNear(
  mask: Uint8Array,
  cols: number,
  rows: number,
  wantCol: number,
  wantRow: number,
  taken: ReadonlySet<number> | null,
): { col: number; row: number } | null {
  const startCol = clamp(Math.round(wantCol), 0, cols - 1);
  const startRow = clamp(Math.round(wantRow), 0, rows - 1);
  for (let radius = 0; radius < Math.max(cols, rows); radius += 1) {
    for (let row = startRow - radius; row <= startRow + radius; row += 1) {
      for (let col = startCol - radius; col <= startCol + radius; col += 1) {
        if (Math.max(Math.abs(col - startCol), Math.abs(row - startRow)) !== radius) {
          continue;
        }
        if (col < 1 || row < 1 || col >= cols - 1 || row >= rows - 1) {
          continue;
        }
        const index = row * cols + col;
        if (mask[index] !== 1 || taken?.has(index)) {
          continue;
        }
        return { col, row };
      }
    }
  }
  return null;
}

/* ------------------------------- generation ------------------------------- */

/** Props that claim their tile (the hero has to walk around them). */
const SOLID_PROPS: ReadonlySet<DecorKind> = new Set<DecorKind>([
  'barrelLarge',
  'barrelSmall',
  'boxSmall',
  'crates',
  'chest',
  'rubble',
  'sarcophagus',
  'pillarBroken',
  'brazier',
  'cage',
]);

/** Storage clutter: deliberately rare, so a hall does not look like a warehouse. */
const CLUSTER_PROPS: readonly DecorKind[] = ['barrelLarge', 'barrelSmall', 'boxSmall', 'crates'];

/**
 * Wall hugging crypt furniture. A coffin reads best, so it gets a double weight;
 * everything here is scaled for one tile and blocks movement.
 */
const CRYPT_PROPS: readonly DecorKind[] = [
  'sarcophagus',
  'sarcophagus',
  'pillarBroken',
  'pillarBroken',
  'cage',
];

interface RoomSize {
  readonly innerCols: number;
  readonly innerRows: number;
}

/** Smallest plan the generator was written for, blown up to world size. */
function scaledTileCount(tiles: number): number {
  return Math.round(tiles * ROOM_SCALE);
}

/** Interior size of a room; the grid adds the one tile wall ring. */
function roomSize(rng: () => number, kind: RoomKind): RoomSize {
  if (kind === 'start') {
    return { innerCols: scaledTileCount(14 + randomInt(rng, 4)), innerRows: scaledTileCount(10 + randomInt(rng, 3)) };
  }
  if (kind === 'end') {
    return { innerCols: scaledTileCount(16 + randomInt(rng, 5)), innerRows: scaledTileCount(12 + randomInt(rng, 3)) };
  }
  return { innerCols: scaledTileCount(10 + randomInt(rng, 9)), innerRows: scaledTileCount(8 + randomInt(rng, 7)) };
}

function pickShape(rng: () => number, kind: RoomKind): RoomShape {
  const roll = rng();
  if (kind === 'end') {
    return roll < 0.55 ? 'pillars' : 'arena';
  }
  if (roll < 0.34) {
    return 'hall';
  }
  if (roll < 0.56) {
    return 'pillars';
  }
  if (roll < 0.74) {
    return 'cross';
  }
  if (roll < 0.9) {
    return 'lshape';
  }
  return 'arena';
}

/** Every stone tile that touches the floor, with the direction into the room. */
function collectWallFaces(
  mask: Uint8Array,
  cols: number,
  rows: number,
): { col: number; row: number; facing: Facing }[] {
  const faces: { col: number; row: number; facing: Facing }[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (mask[row * cols + col] === 1) {
        continue;
      }
      const facing = facingToward(mask, cols, rows, col, row);
      if (facing) {
        faces.push({ col, row, facing });
      }
    }
  }
  return faces;
}

function facingToward(mask: Uint8Array, cols: number, rows: number, col: number, row: number): Facing | null {
  if (row > 0 && mask[(row - 1) * cols + col] === 1) {
    return 'north';
  }
  if (row < rows - 1 && mask[(row + 1) * cols + col] === 1) {
    return 'south';
  }
  if (col > 0 && mask[row * cols + col - 1] === 1) {
    return 'west';
  }
  if (col < cols - 1 && mask[row * cols + col + 1] === 1) {
    return 'east';
  }
  return null;
}

function applyShape(
  rng: () => number,
  shape: RoomShape,
  mask: Uint8Array,
  cols: number,
  rows: number,
): void {
  const innerCols = cols - 2;
  const innerRows = rows - 2;

  if (shape === 'pillars') {
    // A few stone blocks inside the room. The room builder draws them as wall
    // pieces, so pillars cost nothing extra and block movement like real stone.
    const blocks = 2 + randomInt(rng, 4);
    const placed: { col: number; row: number }[] = [];
    for (let block = 0; block < blocks; block += 1) {
      const width = 3 + randomInt(rng, 3);
      const height = 3 + randomInt(rng, 3);
      const col = 2 + randomInt(rng, Math.max(1, innerCols - width - 1));
      const row = 2 + randomInt(rng, Math.max(1, innerRows - height - 1));
      if (placed.some((other) => Math.abs(other.col - col) < 9 && Math.abs(other.row - row) < 9)) {
        continue;
      }
      placed.push({ col, row });
      carveRect(mask, cols, rows, col, row, width, height);
    }
    return;
  }

  if (shape === 'cross') {
    // Two opposite corners disappear: the room becomes a plus / cross.
    const cutWidth = Math.max(2, Math.round(innerCols * 0.45));
    const cutHeight = Math.max(2, Math.round(innerRows * 0.45));
    if (rng() < 0.5) {
      carveRect(mask, cols, rows, cols - 1 - cutWidth, 1, cutWidth, cutHeight);
      carveRect(mask, cols, rows, 1, rows - 1 - cutHeight, cutWidth, cutHeight);
    } else {
      carveRect(mask, cols, rows, 1, 1, cutWidth, cutHeight);
      carveRect(mask, cols, rows, cols - 1 - cutWidth, rows - 1 - cutHeight, cutWidth, cutHeight);
    }
    return;
  }

  if (shape === 'lshape') {
    // One large corner disappears: an L shaped hall.
    const cutWidth = Math.max(2, Math.round(innerCols * 0.5));
    const cutHeight = Math.max(2, Math.round(innerRows * 0.5));
    const corner = randomInt(rng, 4);
    const col = corner === 0 || corner === 2 ? 1 : cols - 1 - cutWidth;
    const row = corner === 0 || corner === 1 ? 1 : rows - 1 - cutHeight;
    carveRect(mask, cols, rows, col, row, cutWidth, cutHeight);
    return;
  }

  if (shape === 'arena') {
    // All four corners become a staircase - the round-ish boss arena.
    const steps = 3 + randomInt(rng, 4);
    carveCornerStair(mask, cols, rows, 'nw', steps);
    carveCornerStair(mask, cols, rows, 'ne', steps);
    carveCornerStair(mask, cols, rows, 'sw', steps);
    carveCornerStair(mask, cols, rows, 'se', steps);
  }
}

/** Deterministic Fisher-Yates: same seed, same order. */
function shuffle<T>(rng: () => number, values: T[]): T[] {
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swap = randomInt(rng, index + 1);
    const temporary = values[index]!;
    values[index] = values[swap]!;
    values[swap] = temporary;
  }
  return values;
}

/**
 * Banners and torches along the walls.
 *
 * Banners used to hang in the start and boss hall only, which left every buffer
 * room with bare stone. Now every room gets one to four of them - the two middle
 * spots of the north wall are still preferred, so the boss hall keeps its
 * heraldic wall - and the wall is sprinkled with more torches, because warm pools
 * of light on cold stone *are* the dungeon look.
 */
function placeWallProps(
  rng: () => number,
  mask: Uint8Array,
  cols: number,
  rows: number,
  doors: readonly DoorSpan[],
): WallProp[] {
  const walls = collectWallFaces(mask, cols, rows);
  const props: WallProp[] = [];
  const used = new Set<number>();
  const middle = cols / 2;
  const wallLength = 2 * (cols + rows - 2);

  /** A banner may not crowd a doorway (the frame needs its air). */
  const besideDoorway = (col: number, row: number): boolean =>
    doors.some(
      (door) => Math.abs(door.row - row) <= 1 && col >= door.col - 2 && col <= door.col + DOOR_WIDTH + 1,
    );

  const wantedBanners = clamp(Math.round(wallLength / 55), 1, 4);
  const northWall = walls
    .filter((face) => face.facing === 'south' && face.row <= 1)
    .sort((a, b) => Math.abs(a.col - middle) - Math.abs(b.col - middle));
  const rest = shuffle(
    rng,
    walls.filter((face) => !(face.facing === 'south' && face.row <= 1)),
  );

  let bannerCount = 0;
  for (const face of [...northWall, ...rest]) {
    if (bannerCount >= wantedBanners) {
      break;
    }
    if (besideDoorway(face.col, face.row)) {
      continue;
    }
    const tooClose = props.some(
      (prop) => Math.abs(prop.col - face.col) + Math.abs(prop.row - face.row) < 7,
    );
    if (tooClose) {
      continue;
    }
    props.push({ kind: 'banner', col: face.col, row: face.row, facing: face.facing });
    used.add(face.row * cols + face.col);
    bannerCount += 1;
  }

  const torches = shuffle(
    rng,
    walls.filter((face) => !used.has(face.row * cols + face.col)),
  );

  // Torch count follows the wall length, so a big hall is lit everywhere and a
  // small one is not overdone. The cap matters: every torch is a real point
  // light, and a phone cannot afford dozens of them.
  const wanted = clamp(Math.round(wallLength / 18), 4, 8);
  let torchCount = 0;
  for (const face of torches) {
    if (torchCount >= wanted) {
      break;
    }
    const tooClose = props.some(
      (prop) => Math.abs(prop.col - face.col) + Math.abs(prop.row - face.row) < 4,
    );
    if (tooClose) {
      continue;
    }
    props.push({ kind: 'torch', col: face.col, row: face.row, facing: face.facing });
    torchCount += 1;
  }
  return props;
}

/** A random free floor tile (not reserved, no prop yet). */
function pickFreeTile(
  rng: () => number,
  mask: Uint8Array,
  cols: number,
  rows: number,
  occupied: ReadonlySet<number>,
): { col: number; row: number } | null {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const col = 1 + randomInt(rng, cols - 2);
    const row = 1 + randomInt(rng, rows - 2);
    const index = row * cols + col;
    if (mask[index] === 1 && !occupied.has(index)) {
      return { col, row };
    }
  }
  return null;
}

/** The stone side of a floor tile (where its wall is), or null when it stands free. */
function stoneSideOf(
  mask: Uint8Array,
  cols: number,
  rows: number,
  col: number,
  row: number,
): Facing | null {
  if (row > 0 && mask[(row - 1) * cols + col] !== 1) {
    return 'north';
  }
  if (row < rows - 1 && mask[(row + 1) * cols + col] !== 1) {
    return 'south';
  }
  if (col > 0 && mask[row * cols + col - 1] !== 1) {
    return 'west';
  }
  if (col < cols - 1 && mask[row * cols + col + 1] !== 1) {
    return 'east';
  }
  return null;
}

/** Quarter turn that lays a long prop along the wall it stands against. */
function yawAlongWall(side: Facing): number {
  // Against an east or west wall the long axis keeps pointing north / south.
  return side === 'west' || side === 'east' ? 0 : Math.PI / 2;
}

/**
 * Crypt furniture along the walls plus a little storage, a treasure corner,
 * bones and rubble.
 *
 * Barrels and crates are seasoning now. The old version dropped one cluster on
 * every 110 floor tiles (up to eighteen of them), which is exactly what made a
 * big hall read as a warehouse. Coffins, broken columns, fire bowls and cages
 * fill that space instead, so the room tells the story of a tomb.
 */
function placeFloorProps(
  rng: () => number,
  mask: Uint8Array,
  cols: number,
  rows: number,
  reserved: ReadonlySet<number>,
): FloorProp[] {
  const props: FloorProp[] = [];
  const occupied = new Set<number>(reserved);
  const floorArea = Math.max(1, (cols - 2) * (rows - 2));

  /** yaw < 0 means "any quarter turn will do". */
  const addProp = (kind: DecorKind, col: number, row: number, yaw = -1): boolean => {
    if (col < 1 || row < 1 || col >= cols - 1 || row >= rows - 1) {
      return false;
    }
    const index = row * cols + col;
    if (mask[index] !== 1 || occupied.has(index)) {
      return false;
    }
    occupied.add(index);
    props.push({
      kind,
      col,
      row,
      // Quarter turns only: footprints stay axis aligned.
      yaw: yaw >= 0 ? yaw : randomInt(rng, 4) * (Math.PI / 2),
      solid: SOLID_PROPS.has(kind),
    });
    return true;
  };

  /* ---------------------------- wall furniture ---------------------------- */

  // Every free floor tile that touches stone: the spots where a coffin, a broken
  // column or a fire bowl would really stand.
  const wallTiles: { col: number; row: number; side: Facing }[] = [];
  for (let row = 1; row < rows - 1; row += 1) {
    for (let col = 1; col < cols - 1; col += 1) {
      const index = row * cols + col;
      if (mask[index] !== 1 || occupied.has(index)) {
        continue;
      }
      const side = stoneSideOf(mask, cols, rows, col, row);
      if (side) {
        wallTiles.push({ col, row, side });
      }
    }
  }
  shuffle(rng, wallTiles);

  // Fire bowls carry their own light, so a hall only gets one or two.
  const braziersWanted = 1 + randomInt(rng, 2);
  let braziers = 0;
  for (const tile of wallTiles) {
    if (braziers >= braziersWanted) {
      break;
    }
    if (addProp('brazier', tile.col, tile.row)) {
      braziers += 1;
    }
  }

  // Coffins, broken columns and the odd gibbet cage, spread along the walls.
  const cryptWanted = clamp(Math.round(floorArea / 340), 1, 6);
  let crypt = 0;
  for (const tile of wallTiles) {
    if (crypt >= cryptWanted) {
      break;
    }
    const kind = pick(rng, CRYPT_PROPS);
    const yaw = yawAlongWall(tile.side);
    // A coffin is 1.3 tiles long, so its neighbour along the wall has to be
    // free - otherwise two props would grow into each other.
    if (kind === 'sarcophagus') {
      const alongZ = tile.side === 'west' || tile.side === 'east';
      const besideIndex = (tile.row + (alongZ ? 1 : 0)) * cols + tile.col + (alongZ ? 0 : 1);
      if (mask[besideIndex] !== 1 || occupied.has(besideIndex)) {
        continue;
      }
      if (!addProp(kind, tile.col, tile.row, yaw)) {
        continue;
      }
      occupied.add(besideIndex);
      crypt += 1;
      continue;
    }
    if (addProp(kind, tile.col, tile.row, yaw)) {
      crypt += 1;
    }
  }

  /* --------------------------- storage clutter ---------------------------- */

  const neighbours: readonly (readonly [number, number])[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
  ];

  // Deliberately sparse now: one little storage corner per ~260 floor tiles,
  // two or three props each. Every prop is its own mesh, so this also protects
  // the frame rate on a phone.
  const clusters = clamp(Math.round(floorArea / 260), 1, 7);
  for (let cluster = 0; cluster < clusters; cluster += 1) {
    const anchor = pickFreeTile(rng, mask, cols, rows, occupied);
    if (!anchor) {
      continue;
    }
    addProp(pick(rng, CLUSTER_PROPS), anchor.col, anchor.row);
    const extras = 1 + randomInt(rng, 2);
    for (let extra = 0; extra < extras; extra += 1) {
      const offset = pick(rng, neighbours);
      addProp(pick(rng, CLUSTER_PROPS), anchor.col + offset[0], anchor.row + offset[1]);
    }
  }

  // A treasure corner now and then - a really big hall may hold two.
  const treasureCorners = floorArea > 1200 ? 2 : 1;
  for (let corner = 0; corner < treasureCorners; corner += 1) {
    if (rng() >= 0.5) {
      continue;
    }
    const spot = pickFreeTile(rng, mask, cols, rows, occupied);
    if (spot && addProp('chest', spot.col, spot.row)) {
      addProp('coins', spot.col, spot.row + 1);
      addProp('coins', spot.col + 1, spot.row);
    }
  }

  // Bones of the last adventurers, scattered over the floor.
  const bonePiles = 1 + randomInt(rng, 4);
  for (let pile = 0; pile < bonePiles; pile += 1) {
    const spot = pickFreeTile(rng, mask, cols, rows, occupied);
    if (spot) {
      addProp('bonePile', spot.col, spot.row);
    }
  }

  const rubble = 1 + randomInt(rng, 4);
  for (let piece = 0; piece < rubble; piece += 1) {
    const spot = pickFreeTile(rng, mask, cols, rows, occupied);
    if (spot) {
      addProp('rubble', spot.col, spot.row);
    }
  }

  return props;
}

/* --------------------------------- builder -------------------------------- */

/** One attempt: returns null when the shape does not survive the checks. */
function tryBuild(seed: number, kind: RoomKind, forceHall: boolean): RoomBlueprint | null {
  const rng = createRng(seed);
  const size = roomSize(rng, kind);
  const cols = size.innerCols + 2;
  const rows = size.innerRows + 2;
  if (cols > MAX_ROOM_COLS || rows > MAX_ROOM_ROWS) {
    return null;
  }

  const shape: RoomShape = forceHall ? 'hall' : pickShape(rng, kind);
  const mask = createMask(cols, rows);
  applyShape(rng, shape, mask, cols, rows);

  /* ------------------------------- doorways ------------------------------- */

  const sides: readonly DoorSide[] =
    kind === 'start' ? ['north'] : kind === 'end' ? ['south'] : ['north', 'south'];
  const doors: DoorSpan[] = [];
  for (const side of sides) {
    const candidates = doorCandidates(mask, cols, rows, side);
    if (candidates.length === 0) {
      return null;
    }
    const col = pickDoorColumn(rng, candidates, cols);
    const row = side === 'north' ? 0 : rows - 1;
    for (let offset = 0; offset < DOOR_WIDTH; offset += 1) {
      mask[row * cols + col + offset] = 1;
    }
    doors.push({ side, col, row, centerX: col + DOOR_WIDTH / 2 });
  }
  const southDoor = doors.find((door) => door.side === 'south') ?? null;
  const northDoor = doors.find((door) => door.side === 'north') ?? null;

  /* --------------------------- one connected room -------------------------- */

  const entry = southDoor
    ? { col: southDoor.col, row: rows - 2 }
    : findFreeNear(mask, cols, rows, cols / 2 - 0.5, rows / 2 - 0.5, null);
  if (!entry) {
    return null;
  }
  const reach = floodFill(mask, cols, rows, entry.col, entry.row, null);
  let reachedTotal = 0;
  for (let index = 0; index < reach.length; index += 1) {
    reachedTotal += reach[index] === 1 ? 1 : 0;
  }
  if (reachedTotal !== countFloor(mask)) {
    return null;
  }
  if (northDoor && reach[northDoor.col] !== 1) {
    return null;
  }

  /* ------------------------------ free spots ------------------------------- */

  const centerCell = findFreeNear(mask, cols, rows, cols / 2 - 0.5, rows / 2 - 0.5, null);
  if (!centerCell) {
    return null;
  }

  const reserved = new Set<number>();
  const reserve = (col: number, row: number, radius: number): void => {
    for (let r = row - radius; r <= row + radius; r += 1) {
      for (let c = col - radius; c <= col + radius; c += 1) {
        if (c >= 0 && r >= 0 && c < cols && r < rows) {
          reserved.add(r * cols + c);
        }
      }
    }
  };

  for (const door of doors) {
    const insideRow = door.side === 'north' ? 1 : rows - 2;
    for (let offset = 0; offset < DOOR_WIDTH; offset += 1) {
      reserved.add(door.row * cols + door.col + offset);
      reserve(door.col + offset, insideRow, 1);
    }
  }
  reserve(centerCell.col, centerCell.row, 1);

  const bossCell =
    findFreeNear(mask, cols, rows, cols / 2 - 0.5, rows * 0.42, reserved) ?? centerCell;
  reserve(bossCell.col, bossCell.row, 1);

  const portalTargets =
    kind === 'start'
      ? [
          { col: cols * 0.2, row: rows * 0.5 },
          { col: cols * 0.8, row: rows * 0.5 },
        ]
      : kind === 'end'
        ? [{ col: cols / 2 - 0.5, row: rows * 0.16 }]
        : [];
  const portalSpots: Point2[] = [];
  for (const target of portalTargets) {
    const cell = findFreeNear(mask, cols, rows, target.col, target.row, reserved);
    if (!cell) {
      return null;
    }
    reserve(cell.col, cell.row, 1);
    portalSpots.push(tileToWorld(cell.col, cell.row));
  }

  const spawn = southDoor
    ? { x: southDoor.centerX, z: rows - 1.5 }
    : tileToWorld(centerCell.col, centerCell.row);

  const wardenSpots: Point2[] = [];
  /** A big room has to hold up to eight wardens, so it needs enough free spots. */
  const wardenTarget = 10;
  const minSpawnDistance = 6.5;
  const minSpotDistance = 5;
  for (let attempt = 0; attempt < 900 && wardenSpots.length < wardenTarget; attempt += 1) {
    const col = 1 + randomInt(rng, cols - 2);
    const row = 1 + randomInt(rng, rows - 2);
    const index = row * cols + col;
    if (mask[index] !== 1 || reserved.has(index)) {
      continue;
    }
    if (
      northDoor &&
      row <= 2 &&
      col >= northDoor.col - 1 &&
      col <= northDoor.col + DOOR_WIDTH
    ) {
      continue;
    }
    const world = tileToWorld(col, row);
    if (Math.hypot(world.x - spawn.x, world.z - spawn.z) < minSpawnDistance) {
      continue;
    }
    if (wardenSpots.some((spot) => Math.hypot(spot.x - world.x, spot.z - world.z) < minSpotDistance)) {
      continue;
    }
    reserved.add(index);
    wardenSpots.push(world);
  }
  if (wardenSpots.length === 0 && kind !== 'start') {
    return null;
  }

  /* ------------------------------ decoration ------------------------------- */

  const wallProps = placeWallProps(rng, mask, cols, rows, doors);
  let floorProps = placeFloorProps(rng, mask, cols, rows, reserved);

  const bossSpot = tileToWorld(bossCell.col, bossCell.row);
  const solidCells = (props: readonly FloorProp[]): Set<number> => {
    const blocked = new Set<number>();
    for (const prop of props) {
      if (prop.solid) {
        blocked.add(prop.row * cols + prop.col);
      }
    }
    return blocked;
  };

  // Props may never cut the room apart or bury a spot we need.
  const stillReachable = (props: readonly FloorProp[]): boolean => {
    const opened = floodFill(mask, cols, rows, entry.col, entry.row, solidCells(props));
    if (northDoor && opened[northDoor.col] !== 1) {
      return false;
    }
    if (opened[bossCell.row * cols + bossCell.col] !== 1) {
      return false;
    }
    const spots = [...portalSpots, ...wardenSpots];
    for (const spot of spots) {
      const cell = Math.floor(spot.z) * cols + Math.floor(spot.x);
      if (opened[cell] !== 1) {
        return false;
      }
    }
    return true;
  };

  for (let guard = 0; guard < 24 && !stillReachable(floorProps); guard += 1) {
    const lastSolid = [...floorProps].reverse().find((prop) => prop.solid);
    if (!lastSolid) {
      break;
    }
    floorProps = floorProps.filter((prop) => prop !== lastSolid);
  }
  if (!stillReachable(floorProps)) {
    return null;
  }

  return {
    kind,
    shape,
    cols,
    rows,
    floor: mask,
    doors,
    wallProps,
    floorProps,
    spawn,
    center: tileToWorld(centerCell.col, centerCell.row),
    bossSpot,
    portalSpots,
    wardenSpots,
  };
}

/**
 * Builds the blueprint of one room. A few seeds produce shapes that cut the room
 * apart, so the generator simply tries the next salt - which keeps the result
 * deterministic for a given seed.
 */
export function createRoomBlueprint(seed: number, kind: RoomKind): RoomBlueprint {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const built = tryBuild(seed + attempt * 7919, kind, attempt >= 7);
    if (built) {
      return built;
    }
  }
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const built = tryBuild(seed + attempt * 104729, kind, true);
    if (built) {
      return built;
    }
  }
  throw new Error(`Room generation failed for seed ${seed} (${kind})`);
}

/* ------------------------------ floor layout ----------------------------- */

/** One room on the floor map (map tiles, y grows north). */
export interface FloorMapRoom {
  readonly index: number;
  readonly kind: RoomKind;
  /** South-west corner of the room on the map. */
  readonly x: number;
  readonly y: number;
  readonly cols: number;
  readonly rows: number;
}

/** A point on the floor map (map tiles). */
export interface MapPoint {
  readonly x: number;
  readonly y: number;
}

/** The corridor that links two rooms, as a polyline through empty space. */
export interface MapCorridor {
  readonly from: number;
  readonly to: number;
  readonly points: readonly MapPoint[];
}

export interface FloorLayout {
  readonly width: number;
  readonly height: number;
  readonly rooms: readonly FloorMapRoom[];
  readonly corridors: readonly MapCorridor[];
}

/** Empty band between two rooms in the same column. */
const CORRIDOR_LENGTH = 3;
/** Empty band between two columns. */
const COLUMN_GAP = 8;
/** How far a corridor stub reaches out of a doorway. */
const CORRIDOR_STUB = 1.5;
/** How far a room may drift sideways inside its column. */
const COLUMN_DRIFT = 2;

/** Middle of the doorway of one side (grid columns). */
function doorColumn(blueprint: RoomBlueprint, side: 'north' | 'south'): number {
  const door = blueprint.doors.find((entry) => entry.side === side);
  return door ? door.centerX : blueprint.cols / 2;
}

/**
 * Places every room of a floor on a schematic map - as close as possible to what
 * the dungeon really looks like:
 *
 * - The chain always runs upwards (that is the direction of the level), split
 *   into columns that alternate direction, so a floor with 27 rooms still makes
 *   a roughly square map.
 * - Inside a column the doorways line up, so the corridor becomes a straight
 *   shaft between two rooms.
 * - At a column turn the corridor runs through the empty band between the two
 *   columns, exactly like a real corridor.
 *
 * The result is a tile accurate plan: every room with its real outline (the same
 * tile mask the 3D room is built from) plus the corridors that connect them.
 */
export function createFloorLayout(blueprints: readonly RoomBlueprint[]): FloorLayout {
  if (blueprints.length === 0) {
    return { width: 0, height: 0, rooms: [], corridors: [] };
  }

  let widest = 0;
  let tallest = 0;
  for (const blueprint of blueprints) {
    widest = Math.max(widest, blueprint.cols);
    tallest = Math.max(tallest, blueprint.rows);
  }
  const total = blueprints.length;
  const stride = tallest + CORRIDOR_LENGTH;
  const columnCount = clamp(
    Math.round(Math.sqrt((total * stride) / Math.max(1, widest + COLUMN_GAP))),
    1,
    total,
  );
  const roomsPerColumn = Math.ceil(total / columnCount);

  // Height of every column, so up and down columns can share one top edge.
  const columnHeights: number[] = [];
  for (let column = 0; column < columnCount; column += 1) {
    let height = 0;
    for (let index = column * roomsPerColumn; index < (column + 1) * roomsPerColumn; index += 1) {
      const blueprint = blueprints[index];
      if (blueprint) {
        height += blueprint.rows + CORRIDOR_LENGTH;
      }
    }
    columnHeights.push(height);
  }
  const top = Math.max(...columnHeights);

  const rooms: FloorMapRoom[] = [];
  let maxRight = 0;
  let columnStart = 0;
  let currentColumn = -1;
  let goingUp = true;

  for (let index = 0; index < total; index += 1) {
    const blueprint = blueprints[index]!;
    const column = Math.floor(index / roomsPerColumn);
    const firstOfColumn = index % roomsPerColumn === 0;

    if (column !== currentColumn) {
      currentColumn = column;
      goingUp = column % 2 === 0;
      // Up columns grow from the bottom, down columns from the shared top edge.
      columnStart = index === 0 ? 0 : maxRight + COLUMN_GAP;
    }

    let x: number;
    let y: number;
    const previous = rooms[index - 1];
    const previousBlueprint = blueprints[index - 1];
    if (firstOfColumn || !previous || !previousBlueprint) {
      x = columnStart;
      y = goingUp ? 0 : top - blueprint.rows;
    } else {
      // Line the doorways up so the corridor is a straight shaft.
      const exitColumn = goingUp
        ? doorColumn(previousBlueprint, 'north')
        : doorColumn(previousBlueprint, 'south');
      const entryColumn = goingUp
        ? doorColumn(blueprint, 'south')
        : doorColumn(blueprint, 'north');
      x = previous.x + exitColumn - entryColumn;
      y = goingUp
        ? previous.y + previousBlueprint.rows + CORRIDOR_LENGTH
        : previous.y - blueprint.rows - CORRIDOR_LENGTH;
    }

    // The sideways drift stays inside the column band, so rooms never overlap.
    x = clamp(x, columnStart - COLUMN_DRIFT, columnStart + widest - COLUMN_DRIFT + 6);
    rooms.push({ index, kind: blueprint.kind, x, y, cols: blueprint.cols, rows: blueprint.rows });
    maxRight = Math.max(maxRight, x + blueprint.cols);
  }

  /* ------------------------------ corridors ------------------------------- */

  const corridors: MapCorridor[] = [];
  for (let index = 1; index < total; index += 1) {
    const previous = rooms[index - 1]!;
    const current = rooms[index]!;
    const previousBlueprint = blueprints[index - 1]!;
    const blueprint = blueprints[index]!;
    const previousColumn = Math.floor((index - 1) / roomsPerColumn);
    const currentColumn = Math.floor(index / roomsPerColumn);
    const previousGoingUp = previousColumn % 2 === 0;
    // The chain always leaves through the north gate; on a column that runs
    // downwards that is the same doorway, just seen from the other side.
    const exitSide: 'north' | 'south' = previousGoingUp ? 'north' : 'south';
    const entrySide: 'north' | 'south' = exitSide === 'north' ? 'south' : 'north';

    const startX = previous.x + doorColumn(previousBlueprint, exitSide);
    const startY = exitSide === 'north' ? previous.y + previous.rows : previous.y;
    const endX = current.x + doorColumn(blueprint, entrySide);
    const endY = entrySide === 'north' ? current.y + current.rows : current.y;
    const exitOut = exitSide === 'north' ? 1 : -1;
    const entryOut = entrySide === 'north' ? 1 : -1;

    if (previousColumn === currentColumn) {
      // Same column: a short shaft through the empty band between the rooms.
      const midY = (startY + endY) / 2;
      corridors.push({
        from: index - 1,
        to: index,
        points: [
          { x: startX, y: startY },
          { x: startX, y: midY },
          { x: endX, y: midY },
          { x: endX, y: endY },
        ],
      });
      continue;
    }

    // Column turn: out of the doorway, sideways through the empty band between
    // the two columns, then into the other doorway.
    const shaftX = (previous.x + previous.cols + current.x) / 2;
    const startStub = startY + exitOut * CORRIDOR_STUB;
    const endStub = endY + entryOut * CORRIDOR_STUB;
    corridors.push({
      from: index - 1,
      to: index,
      points: [
        { x: startX, y: startY },
        { x: startX, y: startStub },
        { x: shaftX, y: startStub },
        { x: shaftX, y: endStub },
        { x: endX, y: endStub },
        { x: endX, y: endY },
      ],
    });
  }

  /* ---------------------------- normalize map ------------------------------ */

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = 0;
  let maxY = 0;
  for (const room of rooms) {
    minX = Math.min(minX, room.x);
    minY = Math.min(minY, room.y);
    maxX = Math.max(maxX, room.x + room.cols);
    maxY = Math.max(maxY, room.y + room.rows);
  }
  for (const corridor of corridors) {
    for (const point of corridor.points) {
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
    }
  }

  return {
    width: maxX - minX,
    height: maxY - minY,
    rooms: rooms.map((room) => ({ ...room, x: room.x - minX, y: room.y - minY })),
    corridors: corridors.map((corridor) => ({
      ...corridor,
      points: corridor.points.map((point) => ({ x: point.x - minX, y: point.y - minY })),
    })),
  };
}

