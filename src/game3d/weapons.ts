/**
 * Dungeon Starter 3D - weapons in hand.
 *
 * The KayKit Adventurer and Skeleton rigs carry two sockets: `handslot.l` and
 * `handslot.r`. This module loads one small glTF per weapon, keeps the scene as a
 * template and hangs a clone into the matching socket of a character - hero or
 * skeleton, both use the same rig.
 *
 * The grip data is the only tricky part: a socket's local +Y points forward and
 * its local +Z points up, so a weapon needs one quarter turn to stand upright in
 * the fist instead of pointing at the horizon.
 */
import type { Mesh, Object3D } from 'three';
import { WEAPON_IDS } from '../core/gear';
import type { Hand, WeaponHold, WeaponId } from '../core/gear';
import { loadGltf } from './kaykit';

/** Assets live in /public, so Vite serves them without hashing. */
const BASE = `${import.meta.env.BASE_URL}assets/kaykit`;

/** One weapon model per id (all from the KayKit Adventurer pack). */
export const WEAPON_ASSET_PATHS: Readonly<Record<WeaponId, string>> = {
  sword: `${BASE}/weapons/sword_1handed.gltf`,
  swordTwoHanded: `${BASE}/weapons/sword_2handed.gltf`,
  axeOne: `${BASE}/weapons/axe_1handed.gltf`,
  axeTwo: `${BASE}/weapons/axe_2handed.gltf`,
  dagger: `${BASE}/weapons/dagger.gltf`,
  staff: `${BASE}/weapons/staff.gltf`,
  wand: `${BASE}/weapons/wand.gltf`,
  bow: `${BASE}/weapons/bow_withString.gltf`,
  arrow: `${BASE}/weapons/arrow_bow.gltf`,
  shieldRound: `${BASE}/weapons/shield_round.gltf`,
  shieldBarbarian: `${BASE}/weapons/shield_round_barbarian.gltf`,
  spellbook: `${BASE}/weapons/spellbook_open.gltf`,
  smokebomb: `${BASE}/weapons/smokebomb.gltf`,
};

/** How a weapon sits in a hand: socket local rotation, offset and scale. */
export interface WeaponGrip {
  readonly rotation: readonly [number, number, number];
  /** Socket local offset; +Z is "up" in a socket, +Y is "away from the palm". */
  readonly offset?: readonly [number, number, number];
  readonly scale?: number;
}

const QUARTER = Math.PI / 2;

export const WEAPON_GRIPS: Readonly<Record<WeaponId, WeaponGrip>> = {
  // Blades, axes and staves are modelled with the grip at the origin and the
  // steel along +Y, so this one turn makes them stand up in the hand.
  sword: { rotation: [QUARTER, 0, 0] },
  swordTwoHanded: { rotation: [QUARTER, 0, 0] },
  axeOne: { rotation: [QUARTER, 0, 0] },
  axeTwo: { rotation: [QUARTER, 0, 0] },
  dagger: { rotation: [QUARTER, 0, 0] },
  staff: { rotation: [QUARTER, 0, 0], offset: [0, 0, 0.12] },
  wand: { rotation: [QUARTER, 0, 0] },
  // The bow runs along its own Z axis, and a socket's Z already points up, so it
  // needs no turn at all - just a little lift so it clears the fist.
  bow: { rotation: [0, 0, 0], offset: [0, 0, 0.1] },
  // Arrow and shields face forward, which is the other quarter turn.
  arrow: { rotation: [-QUARTER, 0, 0] },
  shieldRound: { rotation: [-QUARTER, 0, 0], offset: [0, 0, 0.06] },
  shieldBarbarian: { rotation: [-QUARTER, 0, 0], offset: [0, 0, 0.06] },
  // Book and bomb are held flat, exactly as they are modelled.
  spellbook: { rotation: [0, 0, 0] },
  smokebomb: { rotation: [0, 0, 0] },
};

