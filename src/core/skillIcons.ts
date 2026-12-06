/**
 * Dungeon Starter 3D - one own SVG stroke icon for every skill (144).
 *
 * An icon is drawn from arithmetic on a 24 x 24 grid: lines, arcs, circles,
 * stars and circles of dots. The helpers below turn that arithmetic into one
 * SVG path string, so the HUD and the character sheet keep rendering a single
 * `<path d="...">` - no image file, no base64, no third-party artwork.
 *
 * Reading aid: `ln` = line, `pl` = polyline through points, `ci` = circle,
 * `ar` = arc, `st` = star, `at` = a point on a circle, `sp` = a spoke from the
 * centre, `dots` = a circle of small dots. `C` is the centre of the grid.
 *
 * Pure data (no DOM, no three.js), so the headless checks can import it.
 */

/** Centre of the 24 x 24 grid. */
const C = 12;

const r = (value: number): number => Math.round(value * 100) / 100;

type Point = readonly [number, number];

/** One straight line. */
function ln(x1: number, y1: number, x2: number, y2: number): string {
  return `M${r(x1)} ${r(y1)}L${r(x2)} ${r(y2)}`;
}

/** A polyline through the given points. */
function pl(...points: readonly Point[]): string {
  return points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${r(x)} ${r(y)}`).join('');
}

/** A closed polygon through the given points. */
function pg(...points: readonly Point[]): string {
  return `${pl(...points)}Z`;
}

/** A point on a circle, degrees clockwise from "right" (0 = right, 90 = down). */
function at(cx: number, cy: number, radius: number, degrees: number): Point {
  const rad = (degrees * Math.PI) / 180;
  return [cx + Math.cos(rad) * radius, cy + Math.sin(rad) * radius];
}

/** A full circle as two arcs (a stroke, never a filled disc). */
function ci(cx: number, cy: number, radius: number): string {
  const [x0, y0] = at(cx, cy, radius, 180);
  const [x1, y1] = at(cx, cy, radius, 0);
  const rr = r(radius);
  return `M${r(x0)} ${r(y0)}A${rr} ${rr} 0 1 0 ${r(x1)} ${r(y1)}A${rr} ${rr} 0 1 0 ${r(x0)} ${r(y0)}`;
}

/** An arc from one angle to another (clockwise). */
function ar(cx: number, cy: number, radius: number, from: number, to: number): string {
  const [x0, y0] = at(cx, cy, radius, from);
  const [x1, y1] = at(cx, cy, radius, to);
  const rr = r(radius);
  const large = Math.abs(to - from) > 180 ? 1 : 0;
  const sweep = to >= from ? 1 : 0;
  return `M${r(x0)} ${r(y0)}A${rr} ${rr} 0 ${large} ${sweep} ${r(x1)} ${r(y1)}`;
}

/** A closed spark with `spikes` points. */
function st(cx: number, cy: number, outer: number, inner: number, spikes: number): string {
  const points: Point[] = [];
  for (let index = 0; index < spikes * 2; index += 1) {
    const radius = index % 2 === 0 ? outer : inner;
    points.push(at(cx, cy, radius, (index / (spikes * 2)) * 360 - 90));
  }
  return pg(...points);
}

/** A small dot (used for eyes, sparks, seals and paw marks). */
function dot(cx: number, cy: number, radius = 0.9): string {
  return ci(cx, cy, radius);
}

/** A spoke from the centre outwards between two angles. */
function sp(cx: number, cy: number, inner: number, outer: number, degrees: number): string {
  const [x0, y0] = at(cx, cy, inner, degrees);
  const [x1, y1] = at(cx, cy, outer, degrees);
  return ln(x0, y0, x1, y1);
}

/** `count` short rays around a centre, starting at `start` degrees. */
function rays(cx: number, cy: number, inner: number, outer: number, count: number, start = -90): string {
  let path = '';
  for (let index = 0; index < count; index += 1) {
    path += sp(cx, cy, inner, outer, start + (index * 360) / count);
  }
  return path;
}

/** `count` dots on a circle. */
function dots(cx: number, cy: number, radius: number, count: number, size = 0.85, start = -90): string {
  let path = '';
  for (let index = 0; index < count; index += 1) {
    const [x, y] = at(cx, cy, radius, start + (index * 360) / count);
    path += dot(x, y, size);
  }
  return path;
}

/** `count` strokes that repeat around the centre (wreaths, whirls, fans). */
function around(
  cx: number,
  cy: number,
  count: number,
  draw: (x: number, y: number, degrees: number, index: number) => string,
  start = 0,
  radius = 0,
): string {
  let path = '';
  for (let index = 0; index < count; index += 1) {
    const degrees = start + (index * 360) / count;
    const [x, y] = radius === 0 ? [cx, cy] : at(cx, cy, radius, degrees);
    path += draw(x, y, degrees, index);
  }
  return path;
}

/** Three claws / scratches walking down-right. */
function claws(count: number, length: number, gap: number): string {
  let path = '';
  for (let index = 0; index < count; index += 1) {
    const x = 6 + index * gap;
    path += ln(x, 20, x + length, 4 + index * 1.4);
  }
  return path;
}

/** A blade: edge, tip and cross guard, pointing up-right. */
function blade(x: number, y: number, length: number, angle = -45): string {
  const [tx, ty] = at(x, y, length, angle);
  const a = angle + 90;
  const [gx1, gy1] = at(x, y, 3.2, a);
  const [gx2, gy2] = at(x, y, 3.2, a + 180);
  return ln(x, y, tx, ty) + ln(gx1, gy1, gx2, gy2);
}

/** A crescent (sickle) between two angles around a centre. */
function sickle(cx: number, cy: number, radius: number, from: number, to: number): string {
  return ar(cx, cy, radius, from, to);
}

/** Four pointed flash of light. */
function flash(cx: number, cy: number, size: number): string {
  return st(cx, cy, size, size * 0.26, 4);
}

/** A flower / bloom of `petals` leaves around a centre. */
function bloom(cx: number, cy: number, radius: number, petals: number): string {
  let path = '';
  for (let index = 0; index < petals; index += 1) {
    const degrees = -90 + (index * 360) / petals;
    const [x0, y0] = at(cx, cy, radius * 0.32, degrees - 16);
    const [px, py] = at(cx, cy, radius, degrees);
    const [x1, y1] = at(cx, cy, radius * 0.32, degrees + 16);
    path += pl([cx, cy], [x0, y0], [px, py], [x1, y1]);
  }
  return path;
}

/**
 * The 144 kit icons, one per skill, in kit order (slot 1..6). Each kit block is
 * named after its talent tree in `src/core/character.ts`, so a button and its
 * stroke can always be matched.
 */
export const ICONS = {
  /* ------------------------- wayfarer - marksman ------------------------- */
  /** Arrow with barbs and two wind strokes. */
  piercingShot:
    ln(4, 20, 17, 7) +
    pl([11, 7], [17, 7], [17, 13]) +
    pl([5, 16], [8, 16], [8, 13]) +
    ln(2, 13, 6, 13) +
    ln(3, 17, 6, 17),
  /** Three small barbed needles in a fan. */
  barbedTips:
    ln(6, 20, 9, 6) +
    ln(6, 20, 14, 7) +
    ln(6, 20, 19, 12) +
    pl([7, 9], [9, 6], [11, 8]) +
    pl([12.5, 9], [14, 7], [16, 9]) +
    dot(19, 12, 0.8),
  /** Foot with three wind strokes. */
  nimbleFootwork:
    pl([9, 5], [13, 5], [14, 13], [18, 17], [18, 19], [9, 19]) +
    ln(9, 19, 9, 13) +
    ln(2, 8, 7, 8) +
    ln(3, 11, 7, 11) +
    ln(4, 14, 8, 14),
  /** Two arrows over each other (a double tap). */
  doubleTap:
    ln(4, 20, 16, 8) +
    pl([10, 8], [16, 8], [16, 14]) +
    ln(20, 20, 8, 8) +
    pl([14, 8], [8, 8], [8, 14]),
  /** An arrow that hits an eye. */
  headhunter:
    ci(15, 9, 5) +
    ln(2, 22, 11, 13) +
    pl([8.5, 9.5], [11, 13], [15.5, 11]) +
    dot(15, 9, 1.3),
  /** Twelve short arrows as a star wreath. */
  starfallVolley: ci(C, C, 8.4) + rays(C, C, 4.6, 8.4, 12, -90) + dot(C, C, 1.5),

  /* -------------------------- wayfarer - trapper -------------------------- */
  /** Knife with a drop at the tip. */
  venomousEdge: blade(7, 18, 11) + ci(18, 6, 1.6) + ln(18, 9, 18, 11),
  /** Three thorns growing out of a circle. */
  thornVolley:
    ci(C, C, 4.6) +
    ln(9, 9, 4, 4) +
    ln(15, 9, 20, 4) +
    ln(C, 16, C, 22) +
    dot(C, C, 1.1),
  /** A roll: a circle with an arrow around it. */
  evasiveRoll: ci(11, 13, 5.4) + ar(11, 13, 8.4, -60, 160) + pl([18, 6], [21, 9], [17, 11]),
  /** A snare with a knot. */
  chainSnare: ci(11, 14, 5) + ci(11, 14, 1.5) + ln(14.5, 10, 20, 4) + pl([17, 4], [20, 4], [20, 7]),
  /** A trap with a burning fuse. */
  explosivePayload:
    ln(4, 20, 20, 20) +
    pl([7, 20], [9, 14], [13, 14], [15, 20]) +
    ln(11, 14, 13, 9) +
    ln(13, 9, 16, 8) +
    flash(18, 6.5, 2.6),
  /** A claw crescent with hoof marks behind it. */
  apexStampede:
    sickle(C, C, 7.6, 190, 330) +
    dot(5, 19, 1) +
    dot(9, 20.5, 1) +
    dot(13, 20.5, 1),

  /* ------------------------- wayfarer - skirmisher ------------------------ */
  /** A short blade with a wind hook. */
  quickstrike: blade(7, 17, 9) + ar(17, 9, 4.6, 130, 330) + ln(2, 11, 6, 11),
  /** Three parallel scratches. */
  rendingStrikes: claws(3, 8, 4) + dot(19, 5, 0.8),
  /** A skate blade with a long trail. */
  slipperyStep:
    pl([7, 13], [7, 17], [18, 17], [18, 13]) +
    ln(3, 20.5, 21, 20.5) +
    dot(5, 20.5, 0.9) +
    dot(12, 20.5, 0.9) +
    dot(19, 20.5, 0.9),
  /** Two crossed blades and a small two. */
  flurryCombo: blade(6, 19, 12) + blade(18, 19, 12, -135) + dot(4, 6, 0.9) + dot(7, 5, 0.9),
  /** A blade with an arrow pointing back. */
  hitAndRun:
    blade(15, 18, 9) +
    ln(15, 4, 9, 10) +
    pl([6, 7], [9, 10], [12, 11]) +
    ln(4, 15, 8, 15),
  /** Four blades in a whirl. */
  tempestBlitz: around(C, C, 4, (_x, _y, degrees) => ar(C, C, 7.6, degrees, degrees + 70)) + ci(C, C, 2.2),

  /* ------------------------ spellsword - bladeweaver ---------------------- */
  /** A smooth blade with one spark. */
  sharpEdge: blade(6, 19, 13) + flash(19, 5, 2.8),
  /** A fan of three blades. */
  bladeFlurry:
    blade(6, 20, 13, -70) + blade(6, 20, 13, -45) + blade(6, 20, 13, -20) + ci(19, 19, 1.2),
  /** Two blades crossing (a parry). */
  parryGuard: blade(5, 19, 14) + blade(19, 19, 14, -135) + flash(C, C, 2.4),
  /** A heavy blade with a jagged edge. */
  deepGash:
    blade(6, 19, 13) +
    pl([8, 15], [11, 14], [9, 12], [12, 11]) +
    ln(3, 22, 9, 22),
  /** A guillotine blade falling from above. */
  executioner:
    pl([6, 3], [18, 3]) +
    ln(C, 3, C, 9) +
    pg([7, 9], [17, 9], [17, 14], [7, 18]) +
    ln(3, 21, 21, 21),
  /** Six blades in a circle with a crack through it. */
  severingTempest:
    around(C, C, 6, (_x, _y, degrees) => {
      const [ex, ey] = at(C, C, 8.6, degrees);
      const [gx, gy] = at(C, C, 5.4, degrees);
      return ln(gx, gy, ex, ey);
    }) +
    ln(2, 20, 22, 4),

  /* ------------------------- spellsword - spellblade ---------------------- */
  /** A blade with lightning at the hilt. */
  chargedStrike:
    blade(8, 18, 11) +
    pl([7, 11], [4, 15], [7.5, 15], [5, 19]) +
    dot(19, 6, 1.1),
  /** A blade standing in a flame. */
  elementalInfusion:
    blade(7, 17, 9) +
    pl([18, 21], [14.5, 15], [17, 13], [16, 8], [20, 10], [21, 15], [19, 21]) +
    dot(4, 5, 1),
  /** A shield with a rune border. */
  spellWard:
    pg([C, 3], [19, 6], [19, 12], [C, 21], [5, 12], [5, 6]) +
    ln(C, 7, C, 16) +
    ln(8.5, 10, 15.5, 13),
  /** A flame with a burnt rune inside. */
  arcaneBurn:
    pl([12, 21], [7, 15], [9, 11], [12, 6], [15, 12], [17, 15]) +
    ln(C, 10, C, 17) +
    ln(9.5, 12.5, 14.5, 15),
  /** Two waves chasing each other. */
  arcaneEcho:
    ar(C, C + 3, 5, 200, 340) + ar(C, C + 3, 8.2, 200, 340) + dot(20, 9, 1),
  /** A star core inside two rings. */
  astralCataclysm: ci(C, C, 8.6) + ci(C, C, 5.4) + st(C, C, 3.4, 1.2, 4),

  /* ------------------------ spellsword - battledancer -------------------- */
  /** A blade riding a half circle. */
  whirlingHaste: blade(9, 15, 8) + ar(C, C, 8.4, 150, 330) + dot(4, 16, 0.9),
  /** A spiral with a blade on it. */
  whirlwindEdge:
    ar(C, C, 8, -100, 120) + ar(C, C, 5, 20, 240) + blade(6, 18, 7) + dot(C, C, 1),
  /** A foot step with two rings. */
  quickstep:
    pl([8, 6], [12, 6], [13, 13], [17, 16], [17, 18], [8, 18]) +
    ci(18, 8, 2.2) +
    ci(20, 13, 1.4),
  /** A note and a blade in rhythm. */
  footworkRhythm:
    ci(8, 17, 2.6) +
    ln(10.6, 17, 10.6, 6) +
    ln(10.6, 6, 17, 4) +
    blade(16, 12, 6),
  /** Three blades in a star. */
  danceOfBlades: around(C, C, 3, (_x, _y, degrees) => {
    const [ex, ey] = at(C, C, 8.6, degrees - 90);
    return ln(C, C, ex, ey) + ln(ex, ey, ...at(C, C, 6.4, degrees - 60));
  }) + ci(C, C, 1.6),
  /** Four blades and a shadow partner next to them. */
  phantomBladeWaltz:
    around(C - 1.5, C - 1, 4, (_x, _y, degrees) => {
      const [ex, ey] = at(C - 1.5, C - 1, 7.4, degrees);
      return ln(C - 1.5, C - 1, ex, ey);
    }) +
    ar(C + 3, C + 3, 6.4, 20, 150),

  /* --------------------------- ironclad - bulwark ------------------------- */
  /** A shield edge that strikes. */
  heavyBash:
    pg([7, 4], [15, 4], [15, 12], [11, 20], [7, 12]) +
    ln(3, 8, 5, 8) +
    ln(2, 12, 5, 12) +
    ln(17, 8, 20, 8),
  /** Three shield edges next to each other. */
  phalanxWall:
    pg([5, 5], [9, 5], [9, 13], [7, 18]) +
    pg([10, 5], [14, 5], [14, 13], [12, 18]) +
    pg([15, 5], [19, 5], [19, 13], [17, 18]) +
    ln(3, 20, 21, 20),
  /** Three offset blocks with a mortar joint. */
  stonewall:
    pg([3, 6], [11, 6], [11, 11], [3, 11]) +
    pg([8, 13], [19, 13], [19, 18], [8, 18]) +
    pg([13, 6], [20, 6], [20, 11], [13, 11]) +
    ln(3, 20, 21, 20),
  /** A heart with a stone crack in it. */
  enduringHeart:
    pg([C, 20], [4, 12], [4, 8], [8, 6], [C, 9], [16, 6], [20, 8], [20, 12]) +
    pl([8, 11], [11, 14], [10, 16], [13, 18]),
  /** A shield that bounces a bolt back. */
  reboundingShield:
    pg([C, 4], [18, 7], [18, 12], [C, 20], [6, 12], [6, 7]) +
    ln(20, 3, 15, 8) +
    pl([12, 8], [15, 8], [15, 5]),
  /** A castle wall with one tower. */
  citadelAegis:
    pl([3, 20], [3, 10], [6, 10], [6, 6], [10, 6], [10, 10], [15, 10], [15, 6], [19, 6], [19, 20]) +
    ln(3, 15, 19, 15) +
    ln(11, 15, 11, 20),

  /* ------------------------- ironclad - juggernaut ------------------------ */
  /** A fist with cracks. */
  crushingMight:
    pg([6, 20], [6, 11], [9, 9], [13, 9], [16, 11], [18, 15], [18, 20]) +
    ln(9, 12, 9, 17) +
    ln(13, 12, 13, 17) +
    ln(4, 8, 8, 4) +
    ln(2, 13, 5, 13),
  /** A shield with spikes pointing out. */
  spikedRetaliation:
    pg([C, 5], [17, 8], [17, 13], [C, 19], [7, 13], [7, 8]) +
    ln(C, 2, C, 4) +
    ln(2, 10, 5, 10) +
    ln(19, 10, 22, 10),
  /** A mountain with a breath cloud. */
  titanStamina:
    pl([2, 20], [9, 7], [13, 14], [16, 9], [22, 20]) +
    ci(6, 6, 1.4) +
    ci(9.5, 4.5, 1.1) +
    ln(2, 22, 22, 22),
  /** A floor with a crack in it. */
  seismicSlam:
    ln(2, 12, 22, 12) +
    pl([5, 12], [9, 17], [7, 21]) +
    pl([13, 12], [15, 16], [19, 18]) +
    ln(9, 5, 9, 9) +
    ln(15, 3, 15, 8),
  /** Two hearts side by side (a second breath). */
  secondBreath:
    pg([8, 19], [3, 13], [3, 9], [6, 7], [8, 10], [10, 7], [13, 9], [13, 13]) +
    pg([17, 21], [12, 15], [12, 11], [15, 9], [17, 12], [19, 9], [22, 11], [22, 15]),
  /** A giant over a burst floor. */
  earthshatterColossus:
    ci(17, 5, 2.2) +
    ln(17, 7, 17, 14) +
    ln(11, 10, 23, 10) +
    ln(17, 14, 13, 20) +
    ln(17, 14, 21, 20) +
    pl([2, 21], [6, 17], [9, 22]),

  /* -------------------------- ironclad - runeguard ------------------------ */
  /** A glowing angular rune. */
  runicForce: ln(C, 3, C, 21) + ln(6, 7, 18, 17) + ln(18, 7, 6, 17) + dots(C, C, 8.6, 4, 0.8),
  /** A sigil that throws a bolt back. */
  arcaneCounter:
    ci(C, C, 6) +
    sp(C, C, 2, 6, -90) +
    sp(C, C, 2, 6, 30) +
    sp(C, C, 2, 6, 150) +
    ln(20, 3, 15, 8) +
    pl([15, 4], [15, 8], [19, 8]),
  /** A rune with a life thread on it. */
  lifebindRune:
    ln(C, 4, C, 20) +
    ln(7, 8, 17, 16) +
    ln(17, 8, 7, 16) +
    ar(C, C, 9, 200, 340) +
    dot(20, 4, 1.1),
  /** Two sigils overlapping, turning against each other. */
  sigilResonance:
    ci(C, C, 7.6) +
    ci(C, C, 4.4) +
    around(C, C, 6, (_x, _y, degrees) => sp(C, C, 4.4, 7.6, degrees)),
  /** A sigil with a shield as its core. */
  ironSanctuary:
    ci(C, C, 8.4) +
    pg([C, 4], [17, 6], [17, 12], [C, 18], [7, 12], [7, 6]) +
    dots(C, C, 8.4, 6, 0.8),
  /** Four sigils in a circle, tied together by rays. */
  aegisOfTheAncients:
    dots(C, C, 8.2, 4, 2.2) +
    ci(C, C, 2.6) +
    ln(8.6, 8.6, 15.4, 15.4) +
    ln(15.4, 8.6, 8.6, 15.4),

  /* --------------------------- dawnpriest - dawnlight --------------------- */
  /** An open hand with a light point above it. */
  radiantTouch:
    pl([5, 20], [7, 14], [10, 12], [14, 12], [18, 15], [19, 20]) +
    ln(10, 12, 9, 8) +
    ln(14, 12, 15, 8) +
    dot(C, 4, 1.8),
  /** A sunrise over a circle. */
  circleOfDawn:
    ar(C, 15, 6, 190, 350) +
    ln(2, 15, 22, 15) +
    rays(C, 15, 6.4, 9.4, 5, -160) +
    ci(C, 15, 2),
  /** Folded hands with a beam going up. */
  renewingPrayer:
    pl([6, 21], [10, 12], [C, 9]) +
    pl([18, 21], [14, 12], [C, 9]) +
    ln(C, 9, C, 3) +
    ln(9, 19, 15, 19),
  /** Three light points tied by one line. */
  chainBlessing:
    dot(5, 16, 2) +
    dot(C, 9, 2) +
    dot(19, 16, 2) +
    pl([7, 15], [C, 10], [17, 15]) +
    ln(5, 20, 19, 20),
  /** A sunbeam with a crescent at its tip. */
  criticalGrace:
    ln(3, 21, 17, 7) +
    st(18, 6, 3.4, 1, 4) +
    ar(19, 17, 3.6, 200, 340),
  /** A note inside a sun wreath. */
  hymnOfFirstLight:
    dots(C, C, 8.6, 8, 1) +
    ci(9, 16, 2.4) +
    ln(11.4, 16, 11.4, 6) +
    ln(11.4, 6, 17, 4.6),

  /* --------------------------- dawnpriest - graceward --------------------- */
  /** A shield with a sun crack. */
  aegisOfDawn:
    pg([C, 3], [19, 6], [19, 12], [C, 21], [5, 12], [5, 6]) +
    rays(C, 11, 2, 4.6, 6, -90) +
    ln(8, 14, 16, 8),
  /** Six leaves opening like a flower. */
  protectiveBloom: bloom(C, C, 9, 6) + ci(C, C, 1.6),
  /** An armour plate with an evening star. */
  vesperPlate:
    pg([5, 5], [19, 5], [19, 13], [C, 20], [5, 13]) +
    st(C, 11, 3.4, 1.2, 5) +
    ln(5, 9, 19, 9),
  /** A heart inside a circle of dots. */
  sanctuaryHeart:
    pg([C, 19], [6, 12], [6, 9], [9, 7], [C, 10], [15, 7], [18, 9], [18, 12]) +
    dots(C, C, 9, 8, 1),
  /** A sun behind a shield. */
  steadfastCover:
    pg([C, 5], [19, 8], [19, 13], [C, 20], [5, 13], [5, 8]) +
    rays(C, 12, 2, 5, 8, -90) +
    ln(2, 22, 22, 22),
  /** A dome with a sun inside. */
  sanctumOfDawn:
    ar(C, 17, 9, 180, 360) +
    ln(3, 17, 21, 17) +
    ci(C, 12, 2.6) +
    rays(C, 12, 3.4, 6, 6, -90),

  /* --------------------------- dawnpriest - daybreak --------------------- */
  /** A single beam falling from above. */
  luminousBlessing:
    ln(C, 2, C, 15) +
    pl([9, 12], [C, 15], [15, 12]) +
    ar(C, 18, 4, 200, 340),
  /** Two rings, the second one faint and far. */
  lingeringLight:
    ci(C, C, 5.4) +
    ar(C, C, 9.4, -60, 60) +
    dot(20, 12, 0.9),
  /** A sun with a lightning bolt. */
  dawnCrit:
    ci(10, 10, 4.4) +
    rays(10, 10, 4.4, 7.6, 8, -90) +
    pl([17, 4], [14, 11], [17, 11], [13, 20]),
  /** Moon and sun at the same time. */
  sereneRenewal:
    ar(9, 12, 6, 90, 270) +
    ar(9, 12, 3.4, 90, 270) +
    ci(17, 10, 3.4) +
    rays(17, 10, 3.4, 6, 6, -90),
  /** A sun with a glowing core. */
  fervorBlessing:
    ci(C, C, 7.6) +
    ci(C, C, 3.4) +
    rays(C, C, 7.6, 10, 8, -90) +
    dot(C, C, 1),
  /** A sun rising over the horizon. */
  solarAscension:
    ar(C, 14, 6.4, 180, 360) +
    ln(2, 14, 22, 14) +
    rays(C, 14, 6.4, 10, 7, -180) +
    ln(4, 18, 20, 18),

  /* -------------------------- beastcaller - wild pack --------------------- */
  /** Three claws. */
  feralClaws: claws(3, 9, 4.5) + dot(19, 19, 0.9),
  /** Three claws in a pack, staggered. */
  packFrenzy:
    claws(3, 6, 3.4) +
    ln(3, 20, 21, 20) +
    dot(5, 6, 0.9) +
    dot(9, 5, 0.9) +
    dot(13, 6, 0.9),
  /** Two claws and a band between them. */
  huntersBond:
    ln(4, 20, 9, 5) +
    ln(20, 20, 15, 5) +
    ar(C, C, 5.4, 200, 340) +
    ci(C, 14, 1.6),
  /** An open maw with a sound cone. */
  alphaRoar:
    pg([3, 8], [11, 10], [11, 14], [3, 16]) +
    ln(5, 10, 9, 12) +
    ar(15, 12, 4, -50, 50) +
    ar(15, 12, 7.6, -50, 50),
  /** Four claws coming from four sides. */
  rendingPack:
    around(C, C, 4, (_x, _y, degrees) => {
      const [x0, y0] = at(C, C, 9, degrees);
      const [x1, y1] = at(C, C, 5, degrees + 12);
      return ln(x0, y0, x1, y1);
    }) +
    ci(C, C, 1.8),
  /** A hoof, a claw and a dust cloud. */
  stampedeOfTheWilds:
    ci(9, 8, 3.2) +
    ln(9, 11, 9, 18) +
    ln(5, 19, 9, 15) +
    claws(2, 4, 3) +
    dot(19, 18, 1.6) +
    dot(16, 20, 1.1),

  /* ------------------------- beastcaller - spiritbond -------------------- */
  /** A ghost fang with a tail. */
  astralFang:
    pl([9, 3], [14, 12], [10, 20]) +
    pl([9, 3], [6, 11], [10, 20]) +
    ar(C, C, 9, 20, 120) +
    dot(4, 6, 0.9),
  /** A spirit with two outstretched arms. */
  spiritSurge:
    ci(C, 6, 2.6) +
    ln(C, 8.6, C, 18) +
    ln(C, 11, 4, 8) +
    ln(C, 11, 20, 8) +
    ar(C, 19, 5, 200, 340),
  /** Two hands holding a light thread. */
  mendingBond:
    pl([4, 20], [8, 14], [5, 9]) +
    pl([20, 20], [16, 14], [19, 9]) +
    ln(7, 13, 17, 13) +
    dot(C, 13, 1.8) +
    ln(2, 22, 22, 22),
  /** A call made of rings. */
  echoingCall:
    ar(6, C, 4, -60, 60) +
    ar(7, C, 7.4, -60, 60) +
    ar(8, C, 10.6, -60, 60) +
    ln(15, 7, 15, 15),
  /** Two rings tied by one line. */
  soulLink:
    ci(7, C, 3.6) +
    ci(17, C, 3.6) +
    ln(10.6, C, 13.4, C) +
    dot(C, C, 0.9),
  /** A spirit beast inside a wreath. */
  avatarOfTheWild:
    dots(C, C, 9.4, 10, 0.9) +
    ci(C, 13, 4) +
    pl([8.5, 10], [7, 4], [10, 8]) +
    pl([15.5, 10], [17, 4], [14, 8]),

  /* ---------------------- beastcaller - primal warden --------------------- */
  /** A maw with teeth. */
  crushingMaw:
    pl([3, 8], [C, 11], [21, 8]) +
    pl([3, 16], [C, 13], [21, 16]) +
    pl([6, 9], [7.5, 12], [9, 9.4]) +
    pl([15, 9.4], [16.5, 12], [18, 9]),
  /** A hide with thorns on it. */
  thornyHide:
    pl([3, 16], [7, 10], [11, 15], [15, 9], [21, 15]) +
    ln(7, 10, 6, 5) +
    ln(15, 9, 16, 4) +
    ln(11, 15, 11, 10) +
    ln(3, 20, 21, 20),
  /** A nest with an egg. */
  heartyRoost:
    ar(C, 12, 8.4, 20, 160) +
    ci(C, 11, 3.4) +
    ln(4, 18, 8, 14) +
    ln(20, 18, 16, 14) +
    dot(8, 20, 0.9) +
    dot(16, 20, 0.9),
  /** A root hand grabbing out of the ground. */
  earthenGrip:
    ln(2, 19, 22, 19) +
    pl([7, 19], [7, 11], [9, 8]) +
    pl([11, 19], [11, 8]) +
    pl([15, 19], [15, 10], [17, 12]) +
    dot(7, 21, 0.9),
  /** A tree trunk used as a shield. */
  ancientBulwark:
    pg([8, 4], [16, 4], [17, 13], [C, 20], [7, 13]) +
    ln(C, 5, C, 18) +
    ln(9, 9, 15, 9) +
    ln(8, 14, 16, 14),
  /** A tree giant with a root work. */
  colossalAncient:
    ci(C, 6, 3) +
    ln(C, 9, C, 16) +
    ln(C, 11, 5, 8) +
    ln(C, 11, 19, 8) +
    pl([8, 16], [4, 21]) +
    pl([C, 16], [C, 22]) +
    pl([16, 16], [20, 21]),

  /* --------------------------- spellbinder - hexcraft --------------------- */
  /** A needle with an eye in its eye. */
  focusedHex:
    ln(4, 20, 18, 6) +
    ci(18, 6, 1.4) +
    ci(9, 15, 3.4) +
    ln(6, 15, 12, 15),
  /** A seal with four points. */
  contagionSeal:
    ci(C, C, 7.4) +
    dots(C, C, 4.4, 4, 1.1) +
    ln(C, 5, C, 8) +
    ln(C, 16, C, 19),
  /** Cloth with embroidery. */
  wardedRobes:
    pl([C, 4], [18, 9], [20, 21]) +
    pl([C, 4], [6, 9], [4, 21]) +
    pl([6, 21], [C, 17], [18, 21]) +
    ci(C, 9, 1.6),
  /** A seal that breaks apart. */
  ruinousSeal:
    ar(C, C, 7.4, -60, 120) +
    ar(C, C, 7.4, 150, 300) +
    ln(3, 3, 8, 8) +
    ln(21, 3, 16, 8) +
    dot(C, C, 1.4),
  /** Three needles that hang in the air. */
  lingeringCurse:
    ln(6, 3, 6, 15) +
    ln(C, 3, C, 18) +
    ln(18, 3, 18, 13) +
    dot(6, 17, 0.9) +
    dot(C, 20, 0.9) +
    dot(18, 15, 0.9),
  /** A big seal that closes inwards. */
  grandAnnulment:
    ci(C, C, 8.4) +
    ci(C, C, 5) +
    around(C, C, 4, (_x, _y, degrees) => {
      const [x0, y0] = at(C, C, 8.4, degrees + 20);
      const [x1, y1] = at(C, C, 5, degrees - 10);
      return ln(x0, y0, x1, y1);
    }),

  /* --------------------------- spellbinder - wardbind -------------------- */
  /** A cross with a glyph in the middle. */
  pinpointGlyph:
    ln(C, 3, C, 21) +
    ln(3, C, 21, C) +
    ci(C, C, 3.4) +
    dot(C, C, 1),
  /** A chain with three links. */
  bindingChains:
    ci(6, C, 3.4) +
    ci(11, C, 3.4) +
    ci(16, C, 3.4) +
    ci(20, C, 2.2),
  /** A lock with a shield. */
  arcaneGuard:
    pg([C, 6], [18, 9], [18, 14], [C, 21], [6, 14], [6, 9]) +
    ar(C, 9, 3, 180, 360) +
    dot(C, 14, 1.6),
  /** A chain that breaks in the middle. */
  shatteringBind:
    ci(6, C, 3.6) +
    ci(18, C, 3.6) +
    ln(10, 8, 12, 5) +
    ln(14, 8, 12, 5) +
    ln(10, 16, 12, 19) +
    ln(14, 16, 12, 19),
  /** A chain that wraps an anchor. */
  chainLockdown:
    ln(C, 3, C, 14) +
    ar(C, 14, 4.4, 0, 180) +
    ln(6, 16, 18, 16) +
    ln(6, 19, 18, 19) +
    ci(C, 21, 1.4),
  /** A crystal cage. */
  sanctumOfStasis:
    pg([C, 3], [19, 7], [19, 17], [C, 21], [5, 17], [5, 7]) +
    ln(9, 6, 9, 19) +
    ln(15, 6, 15, 19) +
    st(C, 12, 3.2, 1.2, 4),

  /* ------------------------ spellbinder - arcane boon -------------------- */
  /** An open book with a rune above it. */
  inspiredWard:
    pl([3, 10], [3, 19], [C, 17], [21, 19], [21, 10], [C, 12]) +
    ln(C, 12, C, 17) +
    ln(C, 3, C, 8) +
    ln(9, 5, 15, 5),
  /** Two arrows up, the second one far thicker. */
  amplifiedBoon:
    ln(7, 21, 7, 8) +
    pl([3, 12], [7, 7], [11, 12]) +
    ln(17, 21, 17, 8) +
    pl([12, 12], [17, 4], [22, 12]) +
    ln(13, 15, 21, 15),
  /** A seal with a spiral inside. */
  renewingSigil:
    ci(C, C, 8.4) +
    ar(C, C, 5.6, -90, 200) +
    ar(C, C, 3, 20, 300) +
    dot(C, C, 0.9),
  /** A seal with an echo ring behind it. */
  echoingBoon:
    ci(C, C, 6) +
    ar(C, C, 9.4, -120, 120) +
    dot(20, 12, 0.9) +
    ln(C - 3, C - 3, C + 3, C + 3),
  /** A cloak with seals on it. */
  protectiveMantle:
    pl([C, 3], [19, 8], [20, 21]) +
    pl([C, 3], [5, 8], [4, 21]) +
    dots(C, 13, 5.4, 3, 1.3, -60) +
    ln(C, 4, C, 10),
  /** Many lines running into one point. */
  arcaneConvergence:
    ln(2, 3, 17, 14) +
    ln(22, 3, 17, 14) +
    ln(2, 21, 14, 17) +
    ln(22, 21, 14, 17) +
    ln(C, 2, 15, 12) +
    ci(16, 15, 2.6),

  /* ---------------------------- sunweaver - radiance --------------------- */
  /** A small sun with eight rays. */
  solarLight: ci(C, C, 4.6) + rays(C, C, 5.6, 9.6, 8, -90) + dot(C, C, 1.2),
  /** A beam with an arrow head. */
  guidingRay:
    ln(3, 21, 16, 8) +
    pl([11, 8], [17, 8], [17, 14]) +
    ar(7, 17, 4.6, 190, 330),
  /** A sun with a long trail behind it. */
  warmthOverTime:
    ci(8, 8, 4) +
    rays(8, 8, 4.8, 7.6, 6, -90) +
    pl([13, 13], [17, 16], [14, 19], [19, 22]),
  /** A prism with three rays leaving it. */
  refractedLight:
    pg([C, 3], [20, 20], [4, 20]) +
    ln(C, 8, C, 14) +
    ln(15, 12, 22, 9) +
    ln(16, 15, 23, 16) +
    ln(14, 18, 21, 22),
  /** An open hand with warm light in it. */
  mercifulGlow:
    pl([4, 21], [6, 15], [10, 13]) +
    pl([20, 21], [18, 15], [14, 13]) +
    ci(C, 11, 3.4) +
    rays(C, 11, 3.4, 6.4, 6, -90),
  /** A crown of suns. */
  coronaOfDawn:
    dots(C, C, 8.6, 12, 1.1) +
    ar(C, C, 4.6, 190, 350) +
    ci(C, 6, 2),

  /* ---------------------------- sunweaver - prismward -------------------- */
  /** A six sided crystal. */
  prismaticAegis:
    pg([C, 3], [19, 8], [19, 16], [C, 21], [5, 16], [5, 8]) +
    ln(C, 3, C, 21) +
    ln(5, 8, 19, 16),
  /** A crystal that bursts. */
  prismBurst:
    pg([C, 5], [16, 10], [16, 16], [C, 21], [8, 16], [8, 10]) +
    ln(C, 2, C, 4) +
    ln(3, 6, 6, 8) +
    ln(21, 6, 18, 8) +
    ln(2, 19, 5, 18),
  /** Mail made of diamonds. */
  crystalMail:
    around(C, C, 6, (_x, _y, degrees) => {
      const [cx, cy] = at(C, C, 5.4, degrees);
      return pg([cx, cy - 2.2], [cx + 2, cy], [cx, cy + 2.2], [cx - 2, cy]);
    }) +
    dot(C, C, 1.4),
  /** A crystal heart. */
  sanctuaryHealth:
    pg([C, 20], [5, 12], [5, 8], [8, 6], [C, 9], [16, 6], [19, 8], [19, 12]) +
    ln(C, 9, C, 19) +
    ln(8, 11, 16, 16),
  /** A prism shield. */
  refractiveGuard:
    pg([C, 4], [18, 9], [18, 14], [C, 20], [6, 14], [6, 9]) +
    ln(C, 4, C, 20) +
    ln(6, 9, 18, 14),
  /** A dome of prisms. */
  prismaticSanctuary:
    ar(C, 17, 9, 180, 360) +
    ln(3, 17, 21, 17) +
    ln(C, 8, C, 17) +
    dots(C, 12, 6.4, 5, 0.9, -140),

  /* ----------------------------- sunweaver - solstice -------------------- */
  /** A blossom made of light. */
  blessedGrace: bloom(C, C, 9, 5) + dot(C, C, 2) + rays(C, C, 9, 11.4, 5, -90),
  /** A sun with a spear. */
  fervorOfLight:
    ci(9, 15, 4) +
    rays(9, 15, 4.8, 7.4, 6, -90) +
    ln(13, 10, 21, 2) +
    st(21, 2, 2.4, 0.8, 4),
  /** A gleam with three sparks. */
  renewingGleam:
    ci(9, 13, 5) +
    rays(9, 13, 5, 8.4, 4, -90) +
    flash(16, 5, 2.4) +
    flash(20, 10, 1.8) +
    flash(4, 5, 1.6),
  /** A hand reaching for the sun. */
  sunKissedReach:
    ci(16, 7, 3.2) +
    rays(16, 7, 3.2, 5.2, 6, -90) +
    pl([4, 22], [7, 16], [12, 14]) +
    ln(7, 17, 11, 11),
  /** A hand with half a seal over it. */
  quickInvocation:
    pl([4, 21], [7, 14], [13, 13]) +
    ln(7, 15, 11, 17) +
    ar(C, 7, 6, 180, 300) +
    dot(7, 3, 1.2),
  /** A sun at its zenith. */
  highSolstice:
    ci(C, 16, 3.4) +
    rays(C, 16, 3.4, 6.6, 4, 0) +
    ln(C, 2, C, 10) +
    pl([9, 6], [C, 3], [15, 6]),

  /* --------------------------- hexweaver - affliction -------------------- */
  /** A withered hand, fingers hanging down. */
  witheredTouch:
    pl([5, 21], [6, 14]) +
    pl([9, 21], [9, 12]) +
    pl([13, 21], [12, 12]) +
    pl([17, 21], [15, 13]) +
    ln(4, 12, 16, 12),
  /** Three withered leaves. */
  lingeringBlight:
    pg([6, 21], [4, 12], [9, 6], [8, 14]) +
    pg([C, 21], [12, 9], [17, 4], [15, 13]) +
    pl([18, 21], [17, 14], [21, 10]),
  /** A circle with dots on its rim. */
  plagueSpread: ci(C, C, 6.4) + dots(C, C, 9.4, 8, 1) + dot(C, C, 1.4),
  /** A wound with three spots. */
  festeringWounds:
    pl([3, 16], [9, 9], [15, 16], [21, 7]) +
    dot(9, 18, 1.4) +
    dot(C, 20, 1.4) +
    dot(15, 19, 1.4) +
    ln(3, 22, 21, 22),
  /** A hood without a face. */
  shadowShroud:
    pl([C, 3], [19, 9], [19, 21]) +
    pl([C, 3], [5, 9], [5, 21]) +
    ar(C, 13, 4.4, 180, 360) +
    ln(8, 21, 16, 21),
  /** An eye with a root work around it. */
  abyssalPandemic:
    ci(C, 9, 3.4) +
    dot(C, 9, 1) +
    ln(2, 9, 8, 9) +
    ln(16, 9, 22, 9) +
    pl([7, 20], [6, 14], [4, 11]) +
    pl([C, 21], [C, 16]) +
    pl([17, 20], [18, 14], [20, 11]),

  /* ---------------------------- hexweaver - soulrend --------------------- */
  /** A hand pulling a spirit out of a body. */
  soulSiphon:
    pl([4, 21], [7, 15], [12, 13]) +
    ln(7, 16, 11, 18) +
    ci(17, 7, 2.6) +
    ln(17, 10, 17, 15) +
    ar(19, 12, 3.4, 240, 360),
  /** Two ghosts behind each other. */
  soulEcho:
    ci(8, 7, 2.4) +
    ln(8, 10, 8, 18) +
    ln(8, 12, 4, 15) +
    ci(16, 9, 1.8) +
    ln(16, 12, 16, 18) +
    ln(16, 13, 19, 15),
  /** A goblet with drops. */
  bloodFeast:
    ar(C, 8, 5.4, 0, 180) +
    ln(C, 13, C, 19) +
    ln(8, 20, 16, 20) +
    dot(6, 12, 1.1) +
    dot(C, 15, 1.1) +
    dot(18, 12, 1.1),
  /** A blade with a hole in the middle. */
  hollowStrike: blade(6, 19, 12) + ci(14, 11, 2.6) + ln(3, 22, 9, 22),
  /** A bone used as a shield. */
  boneWard:
    pl([9, 3], [14, 3], [15, 12], [C, 20], [9, 12]) +
    ci(9, 3, 1.2) +
    ci(14, 3, 1.2) +
    ln(10, 9, 14, 9),
  /** A rift with faces inside it. */
  riftOfSouls:
    pl([C, 2], [16, 8], [14, 15], [C, 22], [10, 15], [8, 8], [C, 2]) +
    dot(11, 9, 1) +
    dot(14, 13, 1) +
    dot(12, 17, 1),

  /* ---------------------------- hexweaver - dreadhex --------------------- */
  /** An eye with a needle in it. */
  hexedPrecision: ci(C, C, 4) + dot(C, C, 1.2) + ln(3, 21, 21, 3) + ln(2, 4, 6, 8),
  /** An hourglass. */
  doomSurge:
    pl([5, 3], [19, 3], [C, 12], [19, 21], [5, 21], [C, 12]) +
    ln(3, 21, 21, 21) +
    dot(C, 8, 0.9) +
    dot(C, 16, 0.9),
  /** Armour with a shadow crack. */
  gloomArmor:
    pg([5, 5], [19, 5], [19, 14], [C, 21], [5, 14]) +
    pl([C, 5], [10, 10], [14, 12], [11, 18]) +
    ln(8, 8, 16, 8),
  /** A chain made of seals. */
  chainHex: dots(C, 9, 8, 3, 2.2, 180) + ln(4, 9, 20, 9) + dot(6, 17, 1.2) + dot(18, 17, 1.2),
  /** A seal with an eye. */
  dreadSigil: ci(C, C, 8.4) + ci(C, C, 3.6) + dot(C, C, 1.2) + dots(C, C, 6, 6, 0.8),
  /** A broken crown. */
  hexOfRuin:
    pl([3, 17], [4, 6], [9, 11], [C, 4], [15, 11], [20, 6], [21, 17]) +
    pg([5, 20], [12, 18], [14, 21], [8, 22]) +
    ln(2, 12, 6, 14),
};
