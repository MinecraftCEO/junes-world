/**
 * Dungeon Starter 3D - what a character carries in its hands.
 *
 * Pure data, no three.js: the KayKit Adventurer and Skeleton rigs both bring a
 * `handslot.l` and a `handslot.r` bone, so a weapon is nothing more than "which
 * model, which hand". `src/game3d/weapons.ts` turns this into meshes, and the
 * class table below is what makes a Wayfarer hold a bow while an Ironclad raises
 * sword and shield.
 */
import type { ClassId } from './character';

/** Which hand holds a weapon. */
export type Hand = 'left' | 'right';

/**
 * Every weapon model that lives in `public/assets/kaykit/weapons` (the KayKit
 * Adventurer pack). The names are the technical ones, so a new weapon is one
 * entry here plus one grip in `weapons.ts`.
 */
export type WeaponId =
  | 'sword'
  | 'swordTwoHanded'
  | 'axeOne'
  | 'axeTwo'
  | 'dagger'
  | 'staff'
  | 'wand'
  | 'bow'
  | 'arrow'
  | 'shieldRound'
  | 'shieldBarbarian'
  | 'spellbook'
  | 'smokebomb';

/** One weapon in one hand. */
export interface WeaponHold {
  readonly weapon: WeaponId;
  readonly hand: Hand;
}

/** Every weapon id, for checks and for the loader. */
export const WEAPON_IDS: readonly WeaponId[] = [
  'sword',
  'swordTwoHanded',
  'axeOne',
  'axeTwo',
  'dagger',
  'staff',
  'wand',
  'bow',
  'arrow',
  'shieldRound',
  'shieldBarbarian',
  'spellbook',
  'smokebomb',
];

/**
 * What each playable class wears in its hands. The eight classes stay visually
 * different: a ranger keeps the bow free, a tank hides behind a shield, a white
 * mage carries a long staff, a hexer only a ritual dagger.
 */
export const CLASS_WEAPONS: Readonly<Record<ClassId, readonly WeaponHold[]>> = {
  // Ranged huntress: bow in the guide hand, arrow ready in the other.
  wayfarer: [
    { weapon: 'bow', hand: 'left' },
    { weapon: 'arrow', hand: 'right' },
  ],
  // Blade and spell in one pair of hands.
  spellsword: [
    { weapon: 'sword', hand: 'right' },
    { weapon: 'wand', hand: 'left' },
  ],
  // Heavy armour: sword and round shield.
  ironclad: [
    { weapon: 'sword', hand: 'right' },
    { weapon: 'shieldRound', hand: 'left' },
  ],
  // Holy staff in the fighting hand, a blessed round shield on the arm.
  dawnpriest: [
    { weapon: 'staff', hand: 'right' },
    { weapon: 'shieldBarbarian', hand: 'left' },
  ],
  // Primal hunter: a single two handed axe, nothing else.
  beastcaller: [{ weapon: 'axeTwo', hand: 'right' }],
  // Runes and wards: wand plus an open spellbook.
  spellbinder: [
    { weapon: 'wand', hand: 'right' },
    { weapon: 'spellbook', hand: 'left' },
  ],
  // White magic: one tall staff, held with both hands wide.
  sunweaver: [{ weapon: 'staff', hand: 'right' }],
  // Soul magic: ritual dagger and a smoke bomb to vanish into.
  hexweaver: [
    { weapon: 'dagger', hand: 'right' },
    { weapon: 'smokebomb', hand: 'left' },
  ],
};

/** What one class holds; unknown ids fall back to the ranged set. */
export function classWeapons(classId: ClassId): readonly WeaponHold[] {
  return CLASS_WEAPONS[classId] ?? CLASS_WEAPONS.wayfarer;
}

/**
 * How a character swings its weapons. The style picks the animation family:
 * one and two handed melee, dual wield, bow or magic.
 */
export type AttackStyle =
  | 'oneHanded'
  | 'twoHanded'
  | 'dualWield'
  | 'bow'
  | 'magic'
  | 'unarmed';

/**
 * The attack style that fits a loadout. Ranged beats steel, magic beats melee,
 * a two handed weapon beats a one handed one - so the animation always matches
 * what the model is actually holding.
 */
export function attackStyleFor(holds: readonly WeaponHold[]): AttackStyle {
  if (holds.length === 0) {
    return 'unarmed';
  }
  const weapons = new Set(holds.map((hold) => hold.weapon));
  if (weapons.has('bow')) {
    return 'bow';
  }
  if (weapons.has('staff') || weapons.has('wand') || weapons.has('spellbook')) {
    return 'magic';
  }
  if (weapons.has('axeTwo') || weapons.has('swordTwoHanded')) {
    return 'twoHanded';
  }
  // Two daggers (the skeleton rogue) swing from both hands.
  if (holds.length === 2 && weapons.size === 1 && weapons.has('dagger')) {
    return 'dualWield';
  }
  return 'oneHanded';
}

/** The four skeleton monsters plus the floor guardian. */
export type MonsterKind = 'minion' | 'rogue' | 'warrior' | 'mage' | 'boss';

/** Every monster kind, weakest first (the boss is the last one). */
export const MONSTER_KINDS: readonly MonsterKind[] = ['minion', 'rogue', 'warrior', 'mage', 'boss'];

/** The three kinds a normal room can spawn (the boss stands alone). */
export const MONSTER_ROOM_KINDS: readonly MonsterKind[] = ['minion', 'rogue', 'warrior', 'mage'];

/** Enemy loadouts, so a skeleton never walks into a fight empty handed. */
export const MONSTER_WEAPONS: Readonly<Record<MonsterKind, readonly WeaponHold[]>> = {
  // A bare handed skeleton: teeth and claws are enough.
  minion: [],
  // Two daggers.
  rogue: [
    { weapon: 'dagger', hand: 'right' },
    { weapon: 'dagger', hand: 'left' },
  ],
  // Hatchet and shield, the classic dungeon guard.
  warrior: [
    { weapon: 'axeOne', hand: 'right' },
    { weapon: 'shieldRound', hand: 'left' },
  ],
  // A staff for the spellcasting bones.
  mage: [{ weapon: 'staff', hand: 'right' }],
  // The guardian swings a two handed sword.
  boss: [{ weapon: 'swordTwoHanded', hand: 'right' }],
};

/** What one monster kind holds. */
export function monsterWeapons(kind: MonsterKind): readonly WeaponHold[] {
  return MONSTER_WEAPONS[kind] ?? MONSTER_WEAPONS.minion;
}
