/**
 * Dungeon Starter 3D - tile pathfinding (A*).
 *
 * Pure logic: all it needs is the grid from `src/core/grid.ts`. Auto fight uses
 * it because walking in a straight line means running into barrels, pillars and
 * walls - the hero then slid along the stone and looked stuck.
 *
 * Rules that keep the hero out of trouble:
 * - only TILE_FLOOR is walkable (stone, closed doors and props block),
 * - diagonal steps need both side tiles free, so a body never clips a corner,
 * - the finished path is smoothed with a line-of-sight test (a circle of the
 *   hero radius has to fit along the shortcut), which removes the tile zigzag.
 */
import { collides, getTile, isInside, tileCenter, TILE_FLOOR } from './grid';
import type { DungeonGrid, Point2 } from './grid';

export interface PathOptions {
  /** Circle radius that has to fit along every step (0 = tile centers only). */
  readonly radius?: number;
  /** Safety cap on expanded tiles. */
  readonly maxNodes?: number;
}

/** One walkable tile of the grid. */
export interface TileCell {
  readonly col: number;
  readonly row: number;
}

/** True when a tile exists and is plain floor. */
export function isWalkableTile(grid: DungeonGrid, col: number, row: number): boolean {
  return isInside(grid, col, row) && getTile(grid, col, row) === TILE_FLOOR;
}

function clampTile(value: number, size: number): number {
  return Math.min(size - 1, Math.max(0, Math.floor(value)));
}

/** Nearest walkable tile around a wanted tile (spiral, null when none exists). */
function nearestWalkable(
  grid: DungeonGrid,
  wantCol: number,
  wantRow: number,
  rings: number,
): TileCell | null {
  for (let ring = 0; ring <= rings; ring += 1) {
    for (let row = wantRow - ring; row <= wantRow + ring; row += 1) {
      for (let col = wantCol - ring; col <= wantCol + ring; col += 1) {
        const onRing = Math.max(Math.abs(col - wantCol), Math.abs(row - wantRow)) === ring;
        if (!onRing) {
          continue;
        }
        if (isWalkableTile(grid, col, row)) {
          return { col, row };
        }
      }
    }
  }
  return null;
}

/** True when a circle can travel from a to b without touching stone or props. */
export function lineFree(grid: DungeonGrid, a: Point2, b: Point2, radius = 0): boolean {
  const distance = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.max(1, Math.ceil(distance / 0.2));
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;
    if (collides(grid, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, radius)) {
      return false;
    }
  }
  return true;
}

/** Minimal binary min-heap over tile indices, ordered by f score. */
class ScoreHeap {
  private readonly items: number[] = [];
  private readonly scores: Float32Array;

  constructor(scores: Float32Array) {
    this.scores = scores;
  }

  get size(): number {
    return this.items.length;
  }

  private scoreAt(index: number): number {
    return this.scores[this.items[index]!] ?? Number.POSITIVE_INFINITY;
  }

  push(tile: number): void {
    this.items.push(tile);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.scoreAt(parent) <= this.scoreAt(index)) {
        break;
      }
      const swap = this.items[parent]!;
      this.items[parent] = this.items[index]!;
      this.items[index] = swap;
      index = parent;
    }
  }

  pop(): number {
    const top = this.items[0]!;
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < this.items.length && this.scoreAt(left) < this.scoreAt(smallest)) {
          smallest = left;
        }
        if (right < this.items.length && this.scoreAt(right) < this.scoreAt(smallest)) {
          smallest = right;
        }
        if (smallest === index) {
          break;
        }
        const swap = this.items[smallest]!;
        this.items[smallest] = this.items[index]!;
        this.items[index] = swap;
        index = smallest;
      }
    }
    return top;
  }
}

/** Step directions of the search: 4 straight, 4 diagonal (no corner cutting). */
const NEIGHBOURS: readonly (readonly [number, number, number])[] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/** Octile distance: the cheapest possible length on this grid. */
function heuristic(col: number, row: number, goalCol: number, goalRow: number): number {
  const dx = Math.abs(col - goalCol);
  const dy = Math.abs(row - goalRow);
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
}

/** Drops waypoints that the hero can skip without touching anything. */
function smoothPath(
  grid: DungeonGrid,
  from: Point2,
  points: readonly Point2[],
  radius: number,
): Point2[] {
  const result: Point2[] = [];
  let anchor = from;
  let index = 0;
  while (index < points.length) {
    let farthest = index;
    for (let candidate = points.length - 1; candidate >= index; candidate -= 1) {
      const point = points[candidate];
      if (point && lineFree(grid, anchor, point, radius)) {
        farthest = candidate;
        break;
      }
    }
    const next = points[farthest];
    if (!next) {
      break;
    }
    result.push(next);
    anchor = next;
    index = farthest + 1;
  }
  return result;
}

/**
 * A* from one world position to another. Returns the waypoints the walker has to
 * touch (start tile excluded, goal included when the circle fits). An empty list
 * means "no way through" - or that the hero already stands on the goal.
 */