export interface WeaponModels {
  /** One loaded scene per weapon id (missing when a file could not be read). */
  readonly scenes: Readonly<Partial<Record<WeaponId, Object3D>>>;
  /** Number of weapons that could not be loaded at all. */
  readonly fallbackCount: number;
}

let cachedModels: Promise<WeaponModels> | null = null;

/** Loads every weapon once per session and keeps the scenes as templates. */
export function loadWeaponModels(): Promise<WeaponModels> {
  cachedModels ??= (async () => {
    const loaded = await Promise.all(
      WEAPON_IDS.map(async (id) => [id, await loadGltf(WEAPON_ASSET_PATHS[id])] as const),
    );
    const scenes: Partial<Record<WeaponId, Object3D>> = {};
    let fallbackCount = 0;
    for (const [id, gltf] of loaded) {
      if (gltf) {
        scenes[id] = gltf.scene;
      } else {
        fallbackCount += 1;
      }
    }
    return { scenes, fallbackCount };
  })();
  return cachedModels;
}

/** Bone name of one hand in the KayKit rig. */
function handSocketName(hand: Hand): string {
  return hand === 'left' ? 'handslot.l' : 'handslot.r';
}

/** Lower case, letters and digits only - so "handslot.r" and "handslotr" match. */
function normaliseName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Finds the weapon socket of a rig.
 *
 * three.js strips the dots out of glTF node names while loading
 * (`handslot.r` becomes `handslotr`) but keeps the original spelling in
 * `userData.name`. Both are compared here - without this a weapon silently
 * stayed in the void and the hero walked around empty handed.
 */
export function findHandSocket(model: Object3D, hand: Hand): Object3D | null {
  const wanted = normaliseName(handSocketName(hand));
  let socket: Object3D | null = null;
  model.traverse((child) => {
    if (socket) {
      return;
    }
    const original = typeof child.userData.name === 'string' ? child.userData.name : '';
    if (normaliseName(original) === wanted || normaliseName(child.name) === wanted) {
      socket = child;
    }
  });
  return socket;
}

/** Hangs one weapon into the socket of a cloned character model. */
export function attachWeapon(
  model: Object3D,
  hold: WeaponHold,
  models: WeaponModels,
): Object3D | null {
  const scene = models.scenes[hold.weapon];
  if (!scene) {
    return null;
  }
  const slot = findHandSocket(model, hold.hand);
  if (!slot) {
    console.warn(
      `[DungeonStarter] "${hold.weapon}" found no ${handSocketName(hold.hand)} on this model.`,
    );
    return null;
  }

  const grip = WEAPON_GRIPS[hold.weapon];
  const weapon = scene.clone(true);
  weapon.name = `weapon-${hold.weapon}`;
  weapon.userData.kaykitWeapon = hold.weapon;
  const offset = grip.offset ?? [0, 0, 0];
  weapon.position.set(offset[0], offset[1], offset[2]);
  weapon.rotation.set(grip.rotation[0], grip.rotation[1], grip.rotation[2]);
  if (grip.scale !== undefined && grip.scale !== 1) {
    weapon.scale.multiplyScalar(grip.scale);
  }
  weapon.traverse((child) => {
    const mesh = child as Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = false;
    }
  });
  slot.add(weapon);
  return weapon;
}

/** Equips a whole loadout; returns what was attached so it can be removed again. */
export function equipWeapons(
  model: Object3D,
  holds: readonly WeaponHold[],
  models: WeaponModels,
): Object3D[] {
  const attached: Object3D[] = [];
  for (const hold of holds) {
    const weapon = attachWeapon(model, hold, models);
    if (weapon) {
      attached.push(weapon);
    }
  }
  return attached;
}

/** Removes weapons that were attached earlier. Geometry and material are shared. */
export function unequipWeapons(attached: readonly Object3D[]): void {
  for (const weapon of attached) {
    weapon.removeFromParent();
  }
}
