/**
 * Headless check of the floor generator and the combat rules.
 *
 * `npm run check` bundles src/core/dungeon.ts and src/core/combat.ts into
 * tmp/dungeon.mjs and tmp/combat.mjs, so this file proves the real code:
 * room chain, warden counts, floor wrapping and target selection.
 */
import {
  BIOMES_TOTAL,
  FLOORS_PER_BIOME,
  MAX_BUFFER_ROOMS,
  MIN_BUFFER_ROOMS,
  bufferRoomCount,
  createFloorPlan,
  createRng,
  nextFloor,
  previousFloor,
  wardenCountFor,
} from '../tmp/dungeon.mjs';
import {
  PLAYER_MAX_HEALTH,
  WARDEN_MAX_HEALTH,
  clampHealth,
  distanceBetween,
  selectTargets,
  wardenHealth,
} from '../tmp/combat.mjs';
import {
  insideDoorZone,
  northDoorZone,
  southDoorZone,
  spawnInsideAnyDoorZone,
} from '../tmp/trigger.mjs';
import { collides, createGrid, setTile, TILE_FLOOR, TILE_PROP, TILE_WALL } from '../tmp/grid.mjs';
import {
  advancePath,
  createPathTracker,
  findPath,
  needsRepath,
  repath,
  stepPath,
} from '../tmp/pathfinding.mjs';
import {
  DOOR_WIDTH,
  MAX_ROOM_COLS,
  MAX_ROOM_ROWS,
  createFloorLayout,
  createRoomBlueprint,
  isFloorCell,
} from '../tmp/roomLayout.mjs';
import {
  AUTO_FIGHT_DAMAGE_FACTOR,
  AUTO_FIGHT_INCOMING_FACTOR,
  autoFightDamage,
  autoFightIncoming,
  pickAutoFightSkill,
  rankAutoFightSkills,
} from '../tmp/autoFight.mjs';
import {
  CLASSES,
  RACES,
  findClass,
  findRace,
  findTree,
  genderLabel,
  identityLabel,
  raceBonusLabel,
  rankLabel,
  statBonusLabel,
  treeTalents,
} from '../tmp/character.mjs';
import {
  CLASS_WEAPONS,
  MONSTER_KINDS,
  MONSTER_ROOM_KINDS,
  WEAPON_IDS,
  attackStyleFor,
  classWeapons,
  monsterWeapons,
} from '../tmp/gear.mjs';
import {
  BASE_STATS,
  effectiveCooldown,
  healAmount,
  mitigate,
  rollDamage,
  statsForRace,
  statsSummary,
  statsWithBonuses,
} from '../tmp/stats.mjs';
import {
  TALENT_POINTS_PER_BOSS,
  TALENT_POINTS_PER_GATE,
  allocationBonuses,
  sanitizeAllocation,
  spendTalentPoint,
  talentBonusLabel,
  talentBonuses,
  talentMaxPoints,
  talentPointsForClear,
  talentTreePoints,
} from '../tmp/talents.mjs';
import {
  MAX_NAME_LENGTH,
  MAX_SLOTS,
  awardTalentPoints,
  createCharacterSave,
  isNameValid,
  nextFreeSlot,
  normalizeName,
  parseSaves,
  replaceSave,
  serializeSaves,
  sortSaves,
  validateSave,
  withTalents,
} from '../tmp/saves.mjs';
import { TREE_KITS, allKitSkills, loadoutFor } from '../tmp/kits.mjs';
import { SKILL_FX, STARTER_SKILLS, CAST_EXTRAS } from '../tmp/skills.mjs';

const results = [];
const check = (name, passed, info) => results.push({ name, passed, info });

/* ------------------------------ floor plan ------------------------------- */

const plan = createFloorPlan(1, 1);
check(
  'buffer room count sits between 10 and 25',
  plan.bufferCount >= MIN_BUFFER_ROOMS && plan.bufferCount <= MAX_BUFFER_ROOMS,
  `count=${plan.bufferCount}`,
);
check(
  'room chain is start + buffers + end',
  plan.rooms.length === plan.bufferCount + 2 &&
    plan.rooms[0].kind === 'start' &&
    plan.rooms[plan.rooms.length - 1].kind === 'end',
  `rooms=${plan.rooms.length}`,
);
check(
  'every buffer room between start and end',
  plan.rooms.slice(1, -1).every((room) => room.kind === 'buffer'),
  `${plan.bufferCount} buffer rooms`,
);
check(
  'start room has no wardens, end room holds the boss',
  plan.rooms[0].wardenCount === 0 && plan.rooms[plan.rooms.length - 1].boss === true,
  `boss=${plan.rooms[plan.rooms.length - 1].boss}`,
);
check(
  'warden counts of buffer rooms stay in 3 .. 8',
  plan.rooms
    .filter((room) => room.kind === 'buffer')
    .every((room) => room.wardenCount >= 3 && room.wardenCount <= 8),
  plan.rooms
    .filter((room) => room.kind === 'buffer')
    .map((room) => room.wardenCount)
    .join(','),
);
check(
  'total wardens adds up to the room counts',
  plan.totalWardens === plan.rooms.reduce((sum, room) => sum + room.wardenCount, 0),
  `total=${plan.totalWardens}`,
);

// Same floor => same plan (walking back into a room can never reshuffle it).
const samePlan = createFloorPlan(1, 1);
check(
  'the same floor always builds the same rooms',
  samePlan.bufferCount === plan.bufferCount &&
    samePlan.rooms.every((room, index) => room.wardenCount === plan.rooms[index].wardenCount),
  `count=${samePlan.bufferCount}`,
);

// Every floor of every biome has to produce a valid chain.
let validFloors = 0;
let minBuffers = Number.POSITIVE_INFINITY;
let maxBuffers = 0;
for (let biome = 1; biome <= BIOMES_TOTAL; biome += 1) {
  for (let floor = 1; floor <= FLOORS_PER_BIOME; floor += 1) {
    const candidate = createFloorPlan(biome, floor);
    const ok =
      candidate.bufferCount >= MIN_BUFFER_ROOMS &&
      candidate.bufferCount <= MAX_BUFFER_ROOMS &&
      candidate.rooms.length === candidate.bufferCount + 2 &&
      candidate.rooms[0].kind === 'start' &&
      candidate.rooms[candidate.rooms.length - 1].kind === 'end';
    if (ok) {
      validFloors += 1;
    }
    minBuffers = Math.min(minBuffers, candidate.bufferCount);
    maxBuffers = Math.max(maxBuffers, candidate.bufferCount);
  }
}
check(
  'all 400 floors build a valid chain',
  validFloors === BIOMES_TOTAL * FLOORS_PER_BIOME,
  `${validFloors} floors, ${minBuffers}..${maxBuffers} buffer rooms`,
);

check(
  'warden depth grows into the floor',
  wardenCountFor(0, 25) >= 3 && wardenCountFor(24, 25) === 8,
  `depth 0 = ${wardenCountFor(0, 25)}, depth 24 = ${wardenCountFor(24, 25)}`,
);
check(
  'buffer count helper agrees with the plan',
  bufferRoomCount(1, 1) === plan.bufferCount,
  `count=${bufferRoomCount(1, 1)}`,
);
check(
  'rng stays inside [0, 1)',
  Array.from({ length: 64 }, createRng(7)).every((value) => value >= 0 && value < 1),
  '64 draws',
);

