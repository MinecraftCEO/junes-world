/**
 * Dungeon Starter 3D - auto fight.
 *
 * Auto fight lets the run press the skill buttons for the player: it looks at the
 * ready skills, counts the wardens inside each range and fires the best one. The
 * comfort is paid for: while auto fight is on the hero deals half damage and
 * takes double damage - that is the whole point of the penalty.
 *
 * Pure numbers only (no DOM, no three.js), so the headless checks can prove both
 * the handicap and the skill choice.
 */
import { selectTargets } from './combat';
import type { Combatant } from './combat';
import type { SkillDefinition } from './skills';

/** Damage the hero deals is multiplied by this while auto fight is on. */
export const AUTO_FIGHT_DAMAGE_FACTOR = 0.5;
/** Damage the hero takes is multiplied by this while auto fight is on. */
export const AUTO_FIGHT_INCOMING_FACTOR = 2;
/** Below this share of health auto fight prefers a healing skill. */
export const AUTO_FIGHT_HEAL_THRESHOLD = 0.55;

/** Hero damage after the auto fight penalty. */
export function autoFightDamage(damage: number, auto: boolean): number {
  return auto ? damage * AUTO_FIGHT_DAMAGE_FACTOR : damage;
}

/** Incoming damage after the auto fight penalty. */
export function autoFightIncoming(damage: number, auto: boolean): number {
  return auto ? damage * AUTO_FIGHT_INCOMING_FACTOR : damage;
}

/** One ready skill plus what it would hit right now. */
export interface AutoFightCandidate {
  readonly index: number;
  /** Wardens inside the range of this skill. */
  readonly targets: number;
  /** Total damage the cast would deal. */
  readonly damage: number;
}

/**
 * Every ready damage skill with at least one target, best first: most targets,
 * then the hardest hit, then the lower slot - so the choice never flickers.
 */
export function rankAutoFightSkills(
  skills: readonly SkillDefinition[],
  cooldowns: readonly number[],
  hero: Combatant,
  targets: readonly Combatant[],
  auto = true,
): AutoFightCandidate[] {
  const ranked: AutoFightCandidate[] = [];
  skills.forEach((skill, index) => {
    if ((cooldowns[index] ?? 0) > 0 || skill.damage <= 0) {
      return;
    }
    const hits = selectTargets(hero, targets, skill.range, skill.maxTargets);
    if (hits.length === 0) {
      return;
    }
    ranked.push({
      index,
      targets: hits.length,
      damage: autoFightDamage(skill.damage, auto) * hits.length,
    });
  });
  ranked.sort((a, b) => b.targets - a.targets || b.damage - a.damage || a.index - b.index);
  return ranked;
}

/**
 * Skill the HUD would press now (-1 = nothing useful to do). A hurt hero drinks
 * the healing skill first, otherwise the best damage skill wins.
 */
export function pickAutoFightSkill(
  skills: readonly SkillDefinition[],
  cooldowns: readonly number[],
  hero: Combatant,
  targets: readonly Combatant[],
  healthRatio: number,
  auto = true,
): number {
  if (healthRatio <= AUTO_FIGHT_HEAL_THRESHOLD) {
    const healIndex = skills.findIndex(
      (skill, index) => skill.heal > 0 && (cooldowns[index] ?? 0) <= 0,
    );
    if (healIndex >= 0) {
      return healIndex;
    }
  }
  const ranked = rankAutoFightSkills(skills, cooldowns, hero, targets, auto);
  return ranked[0]?.index ?? -1;
}
