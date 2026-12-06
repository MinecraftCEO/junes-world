/**
 * Dungeon Starter 3D - the skill kit of every class + talent tree.
 *
 * Eight classes, three talent trees each: 24 play styles, every one with its own
 * six buttons (144 skills). The names come from the talent trees in
 * `src/core/character.ts`, so a button always says what its tree is about
 * ("Withered Touch", "Starfall Volley", ...).
 *
 * The icons are our own SVG strokes - no Blizzard artwork is used anywhere in
 * this project (copyright), the shapes only follow the usual fantasy language
 * (blade, bolt, shield, skull, sun ...).
 *
 * Slot layout of a kit (same colours as the HUD):
 * 1..3 class skills (the base of this play style),
 * 4..5 the two tree skills,
 * 6 the ultimate of the tree.
 *
 * Pure data (no DOM, no three.js), so the headless checks can import it.
 */
import type { ClassId } from './character';
import { ICONS } from './skillIcons';
import { STARTER_SKILLS } from './skills';
import type { CastExtra, SkillDefinition, SkillFx, SkillKind } from './skills';

/**
 * Colours of the casts. Every skill carries its own tone, so two buttons of the
 * same kit never glow alike (see ABILITY_LOOKS.md, chapter 2 for the ramps).
 */
const TINT = {
  steel: 0xffd7a0,
  arrow: 0xffe27a,
  arcane: 0x8fb4ff,
  fire: 0xff9a4a,
  frost: 0x8fe4ff,
  holy: 0xffe9a8,
  sun: 0xffc44d,
  shadow: 0xa06bff,
  decay: 0x9f7bd6,
  plague: 0xa8d95f,
  heal: 0x7dffb0,
  shield: 0x9fc4ff,
  wind: 0xbdf0ff,
  rune: 0xb08bff,
  chain: 0x8cd0ff,
  song: 0xffa8d8,
  trap: 0xc8d46a,
  snare: 0xc2e07a,
  spirit: 0x9fe8dc,
  drain: 0xc07bff,
  stomp: 0xe0a45a,
  slam: 0xffb066,
  /* tones the 144 own looks needed on top of the first palette */
  bone: 0xf2ecd8,
  moss: 0x9fd06a,
  rust: 0xd07a4a,
  stone: 0xb8c6d8,
  pearl: 0xf4f0ff,
  rose: 0xffb8c8,
  ember: 0xff7a4a,
  poison: 0x8fe07a,
  magenta: 0xff5fd0,
  glass: 0xd8f0ff,
  dusk: 0xb9a0d8,
  apricot: 0xffc9a0,
  ink: 0x8a7ab0,
  emerald: 0x6fe0a8,
  peach: 0xffd8a8,
  ice: 0xc0f0ff,
  ash: 0xc0b8a8,
  lime: 0xd8ff8a,
  copper: 0xe8a068,
  cyan: 0x80fff0,
} as const;

interface SkillSeed {
  readonly name: string;
  /** Own stroke icon of this skill (see `src/core/skillIcons.ts`). */
  readonly icon: string;
  /** Shape the 3D layer plays for this skill. */
  readonly fx: SkillFx;
  /** Colour of that cast. */
  readonly color: number;
  /** Signature ingredient on top of the shape (ABILITY_LOOKS.md, N1-N12). */
  readonly extra?: CastExtra;
  /** Seconds until the button is ready again. */
  readonly cooldown: number;
  /** Damage per target (0 = utility skill). */
  readonly damage?: number;
  /** Reach in world units. */
  readonly range?: number;
  /** Targets one cast can hit. */
  readonly targets?: number;
  /** Health restored to the hero. */
  readonly heal?: number;
  /** Forward dash in world units. */
  readonly dash?: number;
}

export interface TreeKit {
  readonly classId: ClassId;
  /** Full tree id from `src/core/character.ts` (e.g. "hexweaver-affliction"). */
  readonly treeId: string;
  readonly skills: readonly [
    SkillDefinition,
    SkillDefinition,
    SkillDefinition,
    SkillDefinition,
    SkillDefinition,
    SkillDefinition,
  ];
}

interface KitSeed {
  readonly classId: ClassId;
  readonly slug: string;
  readonly skills: readonly SkillSeed[];
}

/** 1..3 class, 4..5 tree, 6 ultima - the colour of the HUD button follows it. */
function kindOfSlot(index: number): SkillKind {
  if (index === 5) {
    return 'ultima';
  }
  return index < 3 ? 'class' : 'tree';
}

