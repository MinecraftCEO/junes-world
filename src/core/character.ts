/**
 * Dungeon Starter 3D - races, classes and talent trees (pure data).
 *
 * Everything the character creation screen shows lives here, so the UI can never
 * invent a name or a bonus:
 * - eight playable races with the stat bonuses they grant,
 * - eight classes with their role,
 * - three talent trees per class, each with the full rank layout:
 *   Rank 5 (5 talents), Rank 3 (5 talents), Rank 2 (3 talents) and one
 *   Rank 1 ultimate.
 *
 * The race bonuses are real numbers: `src/core/stats.ts` turns them into the
 * combat values the run uses, so what a race card promises is what the hero
 * actually gets. The talents are data only - they are shown in the creation
 * screen and will drive the skill trees later.
 *
 * Pure data (no DOM, no three.js), so the headless checks can import it.
 */

export type Gender = 'male' | 'female';

export const GENDERS: readonly { readonly id: Gender; readonly name: string }[] = [
  { id: 'male', name: 'Male' },
  { id: 'female', name: 'Female' },
];

export type RaceId =
  | 'otherworlder'
  | 'dragonkin'
  | 'high_elf'
  | 'dark_elf'
  | 'dwarf'
  | 'lichborn'
  | 'golemkin'
  | 'starforged';

export type ClassId =
  | 'wayfarer'
  | 'spellsword'
  | 'ironclad'
  | 'dawnpriest'
  | 'beastcaller'
  | 'spellbinder'
  | 'sunweaver'
  | 'hexweaver';

/** A stat a race can boost. The keys are the derived combat values. */
export type StatKey =
  | 'adaptability'
  | 'movement_speed'
  | 'max_health'
  | 'crit_damage'
  | 'haste'
  | 'spell_power'
  | 'crit_chance'
  | 'armor'
  | 'dot_potency'
  | 'cooldown_reduction'
  | 'damage_reduction';

export const STAT_LABELS: Readonly<Record<StatKey, string>> = {
  adaptability: 'Adaptability',
  movement_speed: 'Movement Speed',
  max_health: 'Max Health',
  crit_damage: 'Crit Damage',
  haste: 'Haste',
  spell_power: 'Healing / Spell Power',
  crit_chance: 'Crit Chance',
  armor: 'Armor',
  dot_potency: 'DoT / Drain Potency',
  cooldown_reduction: 'Cooldown Reduction',
  damage_reduction: 'Damage Reduction',
};

/** `percent` = percentage points, `flat` = raw points (armour only). */
export type StatUnit = 'percent' | 'flat';

export interface RaceBonus {
  readonly stat: StatKey;
  /** 12 = +12 % for percent stats, 12 armour for flat stats. */
  readonly amount: number;
  readonly unit: StatUnit;
}

export interface RaceDefinition {
  readonly id: RaceId;
  readonly name: string;
  readonly description: string;
  /** Exactly two bonuses per race - the creation screen lists them all. */
  readonly bonuses: readonly RaceBonus[];
}

function percent(stat: StatKey, amount: number): RaceBonus {
  return { stat, amount, unit: 'percent' };
}

function flat(stat: StatKey, amount: number): RaceBonus {
  return { stat, amount, unit: 'flat' };
}

export const RACES: readonly RaceDefinition[] = [
  {
    id: 'otherworlder',
    name: 'Otherworlder',
    description: 'A traveller from another world - quick to learn and quick on the feet.',
    bonuses: [percent('adaptability', 5), percent('movement_speed', 8)],
  },
  {
    id: 'dragonkin',
    name: 'Dragonkin',
    description: 'Dragon blood: hard scales and brutal, heavy strikes.',
    bonuses: [percent('max_health', 12), percent('crit_damage', 20)],
  },
  {
    id: 'high_elf',
    name: 'High Elf',
    description: 'Centuries of light magic run in the blood.',
    bonuses: [percent('haste', 8), percent('spell_power', 10)],
  },
  {
    id: 'dark_elf',
    name: 'Dark Elf',
    description: 'Strikes from the shadow and always finds the weak spot.',
    bonuses: [percent('crit_chance', 8), percent('haste', 8)],
  },
  {
    id: 'dwarf',
    name: 'Dwarf',
    description: 'Built like the mountain: heavy armour and deep endurance.',
    bonuses: [flat('armor', 12), percent('max_health', 10)],
  },
  {
    id: 'lichborn',
    name: 'Lichborn',
    description: 'Risen with a hunger that drains the living.',
    bonuses: [percent('dot_potency', 10), percent('cooldown_reduction', 8)],
  },
  {
    id: 'golemkin',
    name: 'Golemkin',
    description: 'Living stone that simply shrugs off the hits.',
    bonuses: [flat('armor', 16), percent('damage_reduction', 6)],
  },
  {
    id: 'starforged',
    name: 'Starforged',
    description: 'Forged in starlight: precise, and faster than the eye.',
    bonuses: [percent('crit_chance', 6), percent('cooldown_reduction', 8)],
  },
];

