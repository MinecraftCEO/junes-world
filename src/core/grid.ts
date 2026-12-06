/**
 * Dungeon Starter 3D - tile grid and circle collision.
 *
 * Pure logic only: no three.js and no DOM, so movement rules stay predictable
 * and can be reused by any renderer.
 *
 * World space: one tile is one world unit. Tile (col, row) covers the square
 * from (col, row) to (col + 1, row + 1) on the X/Z plane.
 */

export const TILE_FLOOR = 0;
export const TILE_WALL = 1;
export const TILE_DOOR = 2;
/** Walkable floor that a solid prop (barrel, crates, chest) occupies. */
export const TILE_PROP = 3;

export type TileKind = typeof TILE_FLOOR | typeof TILE_WALL | typeof TILE_DOOR | typeof TILE_PROP;

export interface DungeonGrid {
  readonly cols: number;
  readonly rows: number;
  /** Row major tile kinds, one byte per tile. */
  readonly tiles: Uint8Array;
}

export interface Point2 {
  x: number;
  z: number;
}

export interface MoveResult extends Point2 {
  /** True when the wall stopped the move on that axis. */
  blockedX: boolean;
  blockedZ: boolean;
}

/** Builds an empty (fully walkable) grid. */
export function createGrid(cols: number, rows: number): DungeonGrid {
  return {
    cols: Math.max(1, Math.floor(cols)),
    rows: Math.max(1, Math.floor(rows)),
    tiles: new Uint8Array(Math.max(1, Math.floor(cols)) * Math.max(1, Math.floor(rows))),
  };
}

export function isInside(grid: DungeonGrid, col: number, row: number): boolean {
  return col >= 0 && row >= 0 && col < grid.cols && row < grid.rows;
}

/** Tile kind at a cell. Anything outside the grid counts as a wall. */
export function getTile(grid: DungeonGrid, col: number, row: number): TileKind {
  if (!isInside(grid, col, row)) {
    return TILE_WALL;
  }
  const value = grid.tiles[row * grid.cols + col];
  return value === undefined ? TILE_WALL : (value as TileKind);
}

export function setTile(grid: DungeonGrid, col: number, row: number, kind: TileKind): void {
  if (!isInside(grid, col, row)) {
    return;
  }
  grid.tiles[row * grid.cols + col] = kind;
}

/** Walls and closed doors both block movement. */
export function isSolid(grid: DungeonGrid, col: number, row: number): boolean {
  return getTile(grid, col, row) !== TILE_FLOOR;
}

export function isDoor(grid: DungeonGrid, col: number, row: number): boolean {
  return getTile(grid, col, row) === TILE_DOOR;
}

/** True when the tile is real stone (wall, closed door) - props do not count. */
export function isStone(grid: DungeonGrid, col: number, row: number): boolean {
  const tile = getTile(grid, col, row);
  return tile === TILE_WALL || tile === TILE_DOOR;
}

/**
 * True when a wall tile has to run along X (its big face looks north / south).
 *
 * Wall pieces cover exactly one tile, so only their facing matters: pick the
 * axis on which the walkable room lies. Corner tiles without any walkable
 * neighbour keep the default, because they are hidden inside the wall ring.
 */
export function wallRunsAlongX(grid: DungeonGrid, col: number, row: number): boolean {
  const openNS = !isStone(grid, col, row - 1) || !isStone(grid, col, row + 1);
  const openEW = !isStone(grid, col - 1, row) || !isStone(grid, col + 1, row);
  return openNS || !openEW;
}

/** Center of a tile in world space. */
export function tileCenter(col: number, row: number): Point2 {
  return { x: col + 0.5, z: row + 0.5 };
}

/**
 * Circle against one tile square (closest point test). A circle that only
 * touches the border counts as a hit, which keeps the player off the walls.
 */
export function circleIntersectsTile(
  x: number,
  z: number,
  radius: number,
  col: number,
  row: number,
): boolean {
  const nearestX = Math.min(Math.max(x, col), col + 1);
  const nearestZ = Math.min(Math.max(z, row), row + 1);
  const dx = x - nearestX;
  const dz = z - nearestZ;
  return dx * dx + dz * dz < radius * radius;
}

/** True when a circle at (x, z) overlaps any blocking tile. */
export function collides(grid: DungeonGrid, x: number, z: number, radius: number): boolean {
  const minCol = Math.floor(x - radius);
  const maxCol = Math.floor(x + radius);
  const minRow = Math.floor(z - radius);
  const maxRow = Math.floor(z + radius);

  for (let row = minRow; row <= maxRow; row += 1) {
    for (let col = minCol; col <= maxCol; col += 1) {
      if (!isSolid(grid, col, row)) {
        continue;
      }
      if (circleIntersectsTile(x, z, radius, col, row)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Moves a circle by (deltaX, deltaZ) and slides along walls.
 *
 * Each axis is swept on its own in small steps: the circle moves as close to the
 * obstacle as possible and then stops, which is what makes the player glide
 * along a wall instead of sticking to it. Small steps also make tunnelling
 * impossible, even if a frame delivers a large delta.
 */
export function moveWithSliding(
  grid: DungeonGrid,
  x: number,
  z: number,
  deltaX: number,
  deltaZ: number,
  radius: number,
): MoveResult {
  /** Finest sweep step in world units (2 cm keeps the stop visually flush). */
  const stepSize = 0.02;
  /** A single call never travels further than this, whatever the delta says. */
  const maxDistance = 8;

  let nextX = x;
  let nextZ = z;
  let blockedX = false;
  let blockedZ = false;

  let remainingX = Math.max(-maxDistance, Math.min(maxDistance, deltaX));
  while (Math.abs(remainingX) > 1e-9) {
    const step = Math.sign(remainingX) * Math.min(Math.abs(remainingX), stepSize);
    if (collides(grid, nextX + step, nextZ, radius)) {
      blockedX = true;
      break;
    }
    nextX += step;
    remainingX -= step;
  }

  let remainingZ = Math.max(-maxDistance, Math.min(maxDistance, deltaZ));
  while (Math.abs(remainingZ) > 1e-9) {
    const step = Math.sign(remainingZ) * Math.min(Math.abs(remainingZ), stepSize);
    if (collides(grid, nextX, nextZ + step, radius)) {
      blockedZ = true;
      break;
    }
    nextZ += step;
    remainingZ -= step;
  }

  return { x: nextX, z: nextZ, blockedX, blockedZ };
}