function makeSkill(treeId: string, index: number, seed: SkillSeed): SkillDefinition {
  const kind = kindOfSlot(index);
  // Two game rules stay on top of the look a skill names: a dash is a trail and
  // the ultimate of a tree bursts - everything else is the skill's own data.
  let fx: SkillFx = seed.fx;
  if (seed.dash !== undefined && seed.dash > 0) {
    fx = 'dash';
  } else if (index === 5) {
    fx = 'nova';
  }
  return {
    id: `${treeId}-s${index + 1}`,
    name: seed.name,
    kind,
    keyBadge: String(index + 1),
    altKeys: kind === 'ultima' ? ['R'] : [],
    iconPath: seed.icon,
    fx,
    fxColor: seed.color,
    extra: seed.extra,
    cooldown: seed.cooldown,
    damage: seed.damage ?? 0,
    range: seed.range ?? 0,
    maxTargets: seed.targets ?? 0,
    heal: seed.heal ?? 0,
    dash: seed.dash ?? 0,
  };
}

function kit(classId: ClassId, slug: string, skills: readonly SkillSeed[]): KitSeed {
  return { classId, slug, skills };
}

const KIT_SEEDS: readonly KitSeed[] = [
  kit('wayfarer', 'marksman', [
    { name: 'Piercing Shot', icon: ICONS.piercingShot, fx: 'shot', color: TINT.arrow, extra: 'turn', cooldown: 0.9, damage: 22, range: 4.2, targets: 1 },
    { name: 'Barbed Tips', icon: ICONS.barbedTips, fx: 'shot', color: TINT.trap, extra: 'stay', cooldown: 5, damage: 14, range: 3.4, targets: 3 },
    { name: 'Nimble Footwork', icon: ICONS.nimbleFootwork, fx: 'dash', color: TINT.wind, extra: 'echo', cooldown: 5, dash: 3.4 },
    { name: 'Double Tap', icon: ICONS.doubleTap, fx: 'shot', color: TINT.arcane, extra: 'chain', cooldown: 4, damage: 16, range: 3.6, targets: 2 },
    { name: 'Headhunter', icon: ICONS.headhunter, fx: 'shot', color: TINT.sun, extra: 'inward', cooldown: 6, damage: 30, range: 4.6, targets: 1 },
    { name: 'Starfall Volley', icon: ICONS.starfallVolley, fx: 'nova', color: TINT.pearl, extra: 'wreath', cooldown: 14, damage: 55, range: 4.8, targets: 12 },
  ]),
  kit('wayfarer', 'trapper', [
    { name: 'Venomous Edge', icon: ICONS.venomousEdge, fx: 'slash', color: TINT.poison, extra: 'stay', cooldown: 0.9, damage: 18, range: 3.2, targets: 1 },
    { name: 'Thorn Volley', icon: ICONS.thornVolley, fx: 'shot', color: TINT.lime, extra: 'crawl', cooldown: 4, damage: 16, range: 3.6, targets: 4 },
    { name: 'Evasive Roll', icon: ICONS.evasiveRoll, fx: 'dash', color: TINT.ash, extra: 'wall', cooldown: 5, dash: 3.6 },
    { name: 'Chain Snare', icon: ICONS.chainSnare, fx: 'slam', color: TINT.snare, extra: 'inward', cooldown: 7, damage: 14, range: 4.2, targets: 6 },
    { name: 'Explosive Payload', icon: ICONS.explosivePayload, fx: 'shot', color: TINT.fire, extra: 'echo', cooldown: 6, damage: 28, range: 3, targets: 2 },
    { name: 'Apex Stampede', icon: ICONS.apexStampede, fx: 'nova', color: TINT.moss, extra: 'wreath', cooldown: 14, damage: 55, range: 4.4, targets: 12 },
  ]),
  kit('wayfarer', 'skirmisher', [
    { name: 'Quickstrike', icon: ICONS.quickstrike, fx: 'slash', color: TINT.pearl, extra: 'echo', cooldown: 0.9, damage: 20, range: 2.6, targets: 1 },
    { name: 'Rending Strikes', icon: ICONS.rendingStrikes, fx: 'slash', color: TINT.ice, extra: 'stay', cooldown: 4, damage: 17, range: 3.2, targets: 3 },
    { name: 'Slippery Step', icon: ICONS.slipperyStep, fx: 'dash', color: TINT.glass, extra: 'wall', cooldown: 4, dash: 3.6 },
    { name: 'Flurry Combo', icon: ICONS.flurryCombo, fx: 'slash', color: TINT.steel, extra: 'inward', cooldown: 5, damage: 22, range: 2.8, targets: 2 },
    { name: 'Hit and Run', icon: ICONS.hitAndRun, fx: 'dash', color: TINT.wind, extra: 'turn', cooldown: 6, damage: 18, range: 2.4, targets: 1, dash: 2.8 },
    { name: 'Tempest Blitz', icon: ICONS.tempestBlitz, fx: 'nova', color: TINT.cyan, extra: 'wreath', cooldown: 14, damage: 55, range: 4.4, targets: 12 },
  ]),
  kit('spellsword', 'bladeweaver', [
    { name: 'Sharp Edge', icon: ICONS.sharpEdge, fx: 'slash', color: TINT.pearl, extra: 'stay', cooldown: 0.9, damage: 22, range: 2.6, targets: 1 },
    { name: 'Blade Flurry', icon: ICONS.bladeFlurry, fx: 'slash', color: TINT.steel, extra: 'wreath', cooldown: 4, damage: 18, range: 2.8, targets: 3 },
    { name: 'Parry Guard', icon: ICONS.parryGuard, fx: 'shield', color: TINT.ice, extra: 'turn', cooldown: 10, heal: 22 },
    { name: 'Deep Gash', icon: ICONS.deepGash, fx: 'slash', color: TINT.ember, extra: 'inward', cooldown: 5, damage: 15, range: 2.6, targets: 2 },
    { name: 'Executioner', icon: ICONS.executioner, fx: 'slash', color: TINT.stone, extra: 'wall', cooldown: 6, damage: 32, range: 2.8, targets: 1 },
    { name: 'Severing Tempest', icon: ICONS.severingTempest, fx: 'nova', color: TINT.glass, extra: 'echo', cooldown: 14, damage: 55, range: 3.8, targets: 8 },
  ]),
  kit('spellsword', 'spellblade', [
    { name: 'Charged Strike', icon: ICONS.chargedStrike, fx: 'slash', color: TINT.arcane, extra: 'echo', cooldown: 0.9, damage: 21, range: 2.8, targets: 1 },
    { name: 'Elemental Infusion', icon: ICONS.elementalInfusion, fx: 'shot', color: TINT.fire, extra: 'stay', cooldown: 4, damage: 16, range: 3, targets: 3 },
    { name: 'Spell Ward', icon: ICONS.spellWard, fx: 'shield', color: TINT.rune, extra: 'turn', cooldown: 11, heal: 24 },
    { name: 'Arcane Burn', icon: ICONS.arcaneBurn, fx: 'beam', color: TINT.dusk, extra: 'wall', cooldown: 6, damage: 24, range: 3.2, targets: 2 },
    { name: 'Arcane Echo', icon: ICONS.arcaneEcho, fx: 'shot', color: TINT.ice, extra: 'inward', cooldown: 7, damage: 30, range: 3.6, targets: 2 },
    { name: 'Astral Cataclysm', icon: ICONS.astralCataclysm, fx: 'nova', color: TINT.glass, extra: 'wreath', cooldown: 14, damage: 58, range: 4.2, targets: 10 },
  ]),
  kit('spellsword', 'battledancer', [
    { name: 'Whirling Haste', icon: ICONS.whirlingHaste, fx: 'slash', color: TINT.cyan, extra: 'echo', cooldown: 0.8, damage: 18, range: 2.6, targets: 1 },
    { name: 'Whirlwind Edge', icon: ICONS.whirlwindEdge, fx: 'slam', color: TINT.glass, extra: 'wreath', cooldown: 4, damage: 15, range: 3.2, targets: 5 },
    { name: 'Quickstep', icon: ICONS.quickstep, fx: 'dash', color: TINT.wind, extra: 'chain', cooldown: 4, dash: 3.6 },
    { name: 'Footwork Rhythm', icon: ICONS.footworkRhythm, fx: 'slash', color: TINT.spirit, extra: 'turn', cooldown: 5, damage: 22, range: 2.8, targets: 2 },
    { name: 'Dance of Blades', icon: ICONS.danceOfBlades, fx: 'slash', color: TINT.frost, extra: 'stay', cooldown: 6, damage: 26, range: 2.8, targets: 3 },
    { name: 'Phantom Blade Waltz', icon: ICONS.phantomBladeWaltz, fx: 'nova', color: TINT.emerald, extra: 'wall', cooldown: 14, damage: 52, range: 4, targets: 10 },
  ]),
  kit('ironclad', 'bulwark', [
    { name: 'Heavy Bash', icon: ICONS.heavyBash, fx: 'slam', color: TINT.stone, extra: 'turn', cooldown: 1.2, damage: 16, range: 2.6, targets: 1 },
    { name: 'Phalanx Wall', icon: ICONS.phalanxWall, fx: 'slam', color: TINT.ash, extra: 'wall', cooldown: 4, damage: 14, range: 3, targets: 4 },
    { name: 'Stonewall', icon: ICONS.stonewall, fx: 'shield', color: TINT.copper, extra: 'crawl', cooldown: 9, heal: 26 },
    { name: 'Enduring Heart', icon: ICONS.enduringHeart, fx: 'heal', color: TINT.ice, extra: 'inward', cooldown: 12, heal: 30 },
    { name: 'Rebounding Shield', icon: ICONS.reboundingShield, fx: 'slam', color: TINT.shield, extra: 'echo', cooldown: 5, damage: 22, range: 2.8, targets: 2 },
    { name: 'Citadel Aegis', icon: ICONS.citadelAegis, fx: 'nova', color: TINT.bone, extra: 'stay', cooldown: 14, damage: 50, range: 3.8, targets: 8, heal: 20 },
  ]),
  kit('ironclad', 'juggernaut', [
    { name: 'Crushing Might', icon: ICONS.crushingMight, fx: 'slash', color: TINT.rust, extra: 'crawl', cooldown: 1.1, damage: 20, range: 2.6, targets: 1 },
    { name: 'Spiked Retaliation', icon: ICONS.spikedRetaliation, fx: 'beam', color: TINT.copper, extra: 'wreath', cooldown: 4, damage: 16, range: 2.8, targets: 3 },
    { name: 'Titan Stamina', icon: ICONS.titanStamina, fx: 'heal', color: TINT.ash, extra: 'echo', cooldown: 10, heal: 24 },
    { name: 'Seismic Slam', icon: ICONS.seismicSlam, fx: 'slam', color: TINT.ember, extra: 'wall', cooldown: 5, damage: 18, range: 3.4, targets: 5 },
    { name: 'Second Breath', icon: ICONS.secondBreath, fx: 'heal', color: TINT.apricot, extra: 'stay', cooldown: 12, heal: 20 },
    { name: 'Earthshatter Colossus', icon: ICONS.earthshatterColossus, fx: 'nova', color: TINT.stomp, extra: 'turn', cooldown: 14, damage: 58, range: 4, targets: 10 },
  ]),
  kit('ironclad', 'runeguard', [
    { name: 'Runic Force', icon: ICONS.runicForce, fx: 'slash', color: TINT.sun, extra: 'turn', cooldown: 1.1, damage: 19, range: 2.6, targets: 1 },
    { name: 'Arcane Counter', icon: ICONS.arcaneCounter, fx: 'beam', color: TINT.arcane, extra: 'wreath', cooldown: 5, damage: 20, range: 3, targets: 3 },
    { name: 'Lifebind Rune', icon: ICONS.lifebindRune, fx: 'heal', color: TINT.rune, extra: 'chain', cooldown: 11, heal: 28 },
    { name: 'Sigil Resonance', icon: ICONS.sigilResonance, fx: 'beam', color: TINT.dusk, extra: 'inward', cooldown: 6, damage: 26, range: 3.2, targets: 2 },
    { name: 'Iron Sanctuary', icon: ICONS.ironSanctuary, fx: 'shield', color: TINT.shield, extra: 'stay', cooldown: 12, heal: 22 },
    { name: 'Aegis of the Ancients', icon: ICONS.aegisOfTheAncients, fx: 'nova', color: TINT.stone, extra: 'wall', cooldown: 14, damage: 52, range: 4, targets: 10, heal: 20 },
  ]),
  kit('dawnpriest', 'dawnlight', [
    { name: 'Radiant Touch', icon: ICONS.radiantTouch, fx: 'heal', color: TINT.holy, extra: 'stay', cooldown: 6, heal: 24 },
    { name: 'Circle of Dawn', icon: ICONS.circleOfDawn, fx: 'slam', color: TINT.sun, extra: 'wreath', cooldown: 6, damage: 15, range: 3.6, targets: 4 },
    { name: 'Renewing Prayer', icon: ICONS.renewingPrayer, fx: 'heal', color: TINT.pearl, extra: 'echo', cooldown: 11, heal: 30 },
    { name: 'Chain Blessing', icon: ICONS.chainBlessing, fx: 'heal', color: TINT.rose, extra: 'chain', cooldown: 8, heal: 20 },
    { name: 'Critical Grace', icon: ICONS.criticalGrace, fx: 'beam', color: TINT.apricot, extra: 'turn', cooldown: 5, damage: 22, range: 3.2, targets: 1 },
    { name: 'Hymn of First Light', icon: ICONS.hymnOfFirstLight, fx: 'nova', color: TINT.bone, extra: 'inward', cooldown: 14, damage: 30, range: 4, targets: 8, heal: 40 },
  ]),
  kit('dawnpriest', 'graceward', [
    { name: 'Aegis of Dawn', icon: ICONS.aegisOfDawn, fx: 'shield', color: TINT.pearl, extra: 'turn', cooldown: 8, heal: 26 },
    { name: 'Protective Bloom', icon: ICONS.protectiveBloom, fx: 'heal', color: TINT.rose, extra: 'wreath', cooldown: 7, heal: 22 },
    { name: 'Vesper Plate', icon: ICONS.vesperPlate, fx: 'beam', color: TINT.ice, extra: 'wall', cooldown: 6, damage: 14, range: 3.4, targets: 3 },
    { name: 'Sanctuary Heart', icon: ICONS.sanctuaryHeart, fx: 'heal', color: TINT.bone, extra: 'inward', cooldown: 12, heal: 30 },
    { name: 'Steadfast Cover', icon: ICONS.steadfastCover, fx: 'slam', color: TINT.glass, extra: 'stay', cooldown: 5, damage: 20, range: 3, targets: 1 },
    { name: 'Sanctum of Dawn', icon: ICONS.sanctumOfDawn, fx: 'nova', color: TINT.holy, extra: 'echo', cooldown: 14, damage: 24, range: 4, targets: 8, heal: 44 },
  ]),
  kit('dawnpriest', 'daybreak', [
    { name: 'Luminous Blessing', icon: ICONS.luminousBlessing, fx: 'heal', color: TINT.holy, extra: 'turn', cooldown: 7, heal: 24 },
    { name: 'Lingering Light', icon: ICONS.lingeringLight, fx: 'heal', color: TINT.sun, extra: 'echo', cooldown: 10, heal: 28 },
    { name: 'Dawn Crit', icon: ICONS.dawnCrit, fx: 'beam', color: TINT.ember, extra: 'stay', cooldown: 6, damage: 18, range: 3.4, targets: 2 },
    { name: 'Serene Renewal', icon: ICONS.sereneRenewal, fx: 'heal', color: TINT.rose, extra: 'inward', cooldown: 11, heal: 26 },
    { name: 'Fervor Blessing', icon: ICONS.fervorBlessing, fx: 'beam', color: TINT.apricot, extra: 'wreath', cooldown: 5, damage: 22, range: 3, targets: 1 },
    { name: 'Solar Ascension', icon: ICONS.solarAscension, fx: 'nova', color: TINT.peach, extra: 'wall', cooldown: 14, damage: 26, range: 4, targets: 8, heal: 42 },
  ]),
  kit('beastcaller', 'wild-pack', [
    { name: 'Feral Claws', icon: ICONS.feralClaws, fx: 'slash', color: TINT.copper, extra: 'wreath', cooldown: 0.9, damage: 21, range: 2.6, targets: 1 },
    { name: 'Pack Frenzy', icon: ICONS.packFrenzy, fx: 'slash', color: TINT.rust, extra: 'turn', cooldown: 4, damage: 16, range: 3, targets: 3 },
    { name: "Hunter's Bond", icon: ICONS.huntersBond, fx: 'heal', color: TINT.spirit, extra: 'inward', cooldown: 9, heal: 20 },
    { name: 'Alpha Roar', icon: ICONS.alphaRoar, fx: 'slam', color: TINT.apricot, extra: 'echo', cooldown: 5, damage: 24, range: 2.8, targets: 2 },
    { name: 'Rending Pack', icon: ICONS.rendingPack, fx: 'slash', color: TINT.ember, extra: 'crawl', cooldown: 6, damage: 18, range: 3.4, targets: 4 },
    { name: 'Stampede of the Wilds', icon: ICONS.stampedeOfTheWilds, fx: 'nova', color: TINT.stomp, extra: 'wall', cooldown: 14, damage: 56, range: 4.2, targets: 10 },
  ]),
  kit('beastcaller', 'spiritbond', [
    { name: 'Astral Fang', icon: ICONS.astralFang, fx: 'slash', color: TINT.spirit, extra: 'echo', cooldown: 0.9, damage: 20, range: 2.8, targets: 1 },
    { name: 'Spirit Surge', icon: ICONS.spiritSurge, fx: 'shot', color: TINT.cyan, extra: 'wreath', cooldown: 5, damage: 22, range: 3.2, targets: 2 },
    { name: 'Mending Bond', icon: ICONS.mendingBond, fx: 'heal', color: TINT.bone, extra: 'stay', cooldown: 9, heal: 26 },
    { name: 'Echoing Call', icon: ICONS.echoingCall, fx: 'slam', color: TINT.ice, extra: 'chain', cooldown: 6, damage: 18, range: 3.4, targets: 4 },
    { name: 'Soul Link', icon: ICONS.soulLink, fx: 'heal', color: TINT.glass, extra: 'turn', cooldown: 11, heal: 24 },
    { name: 'Avatar of the Wild', icon: ICONS.avatarOfTheWild, fx: 'nova', color: TINT.emerald, extra: 'inward', cooldown: 14, damage: 54, range: 4, targets: 10, heal: 20 },
  ]),
  kit('beastcaller', 'primal-warden', [
    { name: 'Crushing Maw', icon: ICONS.crushingMaw, fx: 'slash', color: TINT.moss, extra: 'turn', cooldown: 1.1, damage: 20, range: 2.6, targets: 1 },
    { name: 'Thorny Hide', icon: ICONS.thornyHide, fx: 'beam', color: TINT.lime, extra: 'wreath', cooldown: 4, damage: 18, range: 3, targets: 3 },
    { name: 'Hearty Roost', icon: ICONS.heartyRoost, fx: 'heal', color: TINT.copper, extra: 'stay', cooldown: 10, heal: 26 },
    { name: 'Earthen Grip', icon: ICONS.earthenGrip, fx: 'slam', color: TINT.ash, extra: 'crawl', cooldown: 5, damage: 16, range: 3.2, targets: 4 },
    { name: 'Ancient Bulwark', icon: ICONS.ancientBulwark, fx: 'shield', color: TINT.emerald, extra: 'inward', cooldown: 11, heal: 22 },
    { name: 'Colossal Ancient', icon: ICONS.colossalAncient, fx: 'nova', color: TINT.rust, extra: 'echo', cooldown: 14, damage: 52, range: 4, targets: 10, heal: 16 },
  ]),
  kit('spellbinder', 'hexcraft', [
    { name: 'Focused Hex', icon: ICONS.focusedHex, fx: 'shot', color: TINT.shadow, extra: 'stay', cooldown: 1, damage: 18, range: 3.2, targets: 1 },
    { name: 'Contagion Seal', icon: ICONS.contagionSeal, fx: 'beam', color: TINT.poison, extra: 'turn', cooldown: 5, damage: 14, range: 3.6, targets: 4 },
    { name: 'Warded Robes', icon: ICONS.wardedRobes, fx: 'shield', color: TINT.dusk, extra: 'wall', cooldown: 11, heal: 22 },
    { name: 'Ruinous Seal', icon: ICONS.ruinousSeal, fx: 'beam', color: TINT.plague, extra: 'inward', cooldown: 6, damage: 24, range: 3.4, targets: 2 },
    { name: 'Lingering Curse', icon: ICONS.lingeringCurse, fx: 'hex', color: TINT.ink, extra: 'crawl', cooldown: 7, damage: 14, range: 3.8, targets: 5 },
    { name: 'Grand Annulment', icon: ICONS.grandAnnulment, fx: 'nova', color: TINT.rune, extra: 'wreath', cooldown: 14, damage: 50, range: 4.2, targets: 12 },
  ]),
  kit('spellbinder', 'wardbind', [
    { name: 'Pinpoint Glyph', icon: ICONS.pinpointGlyph, fx: 'beam', color: TINT.chain, extra: 'turn', cooldown: 1, damage: 19, range: 3.2, targets: 1 },
    { name: 'Binding Chains', icon: ICONS.bindingChains, fx: 'beam', color: TINT.ice, extra: 'chain', cooldown: 5, damage: 13, range: 3.8, targets: 5 },
    { name: 'Arcane Guard', icon: ICONS.arcaneGuard, fx: 'shield', color: TINT.shield, extra: 'wall', cooldown: 11, heal: 24 },
    { name: 'Shattering Bind', icon: ICONS.shatteringBind, fx: 'slam', color: TINT.cyan, extra: 'wreath', cooldown: 6, damage: 26, range: 3.2, targets: 2 },
    { name: 'Chain Lockdown', icon: ICONS.chainLockdown, fx: 'beam', color: TINT.stone, extra: 'inward', cooldown: 7, damage: 12, range: 4, targets: 6 },
    { name: 'Sanctum of Stasis', icon: ICONS.sanctumOfStasis, fx: 'nova', color: TINT.frost, extra: 'stay', cooldown: 14, damage: 48, range: 4.4, targets: 12 },
  ]),
  kit('spellbinder', 'arcane-boon', [
    { name: 'Inspired Ward', icon: ICONS.inspiredWard, fx: 'beam', color: TINT.cyan, extra: 'turn', cooldown: 1, damage: 18, range: 3.2, targets: 1 },
    { name: 'Amplified Boon', icon: ICONS.amplifiedBoon, fx: 'shot', color: TINT.arcane, extra: 'echo', cooldown: 5, damage: 20, range: 3.2, targets: 2 },
    { name: 'Renewing Sigil', icon: ICONS.renewingSigil, fx: 'heal', color: TINT.emerald, extra: 'crawl', cooldown: 9, heal: 24 },
    { name: 'Echoing Boon', icon: ICONS.echoingBoon, fx: 'beam', color: TINT.glass, extra: 'stay', cooldown: 6, damage: 16, range: 3.6, targets: 4 },
    { name: 'Protective Mantle', icon: ICONS.protectiveMantle, fx: 'shield', color: TINT.pearl, extra: 'inward', cooldown: 11, heal: 22 },
    { name: 'Arcane Convergence', icon: ICONS.arcaneConvergence, fx: 'nova', color: TINT.ice, extra: 'wall', cooldown: 14, damage: 50, range: 4.2, targets: 10 },
  ]),
  kit('sunweaver', 'radiance', [
    { name: 'Solar Light', icon: ICONS.solarLight, fx: 'heal', color: TINT.sun, extra: 'stay', cooldown: 6, heal: 24 },
    { name: 'Guiding Ray', icon: ICONS.guidingRay, fx: 'beam', color: TINT.holy, extra: 'wall', cooldown: 6, damage: 16, range: 3.6, targets: 4 },
    { name: 'Warmth Over Time', icon: ICONS.warmthOverTime, fx: 'heal', color: TINT.apricot, extra: 'echo', cooldown: 11, heal: 30 },
    { name: 'Refracted Light', icon: ICONS.refractedLight, fx: 'heal', color: TINT.glass, extra: 'chain', cooldown: 8, heal: 20 },
    { name: 'Merciful Glow', icon: ICONS.mercifulGlow, fx: 'slam', color: TINT.peach, extra: 'turn', cooldown: 5, damage: 22, range: 3.2, targets: 1 },
    { name: 'Corona of Dawn', icon: ICONS.coronaOfDawn, fx: 'nova', color: TINT.bone, extra: 'wreath', cooldown: 14, damage: 28, range: 4.2, targets: 8, heal: 42 },
  ]),
  kit('sunweaver', 'prismward', [
    { name: 'Prismatic Aegis', icon: ICONS.prismaticAegis, fx: 'shield', color: TINT.glass, extra: 'echo', cooldown: 8, heal: 26 },
    { name: 'Prism Burst', icon: ICONS.prismBurst, fx: 'heal', color: TINT.cyan, extra: 'wreath', cooldown: 9, heal: 24 },
    { name: 'Crystal Mail', icon: ICONS.crystalMail, fx: 'beam', color: TINT.chain, extra: 'wall', cooldown: 6, damage: 14, range: 3.4, targets: 3 },
    { name: 'Sanctuary Health', icon: ICONS.sanctuaryHealth, fx: 'heal', color: TINT.pearl, extra: 'inward', cooldown: 12, heal: 30 },
    { name: 'Refractive Guard', icon: ICONS.refractiveGuard, fx: 'slam', color: TINT.holy, extra: 'stay', cooldown: 5, damage: 20, range: 3, targets: 1 },
    { name: 'Prismatic Sanctuary', icon: ICONS.prismaticSanctuary, fx: 'nova', color: TINT.rose, extra: 'chain', cooldown: 14, damage: 24, range: 4, targets: 8, heal: 44 },
  ]),
  kit('sunweaver', 'solstice', [
    { name: 'Blessed Grace', icon: ICONS.blessedGrace, fx: 'heal', color: TINT.peach, extra: 'wreath', cooldown: 7, heal: 24 },
    { name: 'Fervor of Light', icon: ICONS.fervorOfLight, fx: 'beam', color: TINT.ember, extra: 'wall', cooldown: 6, damage: 18, range: 3.4, targets: 2 },
    { name: 'Renewing Gleam', icon: ICONS.renewingGleam, fx: 'heal', color: TINT.rose, extra: 'echo', cooldown: 10, heal: 22 },
    { name: 'Sun-Kissed Reach', icon: ICONS.sunKissedReach, fx: 'beam', color: TINT.sun, extra: 'turn', cooldown: 6, damage: 16, range: 3.8, targets: 4 },
    { name: 'Quick Invocation', icon: ICONS.quickInvocation, fx: 'heal', color: TINT.glass, extra: 'stay', cooldown: 8, heal: 22 },
    { name: 'High Solstice', icon: ICONS.highSolstice, fx: 'nova', color: TINT.holy, extra: 'inward', cooldown: 14, damage: 30, range: 4.2, targets: 8, heal: 40 },
  ]),
  kit('hexweaver', 'affliction', [
    { name: 'Withered Touch', icon: ICONS.witheredTouch, fx: 'slash', color: TINT.plague, extra: 'crawl', cooldown: 0.9, damage: 20, range: 2.6, targets: 1 },
    { name: 'Lingering Blight', icon: ICONS.lingeringBlight, fx: 'hex', color: TINT.poison, extra: 'inward', cooldown: 4, damage: 16, range: 3.1, targets: 3 },
    { name: 'Plague Spread', icon: ICONS.plagueSpread, fx: 'slam', color: TINT.moss, extra: 'wreath', cooldown: 7, damage: 14, range: 3.4, targets: 5 },
    { name: 'Festering Wounds', icon: ICONS.festeringWounds, fx: 'slash', color: TINT.lime, extra: 'turn', cooldown: 6, damage: 26, range: 3.2, targets: 2 },
    { name: 'Shadow Shroud', icon: ICONS.shadowShroud, fx: 'shield', color: TINT.ink, extra: 'wall', cooldown: 11, heal: 24 },
    { name: 'Abyssal Pandemic', icon: ICONS.abyssalPandemic, fx: 'nova', color: TINT.shadow, extra: 'stay', cooldown: 14, damage: 55, range: 4.4, targets: 12 },
  ]),
  kit('hexweaver', 'soulrend', [
    { name: 'Soul Siphon', icon: ICONS.soulSiphon, fx: 'shot', color: TINT.magenta, extra: 'inward', cooldown: 1, damage: 22, range: 3.4, targets: 1 },
    { name: 'Soul Echo', icon: ICONS.soulEcho, fx: 'shot', color: TINT.shadow, extra: 'echo', cooldown: 5, damage: 18, range: 3.6, targets: 3 },
    { name: 'Blood Feast', icon: ICONS.bloodFeast, fx: 'heal', color: TINT.ember, extra: 'wreath', cooldown: 10, heal: 26 },
    { name: 'Hollow Strike', icon: ICONS.hollowStrike, fx: 'slash', color: TINT.drain, extra: 'turn', cooldown: 6, damage: 24, range: 2.8, targets: 1 },
    { name: 'Bone Ward', icon: ICONS.boneWard, fx: 'shield', color: TINT.bone, extra: 'wall', cooldown: 12, heal: 24 },
    { name: 'Rift of Souls', icon: ICONS.riftOfSouls, fx: 'nova', color: TINT.spirit, extra: 'stay', cooldown: 14, damage: 56, range: 4.2, targets: 10, heal: 24 },
  ]),
  kit('hexweaver', 'dreadhex', [
    { name: 'Hexed Precision', icon: ICONS.hexedPrecision, fx: 'shot', color: TINT.dusk, extra: 'stay', cooldown: 1, damage: 19, range: 3.2, targets: 1 },
    { name: 'Doom Surge', icon: ICONS.doomSurge, fx: 'slam', color: TINT.ink, extra: 'turn', cooldown: 6, damage: 26, range: 3.4, targets: 2 },
    { name: 'Gloom Armor', icon: ICONS.gloomArmor, fx: 'shield', color: TINT.ash, extra: 'wall', cooldown: 11, heal: 24 },
    { name: 'Chain Hex', icon: ICONS.chainHex, fx: 'beam', color: TINT.shadow, extra: 'chain', cooldown: 7, damage: 14, range: 3.8, targets: 5 },
    { name: 'Dread Sigil', icon: ICONS.dreadSigil, fx: 'beam', color: TINT.chain, extra: 'inward', cooldown: 5, damage: 16, range: 3.6, targets: 4 },
    { name: 'Hex of Ruin', icon: ICONS.hexOfRuin, fx: 'nova', color: TINT.magenta, extra: 'wreath', cooldown: 14, damage: 52, range: 4.2, targets: 12 },
  ]),
];

export const TREE_KITS: readonly TreeKit[] = KIT_SEEDS.map((seed) => {
  const treeId = `${seed.classId}-${seed.slug}`;
  const skills = seed.skills.map((skill, index) => makeSkill(treeId, index, skill));
  return {
    classId: seed.classId,
    treeId,
    skills: skills as unknown as TreeKit['skills'],
  };
});

/** The kit of one class + tree, or null when there is none. */
export function findKit(classId: ClassId | string, treeId: string): TreeKit | null {
  return TREE_KITS.find((kit) => kit.classId === classId && kit.treeId === treeId) ?? null;
}

/** The six buttons of a character; the neutral starter kit when unknown. */
export function loadoutFor(classId: ClassId | string, treeId: string): readonly SkillDefinition[] {
  return findKit(classId, treeId)?.skills ?? STARTER_SKILLS;
}

/** Every skill of every kit (for the headless checks). */
export function allKitSkills(): readonly SkillDefinition[] {
  return TREE_KITS.flatMap((kit) => [...kit.skills]);
}
