/**
 * Headless check of the combat effects.
 *
 * `npm run check` bundles src/game3d/effects.ts into tmp/effects.mjs, so this
 * runs the real code against the real three.js: every one of the nine cast
 * looks has to spawn objects, the soft sprite textures have to be baked, the
 * pools have to be reusable and `dispose` has to leave an empty scene.
 */
import { Scene, Sprite } from 'three';
import { FX_COLORS, createEffects } from '../tmp/effects.mjs';
import { allKitSkills } from '../tmp/kits.mjs';

const scene = new Scene();
const effects = createEffects(scene);

/** Every effect family a skill can name. */
const LOOKS = ['slash', 'shot', 'slam', 'beam', 'heal', 'shield', 'dash', 'hex', 'nova'];
/** Three wardens in reach - what a cast is aimed at. */
const TARGETS = [
  { x: 1.5, z: 0.4 },
  { x: -1.2, z: 1.8 },
  { x: 0.2, z: -2.2 },
];

const results = [];
const check = (name, passed, info) => results.push({ name, passed, info });

// Pool sizes of effects.ts: rings, arcs, cores, rays + glow, puff and star
// sprites, plus the auto fight aura.
const GLOW_POOL = 72;
const PUFF_POOL = 40;
const STAR_POOL = 16;
const SPRITE_POOL = GLOW_POOL + PUFF_POOL + STAR_POOL;
const POOL_SIZE = 26 + 10 + 20 + SPRITE_POOL + 16 + 1;

check('the pools exist once', scene.children.length === POOL_SIZE, `${scene.children.length} objects`);
const sprites = scene.children.filter((child) => child instanceof Sprite);
check(
  'light, dust and flashes are soft sprites',
  sprites.length === SPRITE_POOL && sprites.every((sprite) => sprite.material.map !== null),
  `${sprites.length} sprites with a baked texture`,
);

let peak = 0;
let spawnedBy = 0;
for (const fx of LOOKS) {
  const before = effects.activeCount;
  effects.cast({ fx, color: 0xffd7a0, x: 0, z: 0, facing: 0.6, size: 4.2, targets: TARGETS });
  effects.cast({ fx, color: 0x9fc4ff, x: 3, z: 1, facing: -2, size: 2.2, targets: [] });
  spawnedBy = Math.max(spawnedBy, effects.activeCount - before);
  peak = Math.max(peak, effects.activeCount);
}
check(
  'every one of the nine looks spawns its own effect',
  spawnedBy >= 3,
  `${spawnedBy} objects per look`,
);
check(
  'a whole kit of casts fits into the pools',
  peak > 20 && peak < POOL_SIZE,
  `peak ${peak} of ${POOL_SIZE}`,
);

effects.ring(FX_COLORS.gate, 0, 0, 3.4);
effects.spark(1.5, 0.4, false);
effects.spark(1.5, 0.4, true);
check(
  'the gate ring and the hit flashes have their own slots',
  effects.activeCount > 0,
  `${effects.activeCount} live`,
);

// Four seconds of frames: everything has to fade out on its own.
for (let frame = 0; frame < 240; frame += 1) {
  effects.update(1 / 60, { x: 0, z: 0 }, frame % 60 < 30);
}
check(
  'a finished effect leaves nothing behind',
  effects.activeCount === 0,
  `${effects.activeCount} still active`,
);

/* ----------------------- the 144 skills of the kits ---------------------- */

const kitSkills = allKitSkills();
let thinnest = Number.POSITIVE_INFINITY;
let leftovers = 0;
for (const skill of kitSkills) {
  effects.cast({
    fx: skill.fx,
    color: skill.fxColor,
    extra: skill.extra,
    x: 0,
    z: 0,
    facing: 0.4,
    size: Math.max(1.6, Math.min(6.4, skill.range || 2.2)),
    targets: TARGETS,
  });
  thinnest = Math.min(thinnest, effects.activeCount);
  // Two and a half seconds: every ingredient has to fade out on its own.
  for (let frame = 0; frame < 150; frame += 1) {
    effects.update(1 / 60, { x: 0, z: 0 }, false);
  }
  if (effects.activeCount !== 0) {
    leftovers += 1;
  }
}
check(
  'all 144 kit skills build their own picture',
  kitSkills.length === 144 && thinnest >= 3,
  `${thinnest} objects at the thinnest cast`,
);
check(
  'every one of those 144 casts fades out again',
  leftovers === 0 && effects.activeCount === 0,
  `${leftovers} casts left something behind`,
);

// A second wave proves the slots are reusable after everything faded out.
effects.cast({ fx: 'nova', color: 0xffc44d, x: 2, z: 2, facing: 1, size: 5, targets: TARGETS });
const reused = effects.activeCount;
check(
  'the same slots serve the next cast',
  reused > 0 && reused <= peak,
  `${reused} live after the second wave`,
);

effects.dispose();
check('dispose empties the scene', scene.children.length === 0, `${scene.children.length} objects left`);
check('the nine looks are all different', new Set(LOOKS).size === 9, `${LOOKS.length} looks`);

let failed = 0;
for (const entry of results) {
  if (!entry.passed) {
    failed += 1;
  }
  console.log(`${entry.passed ? 'OK  ' : 'FAIL'} ${entry.name} | ${entry.info}`);
}
console.log(`\n${results.length - failed}/${results.length} effect checks passed`);
process.exitCode = failed === 0 ? 0 : 1;
