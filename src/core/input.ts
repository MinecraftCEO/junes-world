/**
 * Dungeon Starter 3D - input mapping helpers.
 *
 * Pure functions that turn raw keys and the virtual stick into one movement
 * intent. The input mode decides what the HUD shows (key badges or touch only).
 */

export type InputMode = 'keyboard' | 'touch';

export interface MoveVector {
  x: number;
  z: number;
}

/** North is -Z, so the key that walks "up" the screen reduces Z. */
const KEY_DIRECTIONS: Readonly<Record<string, MoveVector>> = {
  w: { x: 0, z: -1 },
  arrowup: { x: 0, z: -1 },
  s: { x: 0, z: 1 },
  arrowdown: { x: 0, z: 1 },
  a: { x: -1, z: 0 },
  arrowleft: { x: -1, z: 0 },
  d: { x: 1, z: 0 },
  arrowright: { x: 1, z: 0 },
};

/** Keys that count as "the player uses a keyboard right now". */
export const MOVEMENT_KEYS: readonly string[] = Object.keys(KEY_DIRECTIONS);

/** Keys that turn the 3D camera left / right. */
export const CAMERA_TURN_KEYS: readonly string[] = ['q', 'e'];

/** The ultimate can be fired with 6 or with R. */
export const ULTIMA_KEYS: readonly string[] = ['6', 'r'];

export const SKILL_KEY_COUNT = 6;

/** Joystick values below this are treated as centered. */
export const STICK_DEAD_ZONE = 0.16;

/** Movement intent of the currently pressed movement keys. */
export function keyboardMoveVector(keys: ReadonlySet<string>): MoveVector {
  let x = 0;
  let z = 0;
  for (const key of keys) {
    const direction = KEY_DIRECTIONS[key.toLowerCase()];
    if (!direction) {
      continue;
    }
    x += direction.x;
    z += direction.z;
  }
  return clampLength({ x, z });
}

/**
 * Combines keyboard and stick input. The stick wins while it is pushed, so a
 * touch player never fights with a stuck key state.
 */
export function mergeMoveVectors(keyboard: MoveVector, stick: MoveVector): MoveVector {
  if (Math.hypot(stick.x, stick.z) >= STICK_DEAD_ZONE) {
    return clampLength(stick);
  }
  return clampLength(keyboard);
}

/** Shortens a vector to a maximum length of 1 (so diagonal is not faster). */
export function clampLength(vector: MoveVector, maxLength = 1): MoveVector {
  const length = Math.hypot(vector.x, vector.z);
  if (length <= maxLength || length === 0) {
    return vector;
  }
  const scale = maxLength / length;
  return { x: vector.x * scale, z: vector.z * scale };
}

/**
 * Turns a screen space move vector into world space for an orbited 3D camera.
 * Screen up always walks away from the camera, screen right always walks to the
 * right of the screen - exactly like in World of Warcraft, no matter where the
 * camera currently looks.
 */
export function rotateMoveVector(move: MoveVector, yaw: number): MoveVector {
  if (yaw === 0) {
    return move;
  }
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return {
    x: move.x * cos + move.z * sin,
    z: -move.x * sin + move.z * cos,
  };
}

/**
 * Direction the camera keys want to turn: +1 = left, -1 = right, 0 = no turn.
 * Pure so the headless check can verify the Q / E mapping.
 */
export function cameraTurnRate(keys: ReadonlySet<string>): number {
  let rate = 0;
  if (keys.has('q')) {
    rate += 1;
  }
  if (keys.has('e')) {
    rate -= 1;
  }
  return rate;
}

/** Skill slot of a pressed key, or null when the key is not a skill key. */
export function skillIndexFor(key: string): number | null {
  const normalized = key.toLowerCase();
  if (normalized.length !== 1) {
    return null;
  }
  const digit = Number.parseInt(normalized, 10);
  if (!Number.isFinite(digit) || digit < 1 || digit > SKILL_KEY_COUNT) {
    return null;
  }
  return digit - 1;
}

/** True when the key should fire the ultimate (6 or R). */
export function isUltimaKey(key: string): boolean {
  return ULTIMA_KEYS.includes(key.toLowerCase());
}

/**
 * Guesses the input mode of the device before the first real input arrives.
 * Coarse pointers (phones, tablets) start in touch mode, everything else in
 * keyboard mode; the first real input always overrides the guess.
 */
export function detectInitialInputMode(): InputMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'keyboard';
  }
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const noHover = window.matchMedia('(hover: none)').matches;
  return coarse && noHover ? 'touch' : 'keyboard';
}