/* ----------------------------- floor wrapping ---------------------------- */

check(
  'next floor inside the biome',
  nextFloor(1, 3).biome === 1 && nextFloor(1, 3).floor === 4,
  JSON.stringify(nextFloor(1, 3)),
);
check(
  'floor 25 opens the next biome',
  nextFloor(1, FLOORS_PER_BIOME).biome === 2 && nextFloor(1, FLOORS_PER_BIOME).floor === 1,
  JSON.stringify(nextFloor(1, FLOORS_PER_BIOME)),
);
check(
  'the last biome wraps around to the first',
  nextFloor(BIOMES_TOTAL, FLOORS_PER_BIOME).biome === 1,
  JSON.stringify(nextFloor(BIOMES_TOTAL, FLOORS_PER_BIOME)),
);
check('no way back from the very first floor', previousFloor(1, 1) === null, 'previousFloor(1, 1) = null');
check(
  'previous floor of floor 1 enters the biome above at 25',
  previousFloor(2, 1)?.biome === 1 && previousFloor(2, 1)?.floor === FLOORS_PER_BIOME,
  JSON.stringify(previousFloor(2, 1)),
);

/* --------------------------------- combat -------------------------------- */

const targets = [
  { x: 6, z: 7 },
  { x: 9.5, z: 7 },
  { x: 12, z: 7 },
  { x: 9, z: 8.5 },
];
const hit = selectTargets({ x: 9, z: 7 }, targets, 3, 2);
check(
  'a skill picks the nearest targets inside its range',
  hit.length === 2 && hit[0] === 1 && hit[1] === 3,
  `picked ${hit.join(',')}`,
);
check(
  'single target skills hit exactly one warden',
  selectTargets({ x: 9, z: 7 }, targets, 6, 1).length === 1,
  'maxTargets=1',
);
check(
  'out of range targets are ignored',
  selectTargets({ x: 0, z: 0 }, targets, 3, 9).length === 0,
  'far away',
);
check(
  'a skill without reach hits nothing',
  selectTargets({ x: 9, z: 7 }, targets, 0, 3).length === 0,
  'range=0',
);
check(
  'boss health is a multiple of a normal warden',
  wardenHealth(true) > wardenHealth(false) && wardenHealth(false) === WARDEN_MAX_HEALTH,
  `${wardenHealth(false)} vs ${wardenHealth(true)}`,
);
check('health never drops below zero', clampHealth(-5, PLAYER_MAX_HEALTH) === 0, 'clamp(-5)');
check(
  'health never exceeds the maximum',
  clampHealth(999, PLAYER_MAX_HEALTH) === PLAYER_MAX_HEALTH,
  'clamp(999)',
);
check(
  'distance is measured on the floor plane',
  Math.abs(distanceBetween({ x: 1, z: 1 }, { x: 4, z: 5 }) - 5) < 1e-9,
  '3/4/5 triangle',
);

/* ----------------------------- doorway zones ----------------------------- */

const northZone = northDoorZone(9);
const southZone = southDoorZone(9, 14);
check(
  'a fresh spawn never stands in a doorway zone',
  spawnInsideAnyDoorZone({ x: 9, z: 12.5 }, [northZone, southZone]) === false,
  'spawn (9 / 12.5)',
);
check(
  'walking into the north doorway triggers the next room',
  insideDoorZone(9, 0.5, northZone) === true,
  'z=0.5',
);
check(
  'walking into the south doorway triggers the way back',
  insideDoorZone(9, 13.4, southZone) === true,
  'z=13.4',
);
check(
  'the middle of the room is no trigger zone',
  !insideDoorZone(9, 6, northZone) && !insideDoorZone(9, 6, southZone),
  'z=6',
);
check('the zone ends at the doorway walls', !insideDoorZone(4.5, 13.4, southZone), 'x=4.5');
check(
  'a zone follows its own doorway',
  insideDoorZone(14.5, 13.4, southDoorZone(15, 14)) &&
    !insideDoorZone(9, 13.4, southDoorZone(15, 14)),
  'south door at x=15',
);

/* ---------------------------- room blueprints ---------------------------- */

/** Flood fill over walkable tiles, ignoring solid props. */
function reachableCells(blueprint, startCol, startRow, blocked) {
  const seen = new Uint8Array(blueprint.cols * blueprint.rows);
  if (!isFloorCell(blueprint, startCol, startRow)) {
    return seen;
  }
  const start = startRow * blueprint.cols + startCol;
  if (blocked.has(start)) {
    return seen;
  }
  const queue = [start];
  seen[start] = 1;
  while (queue.length > 0) {
    const current = queue.pop();
    const col = current % blueprint.cols;
    const row = (current - col) / blueprint.cols;
    const neighbours = [
      col > 0 ? current - 1 : -1,
      col < blueprint.cols - 1 ? current + 1 : -1,
      row > 0 ? current - blueprint.cols : -1,
      row < blueprint.rows - 1 ? current + blueprint.cols : -1,
    ];
    for (const index of neighbours) {
      if (index < 0 || seen[index] === 1 || blocked.has(index)) {
        continue;
      }
      if (!isFloorCell(blueprint, index % blueprint.cols, Math.floor(index / blueprint.cols))) {
        continue;
      }
      seen[index] = 1;
      queue.push(index);
    }
  }
  return seen;
}

const KINDS = ['start', 'buffer', 'end'];
const problems = [];
const shapes = new Set();
const sizes = new Set();
let checkedRooms = 0;

