/**
 * Dungeon Starter 3D - camera collision helper.
 *
 * The follow camera sits behind and above the player, which means a wall can end
 * up between the camera and the character. This module walks the line from the
 * character to the wanted camera spot and reports the furthest point that is not
 * hidden behind stone, so the camera glides in front of walls instead of looking
 * through them.
 *
 * Pure numbers only: no three.js, no DOM.
 */
import { isInside, isStone } from '../core/grid';
import type { DungeonGrid } from '../core/grid';

export interface CameraSample {
  /** 0 = at the focus point, 1 = the wanted camera position. */
  x: number;
  y: number;
  z: number;
}

export interface PullInResult {
  /** Fraction of the wanted distance that stays visible (0.15 .. 1). */
  factor: number;
  /** True when a wall forced the camera closer. */
  blocked: boolean;
}

/**
 * Gap between the invisible ceiling and the wall crown. Keeping the camera a
 * little below the top of the walls stops it from peeking over them into the
 * dark void outside the dungeon.
 */
export const CEILING_MARGIN = 0.2;

/** Vertical window the follow camera may use. */
export interface CameraHeightRange {
  /** Lowest height (just above the floor). */
  min: number;
  /** Highest height (just under the invisible ceiling). */
  max: number;
}

/**
 * Height window of the 3D camera: above the floor, below the invisible ceiling
 * that sits on the wall crown. The isometric overview ignores it, because it
 * has to look into the room from far above.
 */
export function cameraHeightRange(wallHeight: number, minHeight: number): CameraHeightRange {
  return { min: minHeight, max: Math.max(minHeight + 0.4, wallHeight - CEILING_MARGIN) };
}

/** Pushes a camera height into the window (ceiling / floor clamp). */
export function clampCameraHeight(y: number, range: CameraHeightRange): number {
  if (y < range.min) {
    return range.min;
  }
  if (y > range.max) {
    return range.max;
  }
  return y;
}

/** Samples taken along the camera boom (higher = smoother pull in). */
const SAMPLES = 32;
/** The camera never comes closer than this share of its distance. */
const MIN_FACTOR = 0.16;

/**
 * True when the given point is inside solid stone. Props (barrels, crates) do
 * not count - only walls and closed doors may pull the camera in. Anything
 * outside the room counts as free space, so the camera may hover over the dark
 * base plate.
 */
function hitsStone(grid: DungeonGrid, x: number, y: number, z: number, wallHeight: number): boolean {
  if (y >= wallHeight) {
    return false;
  }
  const col = Math.floor(x);
  const row = Math.floor(z);
  if (!isInside(grid, col, row)) {
    return false;
  }
  return isStone(grid, col, row);
}

export function pullInCamera(
  grid: DungeonGrid,
  focus: CameraSample,
  desired: CameraSample,
  wallHeight: number,
): PullInResult {
  let lastFree = MIN_FACTOR;

  for (let step = 1; step <= SAMPLES; step += 1) {
    const factor = step / SAMPLES;
    if (factor < MIN_FACTOR) {
      lastFree = factor;
      continue;
    }
    const x = focus.x + (desired.x - focus.x) * factor;
    const y = focus.y + (desired.y - focus.y) * factor;
    const z = focus.z + (desired.z - focus.z) * factor;
    if (hitsStone(grid, x, y, z, wallHeight)) {
      return { factor: lastFree, blocked: true };
    }
    lastFree = factor;
  }

  return { factor: 1, blocked: false };
}
