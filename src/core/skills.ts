/**
 * Dungeon Starter 3D - the six skill slots (pure data).
 *
 * One table feeds both sides of a skill press: the HUD (icon, key badge,
 * cooldown sweep) and the combat rules (damage, range, target count). A skill
 * can therefore never look like it does something else than it does.
 *
 * Pure data only - no DOM, no three.js - so the headless checks can import it.
 */

export type SkillKind = 'class' | 'tree' | 'ultima';

/**
 * Look of a cast in the 3D layer. Every skill carries one, so two buttons never
 * play the same picture:
 * - `slash`: a crescent sweeps in front of the hero (blades, claws, wind),
 * - `shot`: a bolt flies from the hero to every target (arrows, arcane, drain),
 * - `slam`: a shock ring runs over the floor and dust climbs up (slam, stomp,
 *   fire, traps),
 * - `beam`: a ray connects the hero with every target (runes, frost, holy,
 *   sun, chains, songs),
 * - `heal`: light climbs out of the floor around the hero,
 * - `shield`: a bubble pops up around the hero,
 * - `dash`: after images stay behind along the dash,
 * - `hex`: dark smoke crawls out of the ground,
 * - `nova`: a shell bursts around the hero (the ultimate).
 */
export type SkillFx =
  | 'slash'
  | 'shot'
  | 'slam'
  | 'beam'
  | 'heal'
  | 'shield'
  | 'dash'
  | 'hex'
  | 'nova';

/** Every effect family, so a headless check can prove the data stays valid. */
export const SKILL_FX: readonly SkillFx[] = [
  'slash',
  'shot',
  'slam',
  'beam',
  'heal',
  'shield',
  'dash',
  'hex',
  'nova',
];

/**
 * The signature ingredient of a cast: one small extra motion on top of the
 * shape, so two skills of the same family still read differently
 * (see ABILITY_LOOKS.md, chapter 1.2 - N1 to N12):
 * - `wreath`: motes stand in a circle around the hero,
 * - `chain`: the effect jumps from target to target,
 * - `inward`: motes fly towards the hero instead of away from him,
 * - `wall`: a line of smoke puffs stands in front of the hero,
 * - `crawl`: smoke crawls along the floor instead of climbing,
 * - `echo`: a second, weaker copy follows the first one,
 * - `turn`: an upright ring turns around its own axis,
 * - `stay`: the effect holds still and fades at the very end.
 */
export type CastExtra = 'wreath' | 'chain' | 'inward' | 'wall' | 'crawl' | 'echo' | 'turn' | 'stay';

/** Every ingredient, so a headless check can prove the data stays valid. */
export const CAST_EXTRAS: readonly CastExtra[] = [
  'wreath',
  'chain',
  'inward',
  'wall',
  'crawl',
  'echo',
  'turn',
  'stay',
];

export interface SkillDefinition {
  readonly id: string;
  readonly name: string;
  readonly kind: SkillKind;
  /** Badge shown while the player uses a keyboard. */
  readonly keyBadge: string;
  /** Extra keys that fire the same slot (printed in the HUD hint). */
  readonly altKeys: readonly string[];
  /** SVG path data drawn with the slot colour. */
  readonly iconPath: string;
  /** Shape the 3D layer plays when this skill is cast. */
  readonly fx: SkillFx;
  /** Colour of that cast effect (hex, e.g. 0xffd7a0 = warm steel). */
  readonly fxColor: number;
  /** Signature ingredient of this very skill (optional, see `CastExtra`). */
  readonly extra?: CastExtra;
  /** Seconds until the slot is ready again. */
  readonly cooldown: number;
  /** Damage dealt to every selected target (0 = utility skill). */
  readonly damage: number;
  /** Max distance between hero and target center in world units. */
  readonly range: number;
  /** How many targets one cast can hit (1 = single target). */
  readonly maxTargets: number;
  /** Health restored to the hero by this cast. */
  readonly heal: number;
  /** Forward dash distance in world units (0 = no dash). */
  readonly dash: number;
}

export const STARTER_SKILLS: readonly SkillDefinition[] = [
  {
    id: 'strike',
    name: 'Strike',
    kind: 'class',
    keyBadge: '1',
    altKeys: [],
    iconPath: 'M6 18 L18 6 M14 6 h4 v4 M4 20 l3-1 -2-2 z',
    fx: 'slash',
    fxColor: 0xffd7a0,
    cooldown: 0.9,
    damage: 20,
    range: 2.6,
    maxTargets: 1,
    heal: 0,
    dash: 0,
  },
  {
    id: 'cleave',
    name: 'Cleave',
    kind: 'class',
    keyBadge: '2',
    altKeys: [],
    iconPath: 'M4 16 a10 10 0 0 1 16 0 M8 20 l1.5-4 M16 20 l-1.5-4',
    fx: 'slash',
    fxColor: 0xfff0c8,
    cooldown: 4,
    damage: 15,
    range: 3.1,
    maxTargets: 4,
    heal: 0,
    dash: 0,
  },
  {
    id: 'guard',
    name: 'Guard',
    kind: 'class',
    keyBadge: '3',
    altKeys: [],
    iconPath: 'M12 4 l7 3 v5 c0 4 -3 6 -7 8 -4 -2 -7 -4 -7 -8 V7 z',
    fx: 'shield',
    fxColor: 0x9fc4ff,
    cooldown: 9,
    damage: 0,
    range: 0,
    maxTargets: 0,
    heal: 26,
    dash: 0,
  },
  {
    id: 'focus',
    name: 'Focus',
    kind: 'tree',
    keyBadge: '4',
    altKeys: [],
    iconPath: 'M12 12 m-6 0 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0 M12 12 m-2 0 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0',
    fx: 'beam',
    fxColor: 0xb08bff,
    cooldown: 6,
    damage: 34,
    range: 3.6,
    maxTargets: 1,
    heal: 0,
    dash: 0,
  },
  {
    id: 'swift-step',
    name: 'Swift Step',
    kind: 'tree',
    keyBadge: '5',
    altKeys: [],
    iconPath: 'M6 6 l6 6 -6 6 M13 6 l6 6 -6 6',
    fx: 'dash',
    fxColor: 0xbdf0ff,
    cooldown: 5,
    damage: 0,
    range: 0,
    maxTargets: 0,
    heal: 0,
    dash: 3.4,
  },
  {
    id: 'ultimate',
    name: 'Ultimate',
    kind: 'ultima',
    keyBadge: '6',
    altKeys: ['R'],
    iconPath: 'M12 3 l2.3 6.1 6.2 2.3 -6.2 2.2 -2.3 6.2 -2.3 -6.2 -6.2 -2.2 6.2 -2.3 z',
    fx: 'nova',
    fxColor: 0xffc44d,
    cooldown: 14,
    damage: 55,
    range: 4.4,
    maxTargets: 12,
    heal: 0,
    dash: 0,
  },
];

/** Keys the hint line lists for the keyboard control scheme. */
export function skillKeyHint(): string {
  const slots = STARTER_SKILLS.map((skill) => skill.keyBadge).join(', ');
  const ultima = STARTER_SKILLS.find((skill) => skill.kind === 'ultima');
  const alt = ultima?.altKeys[0];
  return alt ? `${slots} (or ${alt})` : slots;
}