for (let seed = 1; seed <= 20; seed += 1) {
  for (const kind of KINDS) {
    const blueprint = createRoomBlueprint(seed * 131, kind);
    const name = `${kind}#${seed * 131}`;
    checkedRooms += 1;
    shapes.add(blueprint.shape);
    sizes.add(`${blueprint.cols}x${blueprint.rows}`);

    if (blueprint.cols > MAX_ROOM_COLS || blueprint.rows > MAX_ROOM_ROWS) {
      problems.push(`${name}: room too big`);
    }

    // The outer ring is stone except for the doorway tiles.
    let ringOpen = 0;
    for (let col = 0; col < blueprint.cols; col += 1) {
      if (isFloorCell(blueprint, col, 0)) ringOpen += 1;
      if (isFloorCell(blueprint, col, blueprint.rows - 1)) ringOpen += 1;
    }
    for (let row = 0; row < blueprint.rows; row += 1) {
      if (isFloorCell(blueprint, 0, row)) ringOpen += 1;
      if (isFloorCell(blueprint, blueprint.cols - 1, row)) ringOpen += 1;
    }
    if (ringOpen !== blueprint.doors.length * DOOR_WIDTH) {
      problems.push(`${name}: ${ringOpen} open ring tiles for ${blueprint.doors.length} doors`);
    }

    // Every doorway sits on its wall and is two tiles wide.
    for (const door of blueprint.doors) {
      const row = door.side === 'north' ? 0 : blueprint.rows - 1;
      const insideRow = door.side === 'north' ? 1 : blueprint.rows - 2;
      if (door.row !== row) {
        problems.push(`${name}: ${door.side} door on row ${door.row}`);
      }
      for (let offset = 0; offset < DOOR_WIDTH; offset += 1) {
        if (!isFloorCell(blueprint, door.col + offset, row)) {
          problems.push(`${name}: ${door.side} door tile is stone`);
        }
      }
      if (!isFloorCell(blueprint, door.col, insideRow)) {
        problems.push(`${name}: ${door.side} door leads into stone`);
      }
    }

    // The hero spawns on floor and never inside a door zone.
    const spawnCol = Math.floor(blueprint.spawn.x);
    const spawnRow = Math.floor(blueprint.spawn.z);
    if (!isFloorCell(blueprint, spawnCol, spawnRow)) {
      problems.push(`${name}: spawn in stone`);
    }
    const zones = blueprint.doors.map((door) =>
      door.side === 'north'
        ? northDoorZone(door.centerX)
        : southDoorZone(door.centerX, blueprint.rows),
    );
    if (spawnInsideAnyDoorZone(blueprint.spawn, zones)) {
      problems.push(`${name}: spawn inside a door zone`);
    }

    // Every spot we need has to be reachable, even with all solid props.
    const blocked = new Set();
    for (const prop of blueprint.floorProps) {
      if (prop.solid) {
        blocked.add(prop.row * blueprint.cols + prop.col);
      }
    }
    const opened = reachableCells(blueprint, spawnCol, spawnRow, blocked);
    const spots = [blueprint.bossSpot, ...blueprint.portalSpots, ...blueprint.wardenSpots];
    for (const spot of spots) {
      const cell = Math.floor(spot.z) * blueprint.cols + Math.floor(spot.x);
      if (opened[cell] !== 1) {
        problems.push(`${name}: spot (${spot.x.toFixed(1)},${spot.z.toFixed(1)}) unreachable`);
      }
    }
    for (const door of blueprint.doors) {
      const insideRow = door.side === 'north' ? 1 : blueprint.rows - 2;
      if (opened[insideRow * blueprint.cols + door.col] !== 1) {
        problems.push(`${name}: ${door.side} door unreachable`);
      }
    }

    // Props: one per tile, wall props on stone, floor props on floor.
    const occupied = new Set();
    for (const prop of blueprint.floorProps) {
      const index = prop.row * blueprint.cols + prop.col;
      if (occupied.has(index)) {
        problems.push(`${name}: two props on one tile`);
      }
      occupied.add(index);
      if (!isFloorCell(blueprint, prop.col, prop.row)) {
        problems.push(`${name}: floor prop on stone`);
      }
    }
    for (const prop of blueprint.wallProps) {
      if (isFloorCell(blueprint, prop.col, prop.row)) {
        problems.push(`${name}: wall prop on floor`);
      }
    }

    if (kind !== 'start' && blueprint.wardenSpots.length === 0) {
      problems.push(`${name}: no warden spot`);
    }
  }
}

check(
  'many rooms generate without problems',
  problems.length === 0,
  problems.slice(0, 3).join(' | ') || `${checkedRooms} rooms clean`,
);
check('the generator produces several shapes', shapes.size >= 3, [...shapes].join(', '));
check('rooms differ in size', sizes.size >= 4, `${sizes.size} sizes`);

/* --------------------------- crypt decoration ---------------------------- */

// The decoration pass has one job: a hall must hold tomb furniture and a banner,
// not only barrels and crates.
const decorationKinds = new Set();
let roomsWithoutBanner = 0;
const bannerProbe = 40;
for (let probe = 1; probe <= bannerProbe; probe += 1) {
  const blueprint = createRoomBlueprint(probe * 131, 'buffer');
  for (const prop of blueprint.floorProps) {
    decorationKinds.add(prop.kind);
  }
  if (!blueprint.wallProps.some((prop) => prop.kind === 'banner')) {
    roomsWithoutBanner += 1;
  }
}
const forgedKinds = ['sarcophagus', 'pillarBroken', 'brazier', 'bonePile', 'cage'];
check(
  'the crypt furniture really spawns',
  forgedKinds.every((kind) => decorationKinds.has(kind)),
  forgedKinds.filter((kind) => !decorationKinds.has(kind)).join(', ') || `${decorationKinds.size} kinds`,
);
check(
  'every room hangs at least one banner',
  roomsWithoutBanner === 0,
  `${bannerProbe - roomsWithoutBanner} / ${bannerProbe} rooms with a banner`,
);

/* ------------------------------ weapons in hand --------------------------- */

// Every class and every monster holds something the renderer can build, and no
// character ever grows a third arm.
const knownWeapons = new Set(WEAPON_IDS);
const gearProblems = [];
const loadoutKeys = new Set();
for (const entry of CLASSES) {
  const holds = classWeapons(entry.id);
  if (holds.length === 0 || holds.length > 2) {
    gearProblems.push(`${entry.id}: ${holds.length} weapons`);
  }
  const hands = new Set();
  for (const hold of holds) {
    if (!knownWeapons.has(hold.weapon)) {
      gearProblems.push(`${entry.id}: unknown ${hold.weapon}`);
    }
    if (hands.has(hold.hand)) {
      gearProblems.push(`${entry.id}: two weapons in the ${hold.hand} hand`);
    }
    hands.add(hold.hand);
  }
  loadoutKeys.add(CLASS_WEAPONS[entry.id].map((hold) => `${hold.hand}:${hold.weapon}`).sort().join('|'));
}
check(
  'every class carries one or two known weapons',
  gearProblems.length === 0,
  gearProblems.slice(0, 3).join(' | ') || `${CLASSES.length} classes`,
);
check(
  'no two classes carry the same loadout',
  loadoutKeys.size === CLASSES.length,
  `${loadoutKeys.size} of ${CLASSES.length} loadouts`,
);

const monsterProblems = [];
for (const kind of MONSTER_KINDS) {
  const hands = new Set();
  for (const hold of monsterWeapons(kind)) {
    if (!knownWeapons.has(hold.weapon)) {
      monsterProblems.push(`${kind}: unknown ${hold.weapon}`);
    }
    if (hands.has(hold.hand)) {
      monsterProblems.push(`${kind}: two weapons in the ${hold.hand} hand`);
    }
    hands.add(hold.hand);
  }
}
check(
  'every monster kind carries a valid loadout',
  monsterProblems.length === 0,
  monsterProblems.slice(0, 3).join(' | ') || MONSTER_KINDS.join(', '),
);
check(
  'a room can spawn four different monsters',
  MONSTER_ROOM_KINDS.length === 4 && !MONSTER_ROOM_KINDS.includes('boss'),
  MONSTER_ROOM_KINDS.join(', '),
);