/** One readable line for a single bonus, e.g. "Crit Damage +20 %". */
export function statBonusLabel(bonus: RaceBonus): string {
  const suffix = bonus.unit === 'percent' ? ' %' : '';
  return `${STAT_LABELS[bonus.stat]} +${bonus.amount}${suffix}`;
}

/** All bonuses of a race, e.g. "Max Health +12 %, Crit Damage +20 %". */
export function raceBonusLabel(race: RaceDefinition): string {
  return race.bonuses.map(statBonusLabel).join(', ');
}

/* -------------------------------- talents -------------------------------- */

export type TalentRank = 5 | 3 | 2 | 1;

export interface Talent {
  readonly id: string;
  readonly name: string;
  /** What the talent does, as written on the design sheet. */
  readonly effect: string;
  readonly rank: TalentRank;
}

export interface TalentGroup {
  readonly rank: 5 | 3 | 2;
  readonly talents: readonly Talent[];
}

export interface TalentTree {
  readonly id: string;
  readonly name: string;
  /** The theme line under the tree name. */
  readonly theme: string;
  readonly groups: readonly TalentGroup[];
  /** The Rank 1 ultimate of the tree. */
  readonly ultimate: Talent;
}

export interface ClassDefinition {
  readonly id: ClassId;
  readonly name: string;
  readonly role: string;
  readonly description: string;
  readonly trees: readonly [TalentTree, TalentTree, TalentTree];
}

/** Heading the creation screen prints above a rank block. */
export function rankLabel(rank: TalentRank): string {
  return rank === 1 ? 'Rank 1 (Ultimate)' : `Rank ${rank}`;
}

/** Every talent of a tree, from Rank 5 down to the ultimate. */
export function treeTalents(tree: TalentTree): readonly Talent[] {
  return [...tree.groups.flatMap((group) => group.talents), tree.ultimate];
}

type TalentSeed = readonly [name: string, effect: string];

interface TreeSeed {
  readonly slug: string;
  readonly name: string;
  readonly theme: string;
  readonly rank5: readonly TalentSeed[];
  readonly rank3: readonly TalentSeed[];
  readonly rank2: readonly TalentSeed[];
  readonly ultimate: TalentSeed;
}

interface ClassSeed {
  readonly id: ClassId;
  readonly name: string;
  readonly role: string;
  readonly description: string;
  readonly trees: readonly [TreeSeed, TreeSeed, TreeSeed];
}

function makeGroup(rank: 5 | 3 | 2, treeId: string, seeds: readonly TalentSeed[]): TalentGroup {
  return {
    rank,
    talents: seeds.map((seed, index) => ({
      id: `${treeId}-r${rank}-${index + 1}`,
      name: seed[0],
      effect: seed[1],
      rank,
    })),
  };
}

function makeTree(classId: ClassId, seed: TreeSeed): TalentTree {
  const id = `${classId}-${seed.slug}`;
  return {
    id,
    name: seed.name,
    theme: seed.theme,
    groups: [
      makeGroup(5, id, seed.rank5),
      makeGroup(3, id, seed.rank3),
      makeGroup(2, id, seed.rank2),
    ],
    ultimate: {
      id: `${id}-r1-1`,
      name: seed.ultimate[0],
      effect: seed.ultimate[1],
      rank: 1,
    },
  };
}

function makeClass(seed: ClassSeed): ClassDefinition {
  return {
    id: seed.id,
    name: seed.name,
    role: seed.role,
    description: seed.description,
    trees: [
      makeTree(seed.id, seed.trees[0]),
      makeTree(seed.id, seed.trees[1]),
      makeTree(seed.id, seed.trees[2]),
    ],
  };
}

