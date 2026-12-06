/**
 * Dungeon Starter 3D - combat stats derived from the chosen race.
 *
 * The race cards advertise bonuses ("+Max Health", "+Crit Damage", ...) - this
 * module is the only place that turns those promises into numbers, so the sheet
 * and the fight can never drift apart:
 * - `maxHealth` feeds the hero health bar,
 * - `moveSpeed` scales the walking speed,
 * - `critChance` / `critMultiplier` roll every skill hit,
 * - `damageMultiplier` / `healMultiplier` scale damage and healing,
 * - `cooldownSpeed` shortens every skill cooldown (Haste + Cooldown Reduction),
 * - `damageTakenMultiplier` softens incoming hits (Armor + Damage Reduction).
 *
 * Pure numbers only (no DOM, no three.js), so the headless checks can import it.
 */
import { findRace } from './character';
import type { RaceBonus, StatKey } from './character';
import { PLAYER_MAX_HEALTH } from './combat';

export interface CharacterStats {
  /** Hero health at the start of a run. */
  readonly maxHealth: number;
  /** Walking speed multiplier (1 = normal). */
  readonly moveSpeed: number;
  /** Chance for a skill hit to crit, 0..1. */
  readonly critChance: number;
  /** Damage multiplier of a crit (1.5 = +50 %). */
  readonly critMultiplier: number;
  /** Multiplier on every damaging skill hit. */
  readonly damageMultiplier: number;
  /** Multiplier on every heal. */
  readonly healMultiplier: number;
  /** Cooldown recovery speed: 1.08 = a 8 % shorter cooldown. */
  readonly cooldownSpeed: number;
  /** Multiplier on incoming warden damage (0.9 = 10 % less). */
  readonly damageTakenMultiplier: number;
}

/** Base values every hero starts with; races only ever improve them. */
export const BASE_CRIT_CHANCE = 0.05;
export const BASE_CRIT_MULTIPLIER = 1.5;
/** Armor 150 would halve the damage, so 12 armor is a small but real bonus. */
export const ARMOR_SOFTNESS = 150;

export const BASE_STATS: CharacterStats = {
  maxHealth: PLAYER_MAX_HEALTH,
  moveSpeed: 1,
  critChance: BASE_CRIT_CHANCE,
  critMultiplier: BASE_CRIT_MULTIPLIER,
  damageMultiplier: 1,
  healMultiplier: 1,
  cooldownSpeed: 1,
  damageTakenMultiplier: 1,
};

/** Sum of one percent stat of a bonus list as a fraction (0.12 = +12 %). */
function percentOf(bonuses: readonly RaceBonus[], stat: StatKey): number {
  return (
    bonuses
      .filter((bonus) => bonus.stat === stat && bonus.unit === 'percent')
      .reduce((sum, bonus) => sum + bonus.amount, 0) / 100
  );
}

/** Sum of one flat stat of a bonus list (armour points). */
function flatOf(bonuses: readonly RaceBonus[], stat: StatKey): number {
  return bonuses
    .filter((bonus) => bonus.stat === stat)
    .reduce((sum, bonus) => sum + bonus.amount, 0);
}

/**
 * The combat values of one race, plus any extra bonuses on top.
 *
 * `extraBonuses` is what the talent points of the character add
 * (`allocationBonuses` in `src/core/talents.ts`), so a talent is converted by
 * exactly the same code as a race bonus - there is no second way to read a
 * percentage in this project.
 *
 * DoT / Drain Potency has no damage-over-time system to feed yet, so it is
 * applied to the skill damage for now (a temporary bridge, marked here so it is
 * easy to move onto real DoTs later).
 */
export function statsWithBonuses(
  raceId: string,
  extraBonuses: readonly RaceBonus[] = [],
): CharacterStats {
  const race = findRace(raceId);
  if (!race && extraBonuses.length === 0) {
    return BASE_STATS;
  }
  const bonuses: readonly RaceBonus[] = [...(race?.bonuses ?? []), ...extraBonuses];
  const adaptability = percentOf(bonuses, 'adaptability');
  const spellPower = percentOf(bonuses, 'spell_power');
  const dotPotency = percentOf(bonuses, 'dot_potency');
  const haste = percentOf(bonuses, 'haste');
  const cooldownReduction = percentOf(bonuses, 'cooldown_reduction');
  const critChance = percentOf(bonuses, 'crit_chance');
  const critDamage = percentOf(bonuses, 'crit_damage');
  const maxHealth = percentOf(bonuses, 'max_health');
  const movement = percentOf(bonuses, 'movement_speed');
  const armor = flatOf(bonuses, 'armor');
  const damageReduction = percentOf(bonuses, 'damage_reduction');

  return {
    maxHealth: Math.round(PLAYER_MAX_HEALTH * (1 + maxHealth)),
    moveSpeed: 1 + movement,
    critChance: Math.min(1, BASE_CRIT_CHANCE + critChance),
    critMultiplier: BASE_CRIT_MULTIPLIER + critDamage,
    damageMultiplier: 1 + adaptability + spellPower + dotPotency,
    healMultiplier: 1 + adaptability + spellPower,
    cooldownSpeed: 1 + adaptability + haste + cooldownReduction,
    damageTakenMultiplier: (ARMOR_SOFTNESS / (ARMOR_SOFTNESS + armor)) * (1 - damageReduction),
  };
}

/** The combat values of one race (no talents spent). */
export function statsForRace(raceId: string): CharacterStats {
  return statsWithBonuses(raceId);
}

/** One skill hit after damage bonus and crit. `roll` is a 0..1 random number. */
export function rollDamage(
  stats: CharacterStats,
  baseDamage: number,
  roll: number,
): { readonly damage: number; readonly crit: boolean } {
  const crit = roll < stats.critChance;
  const scaled = baseDamage * stats.damageMultiplier * (crit ? stats.critMultiplier : 1);
  return { damage: Math.max(1, Math.round(scaled)), crit };
}

/** Healing after the healing bonus. */
export function healAmount(stats: CharacterStats, baseHeal: number): number {
  if (baseHeal <= 0) {
    return 0;
  }
  return Math.max(1, Math.round(baseHeal * stats.healMultiplier));
}

/** Incoming warden damage after armor and damage reduction. */
export function mitigate(stats: CharacterStats, incoming: number): number {
  return incoming * stats.damageTakenMultiplier;
}

/** Real cooldown of a skill after Haste and Cooldown Reduction. */
export function effectiveCooldown(stats: CharacterStats, cooldown: number): number {
  return cooldown / stats.cooldownSpeed;
}

/** The derived values as readable lines for the character sheet. */
export function statsSummary(
  stats: CharacterStats,
): readonly { readonly label: string; readonly value: string }[] {
  const asPercent = (value: number): string => `${Math.round(value * 100)} %`;
  return [
    { label: 'Max Health', value: String(Math.round(stats.maxHealth)) },
    { label: 'Movement', value: asPercent(stats.moveSpeed) },
    { label: 'Crit Chance', value: asPercent(stats.critChance) },
    { label: 'Crit Damage', value: asPercent(stats.critMultiplier) },
    { label: 'Damage', value: asPercent(stats.damageMultiplier) },
    { label: 'Healing', value: asPercent(stats.healMultiplier) },
    { label: 'Cooldown Speed', value: asPercent(stats.cooldownSpeed) },
    { label: 'Damage Taken', value: asPercent(stats.damageTakenMultiplier) },
  ];
}