// The attack animation follows the weapon: a bow shoots, a staff casts, a two
// handed axe swings big. If a class changes its gear, this check fires.
const expectedStyles = {
  wayfarer: 'bow',
  spellsword: 'magic',
  ironclad: 'oneHanded',
  dawnpriest: 'magic',
  beastcaller: 'twoHanded',
  spellbinder: 'magic',
  sunweaver: 'magic',
  hexweaver: 'oneHanded',
};
const styleProblems = [];
for (const entry of CLASSES) {
  const style = attackStyleFor(classWeapons(entry.id));
  if (style !== expectedStyles[entry.id]) {
    styleProblems.push(`${entry.id}: ${style} instead of ${expectedStyles[entry.id]}`);
  }
}
check(
  'every class swings the animation family of its weapons',
  styleProblems.length === 0,
  styleProblems.slice(0, 3).join(' | ') || `${CLASSES.length} classes`,
);

const monsterStyleProblems = [];
for (const kind of MONSTER_KINDS) {
  const holds = monsterWeapons(kind);
  const style = attackStyleFor(holds);
  if (holds.length === 0 && style !== 'unarmed') {
    monsterStyleProblems.push(`${kind}: ${style}`);
  }
  if (holds.length > 0 && style === 'unarmed') {
    monsterStyleProblems.push(`${kind}: unarmed with weapons`);
  }
}
check(
  'every monster swings what it carries',
  monsterStyleProblems.length === 0,
  monsterStyleProblems.slice(0, 3).join(' | ') ||
    MONSTER_KINDS.map((kind) => `${kind}:${attackStyleFor(monsterWeapons(kind))}`).join(', '),
);

const repeatA = createRoomBlueprint(4242, 'buffer');
const repeatB = createRoomBlueprint(4242, 'buffer');
check(
  'the same seed always builds the same room',
  repeatA.shape === repeatB.shape &&
    repeatA.cols === repeatB.cols &&
    repeatA.rows === repeatB.rows &&
    repeatA.spawn.x === repeatB.spawn.x &&
    repeatA.floorProps.length === repeatB.floorProps.length,
  `${repeatA.shape} ${repeatA.cols}x${repeatA.rows}, ${repeatA.floorProps.length} props`,
);

/* ------------------------------ floor layout ----------------------------- */

const mapPlan = createFloorPlan(1, 1);
const mapBlueprints = mapPlan.rooms.map((room, index) =>
  createRoomBlueprint(index * 977 + 13, room.kind),
);
const layout = createFloorLayout(mapBlueprints);
const layoutProblems = [];
for (const room of layout.rooms) {
  if (room.x < 0 || room.y < 0) {
    layoutProblems.push(`room ${room.index} outside`);
  }
  if (room.x + room.cols > layout.width || room.y + room.rows > layout.height) {
    layoutProblems.push(`room ${room.index} sticks out`);
  }
}
for (let a = 0; a < layout.rooms.length; a += 1) {
  for (let b = a + 1; b < layout.rooms.length; b += 1) {
    const first = layout.rooms[a];
    const second = layout.rooms[b];
    const apart =
      first.x + first.cols <= second.x ||
      second.x + second.cols <= first.x ||
      first.y + first.rows <= second.y ||
      second.y + second.rows <= first.y;
    if (!apart) {
      layoutProblems.push(`rooms ${first.index}/${second.index} overlap`);
    }
  }
}
check(
  'every room has a place on the floor map',
  layout.rooms.length === mapPlan.rooms.length,
  `${layout.rooms.length} rooms`,
);
check(
  'no two rooms overlap on the map',
  layoutProblems.length === 0,
  layoutProblems.slice(0, 3).join(' | ') || 'clean',
);
check(
  'the floor map stays roughly square',
  Math.max(layout.width / layout.height, layout.height / layout.width) < 2.6,
  `${layout.width}x${layout.height} tiles`,
);
check(
  'rooms are numbered in walking order',
  layout.rooms.every((room, index) => room.index === index),
  `${layout.rooms.length} entries`,
);

/* ------------------------------- corridors ------------------------------- */

const corridorProblems = [];
check(
  'every room is linked by a corridor',
  layout.corridors.length === layout.rooms.length - 1,
  `${layout.corridors.length} corridors`,
);

const onRoomEdge = (point, room) => {
  const onX = point.x >= room.x - 0.01 && point.x <= room.x + room.cols + 0.01;
  const onY = Math.abs(point.y - room.y) < 0.01 || Math.abs(point.y - (room.y + room.rows)) < 0.01;
  const onZ = point.y >= room.y - 0.01 && point.y <= room.y + room.rows + 0.01;
  const onSideX =
    Math.abs(point.x - room.x) < 0.01 || Math.abs(point.x - (room.x + room.cols)) < 0.01;
  return (onX && onY) || (onZ && onSideX);
};

const insideRoom = (x, y, room) => {
  const inset = 0.05;
  return (
    x > room.x + inset &&
    x < room.x + room.cols - inset &&
    y > room.y + inset &&
    y < room.y + room.rows - inset
  );
};

for (const corridor of layout.corridors) {
  const from = layout.rooms[corridor.from];
  const to = layout.rooms[corridor.to];
  const points = corridor.points;
  const first = points[0];
  const last = points[points.length - 1];
  if (!from || !to || !first || !last) {
    corridorProblems.push(`corridor ${corridor.from}->${corridor.to} is broken`);
    continue;
  }
  if (!onRoomEdge(first, from)) {
    corridorProblems.push(`corridor ${corridor.from}->${corridor.to} starts in mid air`);
  }
  if (!onRoomEdge(last, to)) {
    corridorProblems.push(`corridor ${corridor.from}->${corridor.to} ends in mid air`);
  }
  // Sample the polyline: it must never run through a room.
  for (let index = 0; index + 1 < points.length; index += 1) {
    const a = points[index];
    const b = points[index + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2));
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      for (const room of layout.rooms) {
        if (insideRoom(x, y, room)) {
          corridorProblems.push(
            `corridor ${corridor.from}->${corridor.to} crosses room ${room.index}`,
          );
          break;
        }
      }
    }
  }
  for (const point of points) {
    if (point.x < -0.01 || point.y < -0.01) {
      corridorProblems.push(`corridor ${corridor.from}->${corridor.to} outside the map`);
    }
    if (point.x > layout.width + 0.01 || point.y > layout.height + 0.01) {
      corridorProblems.push(`corridor ${corridor.from}->${corridor.to} outside the map`);
    }
  }
}

check(
  'corridors run from doorway to doorway through empty space',
  corridorProblems.length === 0,
  corridorProblems.slice(0, 3).join(' | ') || `${layout.corridors.length} clean`,
);

/* ------------------------------- auto fight ------------------------------ */

// A tiny skill table: enough to prove the choice, no balance data.
const autoSkills = [
  { id: 'hit', kind: 'class', keyBadge: '1', altKeys: [], iconPath: '', cooldown: 1, damage: 20, range: 2.5, maxTargets: 1, heal: 0, dash: 0 },
  { id: 'sweep', kind: 'class', keyBadge: '2', altKeys: [], iconPath: '', cooldown: 4, damage: 14, range: 3, maxTargets: 4, heal: 0, dash: 0 },
  { id: 'mend', kind: 'class', keyBadge: '3', altKeys: [], iconPath: '', cooldown: 9, damage: 0, range: 0, maxTargets: 0, heal: 26, dash: 0 },
  { id: 'ultima', kind: 'ultima', keyBadge: '6', altKeys: [], iconPath: '', cooldown: 14, damage: 40, range: 4.5, maxTargets: 12, heal: 0, dash: 0 },
];
const autoHero = { x: 5, z: 5 };
const autoTargets = [
  { x: 6, z: 5 },
  { x: 7, z: 5 },
  { x: 7.5, z: 6 },
];
const autoReady = [0, 0, 0, 0];