export function findPath(
  grid: DungeonGrid,
  start: Point2,
  goal: Point2,
  options: PathOptions = {},
): Point2[] {
  const radius = Math.max(0, options.radius ?? 0);
  const maxNodes = options.maxNodes ?? 20000;
  const total = grid.cols * grid.rows;
  if (total <= 0) {
    return [];
  }

  const startCell = nearestWalkable(
    grid,
    clampTile(start.x, grid.cols),
    clampTile(start.z, grid.rows),
    3,
  );
  const goalCell = nearestWalkable(
    grid,
    clampTile(goal.x, grid.cols),
    clampTile(goal.z, grid.rows),
    8,
  );
  if (!startCell || !goalCell) {
    return [];
  }

  const startIndex = startCell.row * grid.cols + startCell.col;
  const goalIndex = goalCell.row * grid.cols + goalCell.col;
  if (startIndex === goalIndex) {
    const center = tileCenter(goalCell.col, goalCell.row);
    return [lineFree(grid, start, goal, radius) ? { x: goal.x, z: goal.z } : center];
  }

  const gScore = new Float32Array(total).fill(Number.POSITIVE_INFINITY);
  const fScore = new Float32Array(total).fill(Number.POSITIVE_INFINITY);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const open = new ScoreHeap(fScore);

  gScore[startIndex] = 0;
  fScore[startIndex] = heuristic(startCell.col, startCell.row, goalCell.col, goalCell.row);
  open.push(startIndex);

  let expanded = 0;
  while (open.size > 0 && expanded < maxNodes) {
    const current = open.pop();
    if (closed[current] === 1) {
      continue;
    }
    closed[current] = 1;
    expanded += 1;
    if (current === goalIndex) {
      break;
    }

    const col = current % grid.cols;
    const row = (current - col) / grid.cols;
    const currentCost = gScore[current] ?? Number.POSITIVE_INFINITY;

    for (const [deltaCol, deltaRow, cost] of NEIGHBOURS) {
      const nextCol = col + deltaCol;
      const nextRow = row + deltaRow;
      if (!isWalkableTile(grid, nextCol, nextRow)) {
        continue;
      }
      if (deltaCol !== 0 && deltaRow !== 0) {
        // No corner cutting: both side tiles have to be free as well.
        if (
          !isWalkableTile(grid, col + deltaCol, row) ||
          !isWalkableTile(grid, col, row + deltaRow)
        ) {
          continue;
        }
      }
      const next = nextRow * grid.cols + nextCol;
      if (closed[next] === 1) {
        continue;
      }
      const tentative = currentCost + cost;
      if (tentative >= (gScore[next] ?? Number.POSITIVE_INFINITY)) {
        continue;
      }
      cameFrom[next] = current;
      gScore[next] = tentative;
      fScore[next] = tentative + heuristic(nextCol, nextRow, goalCell.col, goalCell.row);
      open.push(next);
    }
  }

  if (closed[goalIndex] !== 1) {
    return [];
  }

  // Walk the parent chain back to the start and turn it into world points.
  const cells: TileCell[] = [];
  let node = goalIndex;
  while (node !== -1 && node !== startIndex) {
    const col = node % grid.cols;
    cells.push({ col, row: (node - col) / grid.cols });
    node = cameFrom[node] ?? -1;
  }
  cells.reverse();

  const points = cells.map((cell) => tileCenter(cell.col, cell.row));
  const lastPoint = points[points.length - 1];
  // The goal may sit a step beside the tile center - take it when it fits.
  if (lastPoint && lineFree(grid, lastPoint, goal, radius)) {
    points.push({ x: goal.x, z: goal.z });
  }

  return smoothPath(grid, start, points, radius);
}


/* ------------------------------- following ------------------------------- */

/** A path plus the waypoint the walker is heading for. */
export interface PathTracker {
  path: Point2[];
  goal: Point2 | null;
  index: number;
  /** Seconds since the last search: a moving goal needs a fresh path now and then. */
  age: number;
}

/** A moving goal is re-searched at least this often (seconds). */
export const PATH_REFRESH_SECONDS = 0.6;
/** A goal that moved further than this (world units) is worth a fresh search. */
export const PATH_GOAL_TOLERANCE = 0.9;

export function createPathTracker(): PathTracker {
  return { path: [], goal: null, index: 0, age: 0 };
}

/** Forgets the current path (room change, dead end, auto fight switched off). */
export function resetPath(tracker: PathTracker): void {
  tracker.path = [];
  tracker.goal = null;
  tracker.index = 0;
  tracker.age = 0;
}

export function advancePath(tracker: PathTracker, dt: number): void {
  tracker.age += Math.max(0, dt);
}

/** True when the tracker should search again for this goal. */
export function needsRepath(tracker: PathTracker, goal: Point2): boolean {
  if (tracker.age >= PATH_REFRESH_SECONDS || tracker.index >= tracker.path.length) {
    return true;
  }
  const known = tracker.goal;
  if (!known) {
    return true;
  }
  return Math.hypot(known.x - goal.x, known.z - goal.z) > PATH_GOAL_TOLERANCE;
}

/** Searches a fresh path and starts at its first waypoint. */
export function repath(
  grid: DungeonGrid,
  tracker: PathTracker,
  start: Point2,
  goal: Point2,
  options: PathOptions = {},
): void {
  tracker.path = findPath(grid, start, goal, options);
  tracker.goal = { x: goal.x, z: goal.z };
  tracker.index = 0;
  tracker.age = 0;
}

/**
 * Direction toward the next waypoint (null when the path is finished or empty).
 * Waypoints the walker already stands on are skipped.
 */
export function stepPath(
  tracker: PathTracker,
  x: number,
  z: number,
  reach = 0.45,
): Point2 | null {
  while (tracker.index < tracker.path.length) {
    const waypoint = tracker.path[tracker.index];
    if (!waypoint) {
      tracker.index += 1;
      continue;
    }
    const dx = waypoint.x - x;
    const dz = waypoint.z - z;
    const distance = Math.hypot(dx, dz);
    if (distance <= reach) {
      tracker.index += 1;
      continue;
    }
    return { x: dx / distance, z: dz / distance };
  }
  return null;
}

