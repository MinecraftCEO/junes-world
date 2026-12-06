/**
 * Dungeon Starter 3D - talent points and what a talent really does.
 *
 * `src/core/character.ts` describes every talent with an English sentence from
 * the design sheet ("+Haste", "-Cooldown on hex skills", "Debuffs reduce enemy
 * defense/armor further"). This module is the only place that turns that
 * sentence into a real number, so a point a player spends is a point the fight
 * feels:
 * - `TALENT_RULES` reads the effect text and names the stat it boosts,
 * - `talentBonuses` / `talentBonusLabel` say what one point is worth,
 * - `spendTalentPoint` guards the point economy (rank = max points),
 * - `allocationBonuses` sums a whole allocation into `RaceBonus` lines, which
 *   `statsWithBonuses` in `src/core/stats.ts` applies exactly like race bonuses.
 *
 * Points come from the dungeon itself: every gate that opens and every guardian
 * that falls pays (see `talentPointsForClear`).
 *
 * Pure numbers only (no DOM, no three.js), so the headless checks can import it.
 */
import { statBonusLabel, treeTalents } from './character';
import type { RaceBonus, StatKey, Talent, TalentTree } from './character';

/** Points spent per talent id. Unknown ids are dropped when a save is read. */
export type TalentAllocation = Readonly<Record<string, number>>;

export const EMPTY_ALLOCATION: TalentAllocation = {};

/** Every gate of a room that opens pays this many talent points. */
export const TALENT_POINTS_PER_GATE = 1;
/** The guardian of a floor (the boss) pays this many. */
export const TALENT_POINTS_PER_BOSS = 3;

/** What one cleared room is worth. */
export function talentPointsForClear(boss: boolean): number {
  return boss ? TALENT_POINTS_PER_BOSS : TALENT_POINTS_PER_GATE;
}

/** A talent can hold as many points as its rank (Rank 5 -> 5, ultimate -> 1). */
export function talentMaxPoints(talent: Talent): number {
  return talent.rank;
}

function percent(stat: StatKey, amount: number): RaceBonus {
  return { stat, amount, unit: 'percent' };
}

interface TalentRule {
  /** Read against the English effect text of the talent. */
  readonly match: RegExp;
  /** What one point of a matching talent grants. */
  readonly bonuses: readonly RaceBonus[];
}

/**
 * The one table that decides what a talent point is worth.
 *
 * It is read top to bottom and the first matching line wins, so the order is
 * part of the meaning:
 * - attack speed before crit ("Summon crits grant brief attack speed" is haste),
 * - damage reduction before armor ("+Armor & damage reduction" takes both),
 * - a plain "damage" line last, so only the leftovers land there.
 */
const TALENT_RULES: readonly TalentRule[] = [
  { match: /attack speed|haste|tempo|frenzy/i, bonuses: [percent('haste', 2)] },
  { match: /crit damage|critical damage|crit pow/i, bonuses: [percent('crit_damage', 4)] },
  { match: /crit/i, bonuses: [percent('crit_chance', 2)] },
  { match: /cooldown|cdr/i, bonuses: [percent('cooldown_reduction', 2)] },
  {
    match: /damage reduction|resistance|poise|absorb/i,
    bonuses: [percent('damage_reduction', 1.5)],
  },
  { match: /armor|armour|defen[cs]e|defensive|plate/i, bonuses: [percent('armor', 5)] },
  { match: /max health|max hp|health|vitality|sustain|regen/i, bonuses: [percent('max_health', 2.5)] },
  { match: /heal|mending|restor/i, bonuses: [percent('spell_power', 2)] },
  { match: /movement|speed|pace/i, bonuses: [percent('movement_speed', 2)] },
  {
    match: /dot|bleed|drain|debuff|curse|hex|plague|decay|poison/i,
    bonuses: [percent('dot_potency', 2)],
  },
  { match: /damage|power|strike|bite|maw/i, bonuses: [percent('adaptability', 2)] },
];

/** No rule matched (rare): a small, honest bonus so no point is ever wasted. */
const FALLBACK_BONUS: readonly RaceBonus[] = [percent('adaptability', 1.5)];

/** What one point of this talent grants. Never empty. */
export function talentBonuses(talent: Talent): readonly RaceBonus[] {
  const rule = TALENT_RULES.find((entry) => entry.match.test(talent.effect));
  return rule?.bonuses ?? FALLBACK_BONUS;
}