check(
  'auto fight halves the damage the hero deals',
  autoFightDamage(20, true) === 10,
  `${autoFightDamage(20, true)} instead of 20`,
);
check(
  'auto fight doubles the damage the hero takes',
  autoFightIncoming(5, true) === 10,
  `${autoFightIncoming(5, true)} instead of 5`,
);
check(
  'playing by hand keeps both damage values',
  autoFightDamage(20, false) === 20 && autoFightIncoming(5, false) === 5,
  'no handicap',
);
check(
  'the handicap factors are 0.5 and 2',
  AUTO_FIGHT_DAMAGE_FACTOR === 0.5 && AUTO_FIGHT_INCOMING_FACTOR === 2,
  `${AUTO_FIGHT_DAMAGE_FACTOR} / ${AUTO_FIGHT_INCOMING_FACTOR}`,
);
check(
  'auto fight prefers the skill that hits the most wardens',
  rankAutoFightSkills(autoSkills, autoReady, autoHero, autoTargets)[0]?.index === 3,
  `ranked ${rankAutoFightSkills(autoSkills, autoReady, autoHero, autoTargets).map((entry) => entry.index).join(',')}`,
);
check(
  'auto fight heals a hurt hero first',
  pickAutoFightSkill(autoSkills, autoReady, autoHero, autoTargets, 0.4) === 2,
  'heal below 55% health',
);
check(
  'auto fight does nothing without a target in range',
  pickAutoFightSkill(autoSkills, autoReady, autoHero, [], 1) === -1,
  'no target',
);
check(
  'a cooling down skill is skipped',
  pickAutoFightSkill(autoSkills, [0, 0, 0, 99], autoHero, autoTargets, 1) === 1,
  'ultima on cooldown',
);

/* --------------------------- race, class, talents ------------------------ */

check(
  'eight races, each with two readable bonuses',
  RACES.length === 8 &&
    RACES.every(
      (race) =>
        race.bonuses.length === 2 &&
        race.bonuses.every((bonus) => bonus.amount > 0 && statBonusLabel(bonus).includes('+')),
    ),
  RACES.map((race) => race.name).join(', '),
);
check(
  'eight classes, each with three talent trees',
  CLASSES.length === 8 && CLASSES.every((entry) => entry.trees.length === 3),
  `${CLASSES.length} classes`,
);
const trees = CLASSES.flatMap((entry) => entry.trees);
check(
  'every tree holds 5 + 5 + 3 talents and one ultimate',
  trees.length === 24 &&
    trees.every(
      (tree) =>
        tree.groups.length === 3 &&
        tree.groups[0].talents.length === 5 &&
        tree.groups[1].talents.length === 5 &&
        tree.groups[2].talents.length === 3 &&
        tree.ultimate.rank === 1 &&
        treeTalents(tree).length === 14,
    ),
  `${trees.length} trees, ${trees[0].groups.map((group) => group.talents.length).join('/')}`,
);
check(
  'rank headings read "Rank 5" and "Rank 1 (Ultimate)"',
  rankLabel(5) === 'Rank 5' && rankLabel(1) === 'Rank 1 (Ultimate)',
  `${rankLabel(5)} / ${rankLabel(1)}`,
);
const characterIds = CLASSES.flatMap((entry) => [
  entry.id,
  ...entry.trees.map((tree) => tree.id),
  ...entry.trees.flatMap((tree) => treeTalents(tree).map((talent) => talent.id)),
]);
check(
  'every class, tree and talent id is unique',
  new Set(characterIds).size === characterIds.length,
  `${characterIds.length} ids`,
);
check(
  'unknown class, race and tree ids return null',
  findClass('nope') === null && findRace('nope') === null && findTree('hexweaver', 'nope') === null,
  'null instead of a crash',
);
check(
  'the hexweaver carries its real trees',
  findTree('hexweaver', 'hexweaver-affliction')?.ultimate.name === 'Abyssal Pandemic' &&
    treeTalents(findTree('hexweaver', 'hexweaver-soulrend')).some((talent) => talent.name === 'Soul Siphon'),
  'affliction / soulrend',
);
check(
  'a character reads like "Thorn - Dwarf Ironclad"',
  identityLabel({ name: 'Thorn', gender: 'male', raceId: 'dwarf', classId: 'ironclad' }) ===
    'Thorn - Dwarf Ironclad' && genderLabel('female') === 'Female',
  identityLabel({ name: 'Thorn', gender: 'male', raceId: 'dwarf', classId: 'ironclad' }),
);
check(
  'a race bonus line lists both bonuses with their unit',
  raceBonusLabel(findRace('dragonkin')).includes('Max Health +12 %') &&
    raceBonusLabel(findRace('golemkin')).includes('Armor +16'),
  raceBonusLabel(findRace('dragonkin')),
);
/* ------------------------------- hero stats ------------------------------ */

const dragon = statsForRace('dragonkin');
check(
  'dragonkin: 112 health and a 1.7 crit multiplier',
  dragon.maxHealth === 112 && Math.abs(dragon.critMultiplier - 1.7) < 1e-9,
  `${dragon.maxHealth} hp, x${dragon.critMultiplier}`,
);
const elf = statsForRace('high_elf');
check(
  'high elf: faster cooldowns and stronger healing',
  Math.abs(elf.cooldownSpeed - 1.08) < 1e-9 && Math.abs(elf.healMultiplier - 1.1) < 1e-9,
  `cooldown x${elf.cooldownSpeed}, heal x${elf.healMultiplier}`,
);
check(
  'otherworlder walks 8 % faster',
  Math.abs(statsForRace('otherworlder').moveSpeed - 1.08) < 1e-9,
  `${statsForRace('otherworlder').moveSpeed}`,
);
check(
  'golemkin soaks more than the dwarf',
  statsForRace('golemkin').damageTakenMultiplier <
    statsForRace('dwarf').damageTakenMultiplier &&
    statsForRace('dwarf').damageTakenMultiplier < 1,
  `${statsForRace('golemkin').damageTakenMultiplier.toFixed(3)} / ${statsForRace('dwarf').damageTakenMultiplier.toFixed(3)}`,
);
check(
  'an unknown race falls back to the base values',
  statsForRace('nope').maxHealth === BASE_STATS.maxHealth &&
    statsForRace('nope').damageMultiplier === 1,
  `${statsForRace('nope').maxHealth} hp`,
);
check(
  'starforged crits more often',
  Math.abs(statsForRace('starforged').critChance - 0.11) < 1e-9,
  `${statsForRace('starforged').critChance}`,
);
check(
  'a crit roll multiplies the hit, a normal roll does not',
  rollDamage(BASE_STATS, 20, 0.01).damage === 30 && rollDamage(BASE_STATS, 20, 0.9).damage === 20,
  `${rollDamage(BASE_STATS, 20, 0.01).damage} / ${rollDamage(BASE_STATS, 20, 0.9).damage}`,
);
check(
  'the spell power bonus reaches the hit and the heal',
  rollDamage(elf, 20, 0.9).damage === 22 && healAmount(elf, 26) === 29,
  `${rollDamage(elf, 20, 0.9).damage} damage, ${healAmount(elf, 26)} heal`,
);
check(
  'armor softens incoming damage',
  mitigate(statsForRace('golemkin'), 10) < 10 &&
    Math.abs(mitigate(statsForRace('golemkin'), 10) - 10 * statsForRace('golemkin').damageTakenMultiplier) < 1e-9,
  `${mitigate(statsForRace('golemkin'), 10).toFixed(2)} of 10`,
);
check(
  'cooldowns shorten with haste',
  Math.abs(effectiveCooldown(statsForRace('starforged'), 10) - 10 / 1.08) < 1e-9,
  `${effectiveCooldown(statsForRace('starforged'), 10).toFixed(2)} s from 10 s`,
);
check(
  'the character sheet lists every derived value',
  statsSummary(statsForRace('dwarf')).length === 8,
  statsSummary(statsForRace('dwarf'))
    .map((entry) => `${entry.label} ${entry.value}`)
    .join(', '),
);