const CLASS_SEEDS: readonly ClassSeed[] = [
  {
    id: 'wayfarer',
    name: 'Wayfarer',
    role: 'Ranged Attack',
    description: 'Hunts from a distance with bow, trap and quick feet.',
    trees: [
      {
        slug: 'marksman',
        name: 'Marksman',
        theme: 'Ranged Precision',
        rank5: [
          ['Keen Eye', '+Crit Chance'],
          ['Deadly Aim', '+Crit Damage'],
          ['Steady Draw', '+Attack Speed / Haste'],
          ['Piercing Shot', '+Ranged Damage'],
          ['Hawk Focus', '+Hit / Precision Rating'],
        ],
        rank3: [
          ['Longshot', '+Damage at range'],
          ['Swift Reload', '-Cooldown on ranged skills'],
          ['Vitality Surge', '+Max Health'],
          ['Barbed Tips', '+Bleed / DoT damage'],
          ['Nimble Footwork', '+Armor / Evasion'],
        ],
        rank2: [
          ['Double Tap', 'Chance for bonus hit on crit'],
          ['Headhunter', 'Extra crit vs. low-HP targets'],
          ['Quick Quiver', 'Crit restores minor resource / CDR'],
        ],
        ultimate: ['Starfall Volley', 'Rains high-damage arrows in an area'],
      },
      {
        slug: 'trapper',
        name: 'Trapper',
        theme: 'Wilds & Snares',
        rank5: [
          ['Tough Hide', '+Max Health'],
          ['Briar Armor', '+Armor'],
          ['Wild Instinct', '+Haste'],
          ['Venomous Edge', '+Trap / DoT power'],
          ['Sharp Reflexes', '+Crit Chance'],
        ],
        rank3: [
          ['Deep Snares', 'Stronger slow/root on traps'],
          ['Quick Arming', '-Cooldown on traps'],
          ['Thorn Volley', '+Crit Damage'],
          ["Hunter's Ward", '+Damage reduction while stationary'],
          ['Pack Endurance', '+Health & minor regen'],
        ],
        rank2: [
          ['Chain Snare', 'Roots spread to nearby foes'],
          ['Explosive Payload', 'Triggered traps deal AoE burst'],
          ['Evasive Roll', 'Trap trigger grants short CDR'],
        ],
        ultimate: ['Apex Stampede', 'Unleashes wild beasts & traps across a zone'],
      },
      {
        slug: 'skirmisher',
        name: 'Skirmisher',
        theme: 'Mobility & Tempo',
        rank5: [
          ['Fleet Footed', '+Haste'],
          ['Razor Edge', '+Crit Damage'],
          ['Quickstrike', '+Crit Chance'],
          ['Light Leather', '+Armor'],
          ['Windrunner', '+Movement & Attack Tempo'],
        ],
        rank3: [
          ['Slippery Step', '-Cooldown on mobility/evade'],
          ['Rending Strikes', '+Damage on rapid hits'],
          ['Hardy Runner', '+Max Health'],
          ['Momentum', '+CDR after moving/dashing'],
          ['Gale Guard', '+Evasion / Armor on hit'],
        ],
        rank2: [
          ['Hit and Run', 'Moving boosts next attack damage'],
          ['Flurry Combo', 'Consecutive hits boost Crit Chance'],
          ['Second Wind', 'Dash grants brief damage reduction'],
        ],
        ultimate: ['Tempest Blitz', 'Rapidly dashes and strikes multiple targets'],
      },
    ],
  },
  {
    id: 'spellsword',
    name: 'Spellsword',
    role: 'Melee Attack',
    description: 'Blade in one hand, spell in the other - fast, sharp and loud.',
    trees: [
      {
        slug: 'bladeweaver',
        name: 'Bladeweaver',
        theme: 'Swordsmanship & Combos',
        rank5: [
          ['Sharp Edge', '+Melee Damage'],
          ['Precision Strike', '+Crit Chance'],
          ['Lethal Cut', '+Crit Damage'],
          ['Swift Blade', '+Haste'],
          ['Iron Stance', '+Armor'],
        ],
        rank3: [
          ['Blade Flurry', '+Damage on combo hits'],
          ['Quick Riposte', '-Cooldown on sword skills'],
          ['Battle Vitality', '+Max Health'],
          ['Deep Gash', '+Bleed / DoT damage'],
          ['Parry Guard', '+Armor & minor damage reduction'],
        ],
        rank2: [
          ['Twin Slash', 'Chance for bonus hit on melee crit'],
          ['Executioner', 'Extra crit vs. low-HP targets'],
          ['Flowing Tempo', 'Crit grants short CDR'],
        ],
        ultimate: ['Severing Tempest', 'Unleashes a sweeping blade storm in front'],
      },
      {
        slug: 'spellblade',
        name: 'Spellblade',
        theme: 'Enchanted Weaponry',
        rank5: [
          ['Runed Edge', '+Spell/Elemental melee power'],
          ['Arcane Tempo', '+Haste'],
          ['Charged Strike', '+Crit Chance'],
          ['Volatile Surge', '+Crit Damage'],
          ['Warded Plate', '+Armor'],
        ],
        rank3: [
          ['Elemental Infusion', '+Bonus damage on enchanted hits'],
          ['Channeling Flow', '-Cooldown on spellblade skills'],
          ['Aegis Vitality', '+Max Health'],
          ['Arcane Burn', '+DoT / burst damage on strike'],
          ['Spell Ward', '+Damage reduction while casting/striking'],
        ],
        rank2: [
          ['Arcane Echo', 'Strikes trigger a secondary magic pulse'],
          ['Overcharge', 'Extra crit damage after skill use'],
          ['Mana Conduit', 'Crit restores minor resource / CDR'],
        ],
        ultimate: ['Astral Cataclysm', 'Detonates a heavy arcane slash across foes'],
      },
      {
        slug: 'battledancer',
        name: 'Battledancer',
        theme: 'Agile Dual/Swift Strikes',
        rank5: [
          ['Whirling Haste', '+Haste'],
          ['Nimble Crit', '+Crit Chance'],
          ['Razor Dance', '+Crit Damage'],
          ['Agile Strikes', '+Melee Power'],
          ['Light Mail', '+Armor'],
        ],
        rank3: [
          ['Footwork Rhythm', '+Damage after movement'],
          ['Quickstep', '-Cooldown on mobility & strike skills'],
          ['Endurance Step', '+Max Health'],
          ['Whirlwind Edge', '+AoE / cleave damage'],
          ['Evasive Poise', '+Armor & evasion on dodge'],
        ],
        rank2: [
          ['Dance of Blades', 'Rapid hits boost Crit Chance'],
          ['Counter-Tempo', "Evade boosts next strike's damage"],
          ['Swift Recovery', 'Crit grants short CDR'],
        ],
        ultimate: ['Phantom Blade Waltz', 'Blinks rapidly between foes with heavy slashes'],
      },
    ],
  },
  {
    id: 'ironclad',
    name: 'Ironclad',
    role: 'Tank',
    description: 'Holds the line in heavy armour and turns every hit into a lesson.',
    trees: [
      {
        slug: 'bulwark',
        name: 'Bulwark',
        theme: 'Shield & Damage Mitigation',
        rank5: [
          ['Bastion Plate', '+Armor'],
          ['Ironclad Vitality', '+Max Health'],
          ['Steady Guard', '+Damage reduction'],
          ['Shield Tempo', '+Haste'],
          ['Aegis Focus', '+Crit Chance'],
        ],
        rank3: [
          ['Fortified Stance', '+Armor when taking hits'],
          ['Swift Bulwark', '-Cooldown on defensive skills'],
          ['Enduring Heart', '+Health & minor health regen'],
          ['Heavy Bash', '+Crit Damage'],
          ['Phalanx Wall', '+Group / personal damage reduction'],
        ],
        rank2: [
          ['Rebounding Shield', 'Taking hits grants short CDR'],
          ['Unbreakable', 'Extra damage reduction at low HP'],
          ['Stonewall', 'Guard skills grant brief bonus armor'],
        ],
        ultimate: ['Citadel Aegis', 'Raises an impenetrable ward & slams nearby foes'],
      },
      {
        slug: 'juggernaut',
        name: 'Juggernaut',
        theme: 'Endurance & Retaliation',
        rank5: [
          ['Colossus Health', '+Max Health'],
          ['Thorn Plate', '+Armor'],
          ['Relentless Pace', '+Haste'],
          ['Crushing Might', '+Crit Damage'],
          ['Brutal Edge', '+Crit Chance'],
        ],
        rank3: [
          ['Spiked Retaliation', 'Reflects damage when struck'],
          ['Tireless Drive', '-Cooldown on heavy/taunt skills'],
          ['Titan Stamina', '+Max Health & healing received'],
          ['Seismic Slam', '+AoE / cleave threat power'],
          ['Grim Resolve', '+Damage reduction while engaged'],
        ],
        rank2: [
          ['Payback', 'Retaliation hits can trigger minor CDR'],
          ['Raging Vanguard', 'Taking heavy hits boosts crit chance'],
          ['Second Breath', 'Low HP triggers brief damage reduction'],
        ],
        ultimate: ['Earthshatter Colossus', 'Unleashes a massive shockwave & fortifies armor'],
      },
      {
        slug: 'runeguard',
        name: 'Runeguard',
        theme: 'Wards & Anti-Hazard Defense',
        rank5: [
          ['Rune-Carved Armor', '+Armor'],
          ['Warded Vitality', '+Max Health'],
          ['Runic Cadence', '+Haste'],
          ['Ward Precision', '+Crit Chance'],
          ['Runic Force', '+Crit Damage'],
        ],
        rank3: [
          ['Spell-Woven Plate', '+Resistance / damage reduction vs. magic & hazards'],
          ['Glyph Cooldown', '-Cooldown on ward/utility skills'],
          ['Lifebind Rune', '+Max Health & minor regen'],
          ['Arcane Counter', '+Retaliation / ward burst'],
          ['Sanctified Guard', '+Damage reduction while shielded'],
        ],
        rank2: [
          ['Mana-Siphon Ward', 'Absorbing hits grants brief CDR'],
          ['Sigil Resonance', 'Wards boost crit damage on next strike'],
          ['Iron Sanctuary', 'Brief damage reduction when a ward breaks'],
        ],
        ultimate: ['Aegis of the Ancients', 'Projects a protective runic dome & cleanses/mitigates heavy damage'],
      },
    ],
  },
  {
    id: 'dawnpriest',
    name: 'Dawnpriest',
    role: 'Healer',
    description: 'Keeps the group standing with first light, wards and warm prayers.',
    trees: [
      {
        slug: 'dawnlight',
        name: 'Dawnlight',
        theme: 'Direct & Group Healing',
        rank5: [
          ['Radiant Touch', '+Healing power'],
          ['Swift Chant', '+Haste'],
          ['Blessed Crit', '+Heal crit chance'],
          ['Graceful Surge', '+Heal crit power'],
          ['Morning Vitality', '+Max Health'],
        ],
        rank3: [
          ['Circle of Dawn', '+Group / AoE healing'],
          ['Quick Benediction', '-Cooldown on healing skills'],
          ['Steady Faith', '+Armor & self-survival'],
          ['Renewing Prayer', '+Heal over time effect'],
          ['Beacon of Hope', '+Healing received on low-HP allies'],
        ],
        rank2: [
          ['Chain Blessing', 'Direct heal jumps a minor heal to a nearby ally'],
          ['Critical Grace', 'Heal crits grant short CDR'],
          ['Emergency Mercy', 'Extra heal crit chance on low-HP targets'],
        ],
        ultimate: ['Hymn of First Light', 'Unleashes a large group heal & cleanses negative effects'],
      },
      {
        slug: 'graceward',
        name: 'Graceward',
        theme: 'Shields & Damage Mitigation',
        rank5: [
          ['Aegis of Dawn', '+Shield / absorption strength'],
          ['Warded Vitality', '+Max Health'],
          ['Vesper Plate', '+Armor'],
          ['Calm Cadence', '+Haste'],
          ['Ward Focus', '+Crit chance on wards/heals'],
        ],
        rank3: [
          ['Fortified Barrier', '+Damage reduction on shielded allies'],
          ['Swift Ward', '-Cooldown on shield/guard skills'],
          ['Sanctuary Heart', '+Health & minor regen'],
          ['Protective Bloom', '+Heal/shield efficiency'],
          ['Steadfast Cover', '+Armor while channeling or guarding'],
        ],
        rank2: [
          ['Shatter Ward', 'Expiring/breaking shields release a small heal pulse'],
          ['Aegis Tempo', 'Applying shields grants brief CDR'],
          ['Last Bastion', 'Shielding low-HP allies boosts mitigation'],
        ],
        ultimate: ['Sanctum of Dawn', 'Creates a protective barrier zone & shields the party'],
      },
      {
        slug: 'daybreak',
        name: 'Daybreak',
        theme: 'HoTs, Tempo & Blessings',
        rank5: [
          ['Sunlit Haste', '+Haste'],
          ['Luminous Blessing', '+Healing & buff power'],
          ['Dawn Crit', '+Crit chance'],
          ['Radiant Amp', '+Crit damage / heal crits'],
          ['Hardy Spirit', '+Max Health'],
        ],
        rank3: [
          ['Lingering Light', '+Duration & tick power of HoTs/buffs'],
          ['Quick Invocation', '-Cooldown on blessings & utilities'],
          ['Dawn Guard', '+Armor & personal resilience'],
          ['Inspired Flow', '+CDR on utility/support skills'],
          ['Shared Warmth', '+Healing / buff reach for group members'],
        ],
        rank2: [
          ['Tide of Grace', 'HoT ticks can grant minor CDR'],
          ['Fervor Blessing', 'Buffed allies gain bonus haste/crit'],
          ['Serene Renewal', 'Refreshing an active HoT grants a burst heal'],
        ],
        ultimate: ['Solar Ascension', 'Empowers party heals, haste, and blessings for a short duration'],
      },
    ],
  },
  {
    id: 'beastcaller',
    name: 'Beastcaller',
    role: 'Summoner',
    description: 'Fights beside a pack of spirit beasts that bite what he points at.',
    trees: [
      {
        slug: 'wild-pack',
        name: 'Wild Pack',
        theme: 'Pack Damage & Frenzied Beasts',
        rank5: [
          ['Feral Claws', '+Summon attack power'],
          ['Pack Frenzy', '+Summon attack speed / haste'],
          ['Savage Bite', '+Summon crit chance'],
          ['Alpha Strike', '+Summon crit damage'],
          ["Hunter's Bond", '+Player & summon damage'],
        ],
        rank3: [
          ['Rending Pack', '+Bleed / DoT damage from summons'],
          ['Swift Call', '-Cooldown on summon skills'],
          ['Pack Vitality', '+Max health for summons & player'],
          ['Coordinated Hunt', '+Damage when attacking the same target'],
          ['Wild Armor', '+Armor for summons'],
        ],
        rank2: [
          ['Bloodlust Howl', 'Summon crits grant brief attack speed'],
          ['Alpha Roar', 'Extra crit chance vs. low-HP targets'],
          ['Pack Momentum', 'Summon attacks grant minor CDR'],
        ],
        ultimate: ['Stampede of the Wilds', 'Calls a pack of beasts to charge and maul foes'],
      },
      {
        slug: 'spiritbond',
        name: 'Spiritbond',
        theme: 'Companion Synergies & Spirit Flow',
        rank5: [
          ['Spirit Tempo', '+Haste for summons & caster'],
          ['Soul Link', '+Shared power / healing efficiency'],
          ['Astral Fang', '+Crit chance on spirit/summon hits'],
          ['Spirit Surge', '+Crit damage on spirit/summon hits'],
          ['Verdant Hide', '+Max health & armor'],
        ],
        rank3: [
          ['Mending Bond', '+Health / healing received by summons & caster'],
          ['Quick Channel', '-Cooldown on bond & command skills'],
          ['Spirit Ward', '+Damage reduction while summons are active'],
          ['Echoing Call', '+Duration / uptime of active summons'],
          ['Shared Focus', '+Accuracy / hit rating for summons'],
        ],
        rank2: [
          ['Symbiosis', 'Summon hits restore minor resource / CDR'],
          ['Guardian Link', 'Summons absorb part of incoming damage'],
          ['Spirit Surge', 'Command skills boost crit on next strike'],
        ],
        ultimate: ['Avatar of the Wild', 'Merges or empowers a prime spirit beast with massive aura buffs'],
      },
      {
        slug: 'primal-warden',
        name: 'Primal Warden',
        theme: 'Sturdy Guardians & Zone Control',
        rank5: [
          ['Stonehide Beasts', '+Max health for summons'],
          ['Carapace Plate', '+Armor for summons & player'],
          ['Primal Pace', '+Haste'],
          ['Crushing Maw', '+Crit damage'],
          ['Earthen Grip', '+Crit chance'],
        ],
        rank3: [
          ['Territorial Guard', '+Damage reduction near summoned guardians'],
          ['Swift Ward', '-Cooldown on guardian & control skills'],
          ['Hearty Roost', '+Max health & regen'],
          ['Thorny Hide', '+Retaliation / aura damage on guardians'],
          ['Steady Line', '+Crowd control / slow power on beasts'],
        ],
        rank2: [
          ['Iron Pack', 'Guardian hits reduce nearby enemy damage'],
          ['Resilient Call', 'Summon death or re-summon grants brief CDR'],
          ['Ancient Bulwark', 'Brief damage reduction when a guardian takes heavy hits'],
        ],
        ultimate: ['Colossal Ancient', 'Summons an ancient guardian that slams foes and shields allies'],
      },
    ],
  },
  {
    id: 'spellbinder',
    name: 'Spellbinder',
    role: 'Crowd Control, Buffs & Debuffs',
    description: 'Binds the enemy, weakens its strikes and feeds the group with runes.',
    trees: [
      {
        slug: 'hexcraft',
        name: 'Hexcraft',
        theme: 'Debuffs & Weakening Seals',
        rank5: [
          ['Crippling Sigil', '+Debuff potency / enemy vulnerability'],
          ['Arcane Tempo', '+Haste'],
          ['Focused Hex', '+Crit chance'],
          ['Ruinous Seal', '+Crit damage'],
          ['Runed Vitality', '+Max Health'],
        ],
        rank3: [
          ['Lingering Curse', '+Duration on debuffs & slows'],
          ['Swift Binding', '-Cooldown on hex & debuff skills'],
          ['Warded Robes', '+Armor & resistance'],
          ['Frail Armor', 'Debuffs reduce enemy defense/armor further'],
          ['Siphoned Resolve', 'Debuffed foes deal slightly less damage'],
        ],
        rank2: [
          ['Contagion Seal', 'Debuffs spread to a nearby foe on expire'],
          ['Hex Resonance', 'Applying debuffs grants short CDR'],
          ['Enfeebled Strike', 'Extra crit chance vs. debuffed targets'],
        ],
        ultimate: ['Grand Annulment', 'Applies heavy weakening seals & slows across all nearby foes'],
      },
      {
        slug: 'wardbind',
        name: 'Wardbind',
        theme: 'Crowd Control & Lockdown',
        rank5: [
          ['Binding Chains', '+CC duration: slow, root, stun'],
          ['Quickcast Ward', '+Haste'],
          ['Pinpoint Glyph', '+Crit chance'],
          ['Shattering Bind', '+Crit damage'],
          ['Aegis Health', '+Max Health'],
        ],
        rank3: [
          ['Deep Snare', '+Slow / root effectiveness'],
          ['Rapid Shackles', '-Cooldown on CC & control skills'],
          ['Arcane Guard', '+Armor & damage reduction while channeling'],
          ['Interrupting Sigil', '+Interrupt / control reliability'],
          ['Sturdy Focus', '+Max health & minor regen'],
        ],
        rank2: [
          ['Chain Lockdown', 'CC effects can bounce to one extra target'],
          ['Glyph Surge', 'Landing CC grants brief CDR'],
          ['Brittle Control', "CC'd targets take extra crit damage"],
        ],
        ultimate: ['Sanctum of Stasis', 'Locks a zone in stasis, rooting and slowing enemies inside'],
      },
      {
        slug: 'arcane-boon',
        name: 'Arcane Boon',
        theme: 'Party Buffs & Control Flow',
        rank5: [
          ['Empowering Sigil', '+Buff potency on allies'],
          ['Chrono Flow', '+Haste'],
          ['Inspired Ward', '+Crit chance'],
          ['Amplified Boon', '+Crit damage'],
          ['Wardbound Vitality', '+Max Health'],
        ],
        rank3: [
          ['Sustained Blessing', '+Buff duration on party members'],
          ['Swift Conduit', '-Cooldown on buff & utility skills'],
          ['Protective Mantle', '+Armor & minor damage reduction'],
          ['Shared Cadence', '+Haste / tempo bonus from buffs'],
          ['Steady Ward', '+Max health & defensive poise'],
        ],
        rank2: [
          ['Echoing Boon', 'Buffs grant minor CDR on application'],
          ['Synergic Ward', 'Buffed allies boost your crit chance'],
          ['Renewing Sigil', 'Refreshing an active buff grants a minor shield'],
        ],
        ultimate: ['Arcane Convergence', 'Empowers the party with haste/buffs while slowing nearby foes'],
      },
    ],
  },
  {
    id: 'sunweaver',
    name: 'Sunweaver',
    role: 'White Magic',
    description: 'Healing light, shining barriers and blessings that never fade.',
    trees: [
      {
        slug: 'radiance',
        name: 'Radiance',
        theme: 'White Magic & Healing Light',
        rank5: [
          ['Solar Light', '+White magic & healing potency'],
          ['Swift Beams', '+Haste'],
          ['Luminous Crit', '+Heal / light crit chance'],
          ['Radiant Surge', '+Heal / light crit power'],
          ['Sunlit Vitality', '+Max Health'],
        ],
        rank3: [
          ['Guiding Ray', '+AoE / multi-target light healing'],
          ['Quick Chant', '-Cooldown on light & heal skills'],
          ['Golden Ward', '+Armor & self-protection'],
          ['Warmth Over Time', '+Heal over time effect'],
          ['Beacon of Sol', '+Healing received on injured allies'],
        ],
        rank2: [
          ['Refracted Light', 'Direct heals bounce a minor heal to a nearby ally'],
          ['Solar Cadence', 'Light crits grant short CDR'],
          ['Merciful Glow', 'Extra crit chance on low-HP allies'],
        ],
        ultimate: ['Corona of Dawn', 'Calls down a wide beam of white light that heals allies and purges harmful effects'],
      },
      {
        slug: 'prismward',
        name: 'Prismward',
        theme: 'Light Barriers & Cleansing',
        rank5: [
          ['Prismatic Aegis', '+Barrier / shield strength'],
          ['Warded Spirit', '+Max Health'],
          ['Crystal Mail', '+Armor'],
          ['Steady Pulse', '+Haste'],
          ['Prism Focus', '+Crit chance on wards & heals'],
        ],
        rank3: [
          ['Refractive Guard', '+Damage reduction on shielded allies'],
          ['Swift Barrier', '-Cooldown on shield & ward skills'],
          ['Sanctuary Health', '+Health & minor regen'],
          ['Pure Cleansing', '+Cleansing / protection against curses & hazards'],
          ['Sturdy Halo', '+Armor while channeling or shielding'],
        ],
        rank2: [
          ['Prism Burst', 'Shield expiration triggers a small heal pulse'],
          ['Aegis Flow', 'Applying barriers grants brief CDR'],
          ['Last Bastion', 'Shielding low-HP allies boosts mitigation'],
        ],
        ultimate: ['Prismatic Sanctuary', 'Forms a protective light dome that shields and cleanses allies inside'],
      },
      {
        slug: 'solstice',
        name: 'Solstice',
        theme: 'Solar Tempo & Blessings',
        rank5: [
          ['Solstice Haste', '+Haste'],
          ['Blessed Grace', '+Blessing & healing power'],
          ['Solar Crit', '+Crit chance'],
          ['Radiant Amp', '+Crit damage / heal crits'],
          ['Enduring Light', '+Max Health'],
        ],
        rank3: [
          ['Lingering Blessing', '+Duration on buffs & light effects'],
          ['Quick Invocation', '-Cooldown on blessing & utility skills'],
          ['Dawn Mantle', '+Armor & personal resilience'],
          ['Shared Radiance', '+CDR on support/utility skills'],
          ['Sun-Kissed Reach', '+Range / radius of blessings & heals'],
        ],
        rank2: [
          ['Tide of Sol', 'Buff/HoT ticks can grant minor CDR'],
          ['Fervor of Light', 'Blessed allies gain bonus haste/crit'],
          ['Renewing Gleam', 'Refreshing a blessing grants a minor heal'],
        ],
        ultimate: ['High Solstice', 'Maximizes group blessing potency and haste for a short burst'],
      },
    ],
  },
  {
    id: 'hexweaver',
    name: 'Hexweaver',
    role: 'Black Magic',
    description: 'Curses, decay and soul magic - the enemy dies slowly and loudly.',
    trees: [
      {
        slug: 'affliction',
        name: 'Affliction',
        theme: 'Curses & Decay DoTs',
        rank5: [
          ['Withered Touch', '+Shadow / DoT potency'],
          ['Dark Cadence', '+Haste'],
          ['Malicious Crit', '+Spell / DoT crit chance'],
          ['Blighted Surge', '+Crit damage'],
          ['Hexbound Vitality', '+Max Health'],
        ],
        rank3: [
          ['Lingering Blight', '+Duration & tick power on curses/DoTs'],
          ['Quick Hex', '-Cooldown on affliction & curse skills'],
          ['Shadow Shroud', '+Armor & resistance'],
          ['Festering Wounds', '+Burst damage when DoTs tick or expire'],
          ['Weakening Curse', 'Cursed targets deal slightly less damage'],
        ],
        rank2: [
          ['Plague Spread', 'DoTs jump to a nearby enemy when a target dies or expires'],
          ['Dark Momentum', 'DoT crits grant short CDR'],
          ['Enfeebled Prey', 'Extra crit chance vs. afflicted foes'],
        ],
        ultimate: ['Abyssal Pandemic', 'Inflicts heavy decay curses across all nearby enemies'],
      },
      {
        slug: 'soulrend',
        name: 'Soulrend',
        theme: 'Life Siphon & Dark Bolts',
        rank5: [
          ['Soul Siphon', '+Dark spell potency & life drain'],
          ['Void Haste', '+Haste'],
          ['Dread Aim', '+Crit chance'],
          ['Rending Soul', '+Crit damage'],
          ['Crimson Vitality', '+Max Health'],
        ],
        rank3: [
          ['Blood Feast', '+Healing / sustain from life drain effects'],
          ['Swift Drain', '-Cooldown on soul & siphon skills'],
          ['Bone Ward', '+Armor & self-survival'],
          ['Hollow Strike', '+Damage against targets with active curses'],
          ['Soul Anchor', '+Max health & minor sustain'],
        ],
        rank2: [
          ['Soul Echo', 'Siphon hits trigger a minor dark pulse'],
          ['Dark Harvest', 'Life drain crits grant brief CDR'],
          ['Grim Hunger', 'Extra crit damage vs. low-HP targets'],
        ],
        ultimate: ['Rift of Souls', 'Tears open a dark rift that drains nearby foes and heals the caster'],
      },
      {
        slug: 'dreadhex',
        name: 'Dreadhex',
        theme: 'Weakening & Shadow Control',
        rank5: [
          ['Dread Sigil', '+Debuff potency & enemy vulnerability'],
          ['Umbral Tempo', '+Haste'],
          ['Hexed Precision', '+Crit chance'],
          ['Doom Surge', '+Crit damage'],
          ['Obsidian Vitality', '+Max Health'],
        ],
        rank3: [
          ['Extended Doom', '+Duration on hexes & fears/slows'],
          ['Swift Pact', '-Cooldown on hex & control skills'],
          ['Gloom Armor', '+Armor & damage reduction'],
          ['Shattered Defenses', 'Hexed foes lose extra armor/resistance'],
          ['Cowering Foes', 'Hexed enemies suffer reduced attack speed/power'],
        ],
        rank2: [
          ['Chain Hex', 'Hexes can spread to one nearby foe'],
          ['Dread Flow', 'Applying hexes grants minor CDR'],
          ['Vile Vulnerability', 'Hexed targets take extra crit damage'],
        ],
        ultimate: ['Hex of Ruin', 'Weakens, slows, and curses nearby enemies with heavy shadow decay'],
      },
    ],
  },
];