/** "Crit Damage +4 %" - one line, so the sheet can print it under a talent. */
export function talentBonusLabel(talent: Talent): string {
  return talentBonuses(talent)
    .map((bonus) => statBonusLabel(bonus))
    .join(', ');
}

/** Points already invested into one talent. */
export function talentPoints(talent: Talent, allocation: TalentAllocation): number {
  const raw = allocation[talent.id] ?? 0;
  return Math.min(talentMaxPoints(talent), Math.max(0, Math.trunc(raw)));
}

/** True when this talent can take one more point right now. */
export function canSpendPoint(
  talent: Talent,
  allocation: TalentAllocation,
  availablePoints: number,
): boolean {
  return availablePoints > 0 && talentPoints(talent, allocation) < talentMaxPoints(talent);
}

/**
 * Reads a stored allocation and keeps only what the tree really contains:
 * unknown ids, fractions, negatives and anything above the rank are dropped.
 */
export function sanitizeAllocation(tree: TalentTree | null, raw: unknown): TalentAllocation {
  if (!tree || typeof raw !== 'object' || raw === null) {
    return EMPTY_ALLOCATION;
  }
  const source = raw as Record<string, unknown>;
  const allocation: Record<string, number> = {};
  for (const talent of treeTalents(tree)) {
    const value = source[talent.id];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      continue;
    }
    const points = Math.min(talentMaxPoints(talent), Math.max(0, Math.trunc(value)));
    if (points > 0) {
      allocation[talent.id] = points;
    }
  }
  return allocation;
}

/** Points invested in a whole tree. */
export function allocationPoints(tree: TalentTree | null, allocation: TalentAllocation): number {
  if (!tree) {
    return 0;
  }
  return treeTalents(tree).reduce((sum, talent) => sum + talentPoints(talent, allocation), 0);
}

/** Every point a tree can ever hold (Rank 5 x 5 + Rank 3 x 5 + Rank 2 x 3 + 1). */
export function talentTreePoints(tree: TalentTree): number {
  return treeTalents(tree).reduce((sum, talent) => sum + talentMaxPoints(talent), 0);
}

/**
 * The stat bonuses of a whole allocation, as `RaceBonus` lines (percentage
 * points, already multiplied by the points spent). Hand this to
 * `statsWithBonuses`.
 */
export function allocationBonuses(
  tree: TalentTree | null,
  allocation: TalentAllocation,
): readonly RaceBonus[] {
  if (!tree) {
    return [];
  }
  const totals = new Map<StatKey, number>();
  for (const talent of treeTalents(tree)) {
    const points = talentPoints(talent, allocation);
    if (points <= 0) {
      continue;
    }
    for (const bonus of talentBonuses(talent)) {
      totals.set(bonus.stat, (totals.get(bonus.stat) ?? 0) + bonus.amount * points);
    }
  }
  return [...totals.entries()].map(([stat, amount]) => percent(stat, Math.round(amount * 10) / 10));
}

export interface TalentSpend {
  /** Allocation including the new point. */
  readonly allocation: TalentAllocation;
  /** Points left after the click. */
  readonly availablePoints: number;
  readonly talent: Talent;
  /** New value of this talent (1 = first point). */
  readonly points: number;
}

/**
 * Spends one point on a talent. Null when the talent does not belong to the tree,
 * the rank is full or no point is left - the caller simply does nothing then.
 */
export function spendTalentPoint(
  tree: TalentTree,
  allocation: TalentAllocation,
  availablePoints: number,
  talentId: string,
): TalentSpend | null {
  const talent = treeTalents(tree).find((entry) => entry.id === talentId);
  const points = Math.trunc(availablePoints);
  if (!talent || points <= 0) {
    return null;
  }
  const current = talentPoints(talent, allocation);
  if (current >= talentMaxPoints(talent)) {
    return null;
  }
  return {
    allocation: { ...allocation, [talent.id]: current + 1 },
    availablePoints: points - 1,
    talent,
    points: current + 1,
  };
}

/** "7 / 47 points" for the character sheet. */
export function talentProgressLabel(tree: TalentTree, allocation: TalentAllocation): string {
  return `${allocationPoints(tree, allocation)} / ${talentTreePoints(tree)} points`;
}