/* ------------------------------- skill kits ------------------------------ */

check(
  'there are 24 kits (8 classes x 3 trees)',
  TREE_KITS.length === 24 && TREE_KITS.every((kit) => kit.skills.length === 6),
  `${TREE_KITS.length} kits`,
);
const kitSkills = allKitSkills();
check('that is 144 buttons in total', kitSkills.length === 144, `${kitSkills.length} skills`);
const kitSkillIds = kitSkills.map((skill) => skill.id);
check(
  'every skill id is unique',
  new Set(kitSkillIds).size === kitSkillIds.length,
  `${new Set(kitSkillIds).size} ids`,
);
check(
  'every kit belongs to a real talent tree',
  TREE_KITS.every((kit) => findTree(kit.classId, kit.treeId) !== null),
  'tree ids match',
);
check(
  'the six slots are three class, two tree and one ultimate',
  TREE_KITS.every(
    (kit) =>
      kit.skills.filter((skill) => skill.kind === 'class').length === 3 &&
      kit.skills.filter((skill) => skill.kind === 'tree').length === 2 &&
      kit.skills.filter((skill) => skill.kind === 'ultima').length === 1,
  ),
  '3 / 2 / 1',
);
check(
  'the keys are 1..6 and the ultimate also listens to R',
  TREE_KITS.every(
    (kit) =>
      kit.skills.every((skill, index) => skill.keyBadge === String(index + 1)) &&
      kit.skills[5].altKeys.includes('R') &&
      kit.skills.slice(0, 5).every((skill) => skill.altKeys.length === 0),
  ),
  '1..6, R for the ultimate',
);
check(
  'the last button of a kit is the ultimate of its tree',
  TREE_KITS.every((kit) => findTree(kit.classId, kit.treeId)?.ultimate.name === kit.skills[5].name),
  'names match',
);
check(
  'every skill has a name, an icon and a cooldown',
  kitSkills.every(
    (skill) => skill.name.length > 2 && skill.iconPath.length > 10 && skill.cooldown > 0,
  ),
  'complete',
);
const kitIcons = kitSkills.map((skill) => skill.iconPath);
check(
  'every one of the 144 skills has its own stroke icon',
  new Set(kitIcons).size === 144,
  `${new Set(kitIcons).size} different paths`,
);
check(
  'an icon is path data only (no image, no base64, no markup)',
  kitIcons.every((path) => path.startsWith('M') && path.length > 20 && !/[<>"']/.test(path)),
  `${Math.min(...kitIcons.map((path) => path.length))}..${Math.max(...kitIcons.map((path) => path.length))} characters`,
);
const kitFingerprints = kitSkills.map(
  (skill) => `${skill.fx}|${skill.fxColor}|${skill.extra ?? 'none'}`,
);
check(
  'no two skills share shape, colour and signature ingredient',
  new Set(kitFingerprints).size === 144,
  `${new Set(kitFingerprints).size} of 144`,
);
check(
  'the six buttons of a kit never share shape and colour',
  TREE_KITS.every((kit) => new Set(kit.skills.map((skill) => `${skill.fx}|${skill.fxColor}`)).size === 6),
  'all 24 kits',
);
check(
  'every signature ingredient is a known one',
  kitSkills.every((skill) => skill.extra === undefined || CAST_EXTRAS.includes(skill.extra)) &&
    new Set(kitSkills.map((skill) => skill.extra)).size === CAST_EXTRAS.length,
  `${new Set(kitSkills.map((skill) => skill.extra)).size} of ${CAST_EXTRAS.length} ingredients used`,
);
check(
  'a heal without damage plays the heal or shield picture',
  kitSkills.every((skill) =>
    skill.heal > 0 && skill.damage === 0 ? skill.fx === 'heal' || skill.fx === 'shield' : true,
  ),
  'every pure heal is visible',
);
check(
  'damage skills reach something, utility skills heal or dash',
  kitSkills.every((skill) =>
    skill.damage > 0 ? skill.range > 0 && skill.maxTargets > 0 : skill.heal > 0 || skill.dash > 0,
  ),
  'usable',
);
check(
  'every kit brings at least one heal or dash',
  TREE_KITS.every((kit) => kit.skills.some((skill) => skill.heal > 0 || skill.dash > 0)),
  'something defensive',
);
const afflictionKit = loadoutFor('hexweaver', 'hexweaver-affliction');
check(
  'the loadout of a class + tree is its own kit',
  afflictionKit.length === 6 &&
    afflictionKit[0].name === 'Withered Touch' &&
    afflictionKit[5].name === 'Abyssal Pandemic',
  afflictionKit.map((skill) => skill.name).join(', '),
);
check(
  'an unknown class or tree falls back to six buttons',
  loadoutFor('nope', 'nope').length === 6,
  'fallback kit',
);

/* ---------------------------- cast effect looks --------------------------- */

const kitLooks = kitSkills.map((skill) => skill.fx);
check(
  'every skill names a known cast effect',
  kitLooks.every((fx) => SKILL_FX.includes(fx)),
  `${new Set(kitLooks).size} of ${SKILL_FX.length} effect families used`,
);
check(
  'the six buttons of a kit never look the same',
  TREE_KITS.every((kit) => new Set(kit.skills.map((skill) => skill.fx)).size >= 3),
  TREE_KITS.map((kit) => new Set(kit.skills.map((skill) => skill.fx)).size).join(','),
);
check(
  'the ultimate of a kit always bursts',
  TREE_KITS.every((kit) => kit.skills[5].fx === 'nova'),
  'sixth button = nova',
);
check(
  'a dash skill is drawn as a trail, never as a ring',
  kitSkills.every((skill) => (skill.dash > 0 ? skill.fx === 'dash' : skill.fx !== 'dash')),
  'dash -> dash',
);
check(
  'every skill brings its own effect colour',
  kitSkills.every(
    (skill) =>
      Number.isInteger(skill.fxColor) && skill.fxColor >= 0 && skill.fxColor <= 0xffffff,
  ),
  `${new Set(kitSkills.map((skill) => skill.fxColor)).size} colours`,
);
check(
  'the starter kit plays more than one shape',
  STARTER_SKILLS.every((skill) => SKILL_FX.includes(skill.fx) && skill.fxColor > 0) &&
    new Set(STARTER_SKILLS.map((skill) => skill.fx)).size >= 4,
  STARTER_SKILLS.map((skill) => skill.fx).join(','),
);

/* ------------------------------- save slots ------------------------------ */

check('there are 100 slots', MAX_SLOTS === 100, `${MAX_SLOTS} slots`);
check(
  'names are trimmed and validated',
  normalizeName('  Thor  ') === 'Thor' &&
    isNameValid(' Thor ') &&
    !isNameValid('A') &&
    normalizeName('x'.repeat(40)).length === MAX_NAME_LENGTH,
  `2..${MAX_NAME_LENGTH} characters`,
);
const thor = createCharacterSave(
  { name: '  Thor  ', gender: 'male', raceId: 'dwarf', classId: 'ironclad' },
  [],
  { now: 1000, id: 'a' },
);
check(
  'a new character lands in the first free slot',
  thor !== null && thor.slot === 0 && thor.name === 'Thor' && thor.createdAt === 1000,
  thor ? `slot ${thor.slot + 1}, ${thor.name}` : 'null',
);
check(
  'an invalid name or an unknown race is refused',
  createCharacterSave(
    { name: 'A', gender: 'female', raceId: 'dwarf', classId: 'ironclad' },
    [],
    { now: 1, id: 'b' },
  ) === null &&
    createCharacterSave(
      { name: 'Thor', gender: 'female', raceId: 'nope', classId: 'ironclad' },
      [],
      { now: 1, id: 'c' },
    ) === null,
  'null instead of a broken save',
);
const freya = createCharacterSave(
  { name: 'Freya', gender: 'female', raceId: 'high_elf', classId: 'sunweaver' },
  [thor],
  { now: 2000, id: 'd' },
);
check(
  'the next character takes the next free slot',
  freya?.slot === 1 && nextFreeSlot([thor, freya]) === 2,
  `slot ${(freya?.slot ?? 0) + 1}`,
);
const fullList = [];
for (let slot = 0; slot < MAX_SLOTS; slot += 1) {
  fullList.push({ ...thor, id: `full-${slot}`, slot });
}
check(
  'a full list has no free slot and refuses a new character',
  nextFreeSlot(fullList) === null &&
    createCharacterSave(
      { name: 'Thor', gender: 'male', raceId: 'dwarf', classId: 'ironclad' },
      fullList,
      { now: 3, id: 'e' },
    ) === null,
  `${fullList.length} / ${MAX_SLOTS}`,
);
check(
  'the list is sorted oldest first',
  sortSaves([freya, thor])[0]?.name === 'Thor',
  sortSaves([freya, thor])
    .map((save) => save.name)
    .join(', '),
);
check(
  'the stored list survives a round trip',
  parseSaves(serializeSaves([freya, thor]))
    .map((save) => save.name)
    .join(',') === 'Thor,Freya',
  parseSaves(serializeSaves([freya, thor]))
    .map((save) => `${save.name}@${save.slot}`)
    .join(', '),
);
check(
  'broken entries and double slots are dropped',
  parseSaves(JSON.stringify({ version: 1, saves: [thor, { ...freya, slot: 0 }, { nope: true }] }))
    .length === 1,
  '1 of 3 kept',
);
check(
  'a save with an unknown race or a bad slot is refused',
  validateSave({ ...thor, raceId: 'nope' }) === null && validateSave({ ...thor, slot: 999 }) === null,
  'null instead of a broken save',
);
check('garbage never crashes the parser', parseSaves('{oops').length === 0, 'empty list');
check(
  'a save keeps the picked specialization',
  createCharacterSave(
    {
      name: 'Hexa',
      gender: 'female',
      raceId: 'lichborn',
      classId: 'hexweaver',
      treeId: 'hexweaver-dreadhex',
    },
    [],
    { now: 9, id: 'tree-1' },
  )?.treeId === 'hexweaver-dreadhex',
  'treeId stored',
);
check(
  'a save with an unknown tree gets the first tree of its class',
  validateSave({
    name: 'Old',
    gender: 'male',
    raceId: 'dwarf',
    classId: 'ironclad',
    slot: 0,
    createdAt: 1,
  })?.treeId === 'ironclad-bulwark',
  'migrated to the first tree',
);

/* -------------------------------- talents -------------------------------- */

const dreadTree = findTree('hexweaver', 'hexweaver-dreadhex');
const allTalents = trees.flatMap((tree) => treeTalents(tree));
check(
  'every one of the 336 talents is worth a real bonus per point',
  allTalents.length === 336 &&
    allTalents.every((talent) => talentBonuses(talent).length > 0) &&
    allTalents.every((talent) => talentBonusLabel(talent).includes('+')),
  `${new Set(allTalents.map((talent) => talentBonusLabel(talent))).size} different bonus lines`,
);
check(
  'a talent takes as many points as its rank',
  talentMaxPoints(allTalents.find((talent) => talent.rank === 5)) === 5 &&
    talentMaxPoints(allTalents.find((talent) => talent.rank === 3)) === 3 &&
    talentMaxPoints(allTalents.find((talent) => talent.rank === 2)) === 2 &&
    talentMaxPoints(allTalents.find((talent) => talent.rank === 1)) === 1,
  'rank 5 / 3 / 2 / 1 = 5 / 3 / 2 / 1 points',
);
check(
  'a whole tree is worth 47 points (5x5 + 5x3 + 3x2 + 1)',
  talentTreePoints(dreadTree) === 47,
  `${talentTreePoints(dreadTree)} points in ${dreadTree.name}`,
);
check(
  'points cannot be spent without a point or beyond the rank',
  spendTalentPoint(dreadTree, {}, 0, dreadTree.ultimate.id) === null &&
    spendTalentPoint(dreadTree, { [dreadTree.ultimate.id]: 1 }, 5, dreadTree.ultimate.id) === null &&
    spendTalentPoint(dreadTree, {}, 1, 'nope') === null,
  'refused instead of a broken allocation',
);
const firstTalent = dreadTree.groups[0].talents[0];
const firstSpend = spendTalentPoint(dreadTree, {}, 2, firstTalent.id);
check(
  'a spent point lands on the talent and leaves the pool',
  firstSpend !== null &&
    firstSpend.points === 1 &&
    firstSpend.availablePoints === 1 &&
    firstSpend.allocation[firstTalent.id] === 1,
  `${firstTalent.name} at ${firstSpend?.points}, ${firstSpend?.availablePoints} point left`,
);
const talentBonusesList = allocationBonuses(dreadTree, firstSpend?.allocation ?? {});
const baseDread = statsForRace('lichborn');
const talentedDread = statsWithBonuses('lichborn', talentBonusesList);
check(
  'the spent point really moves a hero value',
  talentBonusesList.length > 0 &&
    (talentedDread.damageMultiplier !== baseDread.damageMultiplier ||
      talentedDread.maxHealth !== baseDread.maxHealth ||
      talentedDread.cooldownSpeed !== baseDread.cooldownSpeed),
  `${baseDread.damageMultiplier.toFixed(2)} -> ${talentedDread.damageMultiplier.toFixed(2)} damage`,
);
check(
  'a talent bonus stacks on top of the race bonus',
  statsWithBonuses('lichborn', []).maxHealth === baseDread.maxHealth &&
    statsWithBonuses('lichborn', [{ stat: 'max_health', amount: 10, unit: 'percent' }]).maxHealth ===
      Math.round(baseDread.maxHealth * 1.1),
  `${baseDread.maxHealth} -> ${statsWithBonuses('lichborn', [{ stat: 'max_health', amount: 10, unit: 'percent' }]).maxHealth} hp`,
);
check(
  'a stored allocation is cleaned against its tree',
  JSON.stringify(sanitizeAllocation(dreadTree, { [firstTalent.id]: 9, nope: 3, other: -2 })) ===
    JSON.stringify({ [firstTalent.id]: 5 }),
  'clamped to the rank, unknown ids dropped',
);
check(
  'a cleared gate pays one point, the floor guardian three',
  talentPointsForClear(false) === TALENT_POINTS_PER_GATE &&
    talentPointsForClear(true) === TALENT_POINTS_PER_BOSS &&
    TALENT_POINTS_PER_BOSS > TALENT_POINTS_PER_GATE,
  `${TALENT_POINTS_PER_GATE} / ${TALENT_POINTS_PER_BOSS}`,
);
const talentHero = createCharacterSave(
  {
    name: 'Hexa',
    gender: 'female',
    raceId: 'lichborn',
    classId: 'hexweaver',
    treeId: 'hexweaver-dreadhex',
  },
  [],
  { now: 1, id: 'tal-1' },
);
const earnedHero = awardTalentPoints(talentHero, 3, 2);
const spentHero = withTalents(earnedHero, { [firstTalent.id]: 2 }, 1, 3);
check(
  'a save keeps earned and spent talent points',
  earnedHero.talentPoints === 3 &&
    spentHero.talentPoints === 1 &&
    spentHero.talents[firstTalent.id] === 2 &&
    spentHero.updatedAt === 3,
  `${earnedHero.talentPoints} earned, ${spentHero.talentPoints} left`,
);
check(
  'the talent points survive a round trip and replace the old copy',
  parseSaves(serializeSaves([spentHero]))[0]?.talents[firstTalent.id] === 2 &&
    parseSaves(serializeSaves([spentHero]))[0]?.talentPoints === 1 &&
    replaceSave([earnedHero], spentHero).length === 1,
  'kept',
);
check(
  'an old save without talent fields starts at zero',
  validateSave({ ...talentHero, talentPoints: undefined, talents: undefined })?.talentPoints === 0,
  'migrated',
);

/* ------------------------------- pathfinding ----------------------------- */

const mazeGrid = createGrid(11, 11);
for (let row = 1; row < 10; row += 1) {
  for (let col = 1; col < 10; col += 1) {
    setTile(mazeGrid, col, row, TILE_FLOOR);
  }
}
// Solid border, so nothing can sneak around the wall.
for (let i = 0; i < 11; i += 1) {
  setTile(mazeGrid, i, 0, TILE_WALL);
  setTile(mazeGrid, i, 10, TILE_WALL);
  setTile(mazeGrid, 0, i, TILE_WALL);
  setTile(mazeGrid, 10, i, TILE_WALL);
}
// A wall right through the room, with one gap at row 5.
for (let row = 1; row < 10; row += 1) {
  if (row !== 5) {
    setTile(mazeGrid, 5, row, TILE_WALL);
  }
}
const startPoint = { x: 1.5, z: 1.5 };
const goalPoint = { x: 9.5, z: 9.5 };
const throughGap = findPath(mazeGrid, startPoint, goalPoint, { radius: 0.32 });
check('a path is found through a wall gap', throughGap.length > 0, `${throughGap.length} waypoints`);
check(
  'no waypoint sits inside stone or a prop',
  throughGap.every((point) => !collides(mazeGrid, point.x, point.z, 0.32)),
  '0 blocked waypoints',
);

setTile(mazeGrid, 5, 5, TILE_WALL);
const sealedPath = findPath(mazeGrid, startPoint, goalPoint, { radius: 0.32 });
check('a closed wall has no way through', sealedPath.length === 0, `${sealedPath.length} waypoints`);

const propGrid = createGrid(7, 7);
for (let row = 1; row < 6; row += 1) {
  for (let col = 1; col < 6; col += 1) {
    setTile(propGrid, col, row, TILE_FLOOR);
  }
}
setTile(propGrid, 3, 3, TILE_PROP);
const aroundProp = findPath(propGrid, { x: 2.5, z: 3.5 }, { x: 4.5, z: 3.5 }, { radius: 0.32 });
check(
  'a path walks around a barrel instead of into it',
  aroundProp.length > 1 && aroundProp.every((point) => !(Math.floor(point.x) === 3 && Math.floor(point.z) === 3)),
  `${aroundProp.length} waypoints`,
);

const openGrid = createGrid(9, 9);
for (let row = 0; row < 9; row += 1) {
  for (let col = 0; col < 9; col += 1) {
    setTile(openGrid, col, row, TILE_FLOOR);
  }
}
check(
  'a free room gives one straight path',
  findPath(openGrid, { x: 1.5, z: 1.5 }, { x: 7.5, z: 7.5 }, { radius: 0.32 }).length === 1,
  '1 waypoint',
);

const tracker = createPathTracker();
check('a fresh tracker wants a path', needsRepath(tracker, goalPoint) === true, 'empty');
repath(openGrid, tracker, { x: 1.5, z: 1.5 }, { x: 7.5, z: 7.5 }, { radius: 0.32 });
check(
  'a fresh path is not searched twice',
  needsRepath(tracker, { x: 7.5, z: 7.5 }) === false,
  `${tracker.path.length} waypoints`,
);
const direction = stepPath(tracker, 1.5, 1.5, 0.45);
check(
  'the walker gets a normalised direction toward the goal',
  direction !== null &&
    Math.abs(Math.hypot(direction.x, direction.z) - 1) < 1e-9 &&
    direction.x > 0.6 &&
    direction.z > 0.6,
  JSON.stringify(direction),
);
advancePath(tracker, 0.7);
check('an old path is searched again', needsRepath(tracker, { x: 7.5, z: 7.5 }) === true, 'age 0.7 s');
check('a finished path gives no direction', stepPath(tracker, 7.5, 7.5, 0.45) === null, 'null');

const failed = results.filter((entry) => !entry.passed);
for (const entry of results) {
  console.log(`${entry.passed ? 'OK  ' : 'FAIL'} ${entry.name} | ${entry.info}`);
}
console.log(`\n${results.length - failed.length}/${results.length} dungeon checks passed`);
if (failed.length > 0) {
  process.exitCode = 1;
}
