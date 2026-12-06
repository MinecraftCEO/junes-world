/**
 * Dungeon Starter 3D - the attack animation library.
 *
 * Three KayKit `Rig_Medium` files carry the whole combat set: one and two handed
 * swings, dual wield stabs, bow and magic casts - plus the skeleton deaths. They
 * are loaded lazily (about 3 MB together) and shared by the hero and every
 * monster, because all of them use the same skeleton.
 */
import type { AnimationClip } from 'three';
import type { AttackStyle } from '../core/gear';
import { loadGltf, UNIT_ASSET_PATHS } from './kaykit';

/** Which clips belong to one attack style (the game picks one at random). */
export const ATTACK_CLIPS: Readonly<Record<AttackStyle, readonly string[]>> = {
  oneHanded: [
    'Melee_1H_Attack_Chop',
    'Melee_1H_Attack_Slice_Diagonal',
    'Melee_1H_Attack_Slice_Horizontal',
    'Melee_1H_Attack_Stab',
  ],
  twoHanded: [
    'Melee_2H_Attack_Chop',
    'Melee_2H_Attack_Slice',
    'Melee_2H_Attack_Spin',
    'Melee_2H_Attack_Stab',
  ],
  dualWield: [
    'Melee_Dualwield_Attack_Chop',
    'Melee_Dualwield_Attack_Slice',
    'Melee_Dualwield_Attack_Stab',
  ],
  bow: ['Ranged_Bow_Release', 'Ranged_Bow_Draw', 'Ranged_1H_Shoot'],
  magic: ['Ranged_Magic_Shoot', 'Ranged_Magic_Spellcasting', 'Ranged_Magic_Raise'],
  unarmed: ['Melee_Unarmed_Attack_Punch_A', 'Melee_Unarmed_Attack_Kick'],
};

/** How a defeated skeleton falls over. */
export const DEATH_CLIPS: readonly string[] = ['Skeletons_Death'];

let cache: Promise<ReadonlyMap<string, AnimationClip>> | null = null;

/** Loads every combat clip once per session, keyed by clip name. */
export function loadCombatClips(): Promise<ReadonlyMap<string, AnimationClip>> {
  cache ??= (async () => {
    const clips = new Map<string, AnimationClip>();
    for (const url of [
      UNIT_ASSET_PATHS.meleeClips,
      UNIT_ASSET_PATHS.rangedClips,
      UNIT_ASSET_PATHS.specialClips,
    ]) {
      const library = await loadGltf(url);
      for (const clip of library?.animations ?? []) {
        clips.set(clip.name, clip);
      }
    }
    return clips;
  })();
  return cache;
}

/**
 * Picks one clip of a list. `roll` decides where the search starts, so two casts
 * in a row rarely look the same - but every entry is still tried, so a missing
 * file never leaves the character without an animation.
 */
function pickFrom(
  clips: ReadonlyMap<string, AnimationClip>,
  names: readonly string[],
  roll: () => number,
): AnimationClip | null {
  if (names.length === 0) {
    return null;
  }
  const start = Math.floor(roll() * names.length) % names.length;
  for (let offset = 0; offset < names.length; offset += 1) {
    const clip = clips.get(names[(start + offset) % names.length]!);
    if (clip) {
      return clip;
    }
  }
  return null;
}

/** One attack animation for a style. */
export function pickAttackClip(
  clips: ReadonlyMap<string, AnimationClip>,
  style: AttackStyle,
  roll: () => number = Math.random,
): AnimationClip | null {
  return pickFrom(clips, ATTACK_CLIPS[style], roll);
}

/** The skeleton death animation (null when the file is missing). */
export function pickDeathClip(
  clips: ReadonlyMap<string, AnimationClip>,
  roll: () => number = Math.random,
): AnimationClip | null {
  return pickFrom(clips, DEATH_CLIPS, roll);
}