export const CLASSES: readonly ClassDefinition[] = CLASS_SEEDS.map(makeClass);

/* -------------------------------- lookups -------------------------------- */

/** The race with this id, or null when the id is unknown. */
export function findRace(id: RaceId | string): RaceDefinition | null {
  return RACES.find((entry) => entry.id === id) ?? null;
}

/** The class with this id, or null when the id is unknown. */
export function findClass(id: ClassId | string): ClassDefinition | null {
  return CLASSES.find((entry) => entry.id === id) ?? null;
}

/** The talent tree of a class, or null when the ids do not match. */
export function findTree(classId: ClassId | string, treeId: string): TalentTree | null {
  const entry = findClass(classId);
  if (!entry) {
    return null;
  }
  return entry.trees.find((tree) => tree.id === treeId) ?? null;
}

/** First talent tree of a class (fallback when a save has no valid tree). */
export function defaultTreeId(classId: ClassId | string): string {
  return findClass(classId)?.trees[0]?.id ?? '';
}

/** What the player has picked in the creation screen. */
export interface CharacterIdentity {
  readonly name: string;
  readonly gender: Gender;
  readonly raceId: RaceId;
  readonly classId: ClassId;
  /** The specialization: one of the three trees of the class. */
  readonly treeId: string;
}

/** "Thorn - Dwarf Ironclad" (used in the character list and in the HUD). */
export function identityLabel(identity: CharacterIdentity): string {
  const race = findRace(identity.raceId)?.name ?? identity.raceId;
  const entry = findClass(identity.classId)?.name ?? identity.classId;
  return `${identity.name} - ${race} ${entry}`;
}

/** Name of the chosen specialization, e.g. "Affliction". */
export function specializationLabel(identity: CharacterIdentity): string {
  return findTree(identity.classId, identity.treeId)?.name ?? identity.treeId;
}

/** Gender as a readable word. */
export function genderLabel(gender: Gender): string {
  return GENDERS.find((entry) => entry.id === gender)?.name ?? gender;
}
