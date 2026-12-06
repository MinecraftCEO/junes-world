/**
 * Headless collision check for the starter room.
 *
 * It rebuilds the real room grid from src/core/grid.ts (bundled to tmp/grid.mjs
 * by `npm run check`) and proves the movement rules of step 1:
 * walls block, the closed door blocks, the player slides along walls and the
 * corner never lets the body into the stone.
 */
import {
  circleIntersectsTile,
  collides,
  createGrid,
  getTile,
  isSolid,
  isStone,
  moveWithSliding,
  setTile,
  TILE_DOOR,
  TILE_FLOOR,
  TILE_PROP,
  TILE_WALL,
  wallRunsAlongX,
} from '../tmp/grid.mjs';

const COLS = 18;
const ROWS = 14;
const RADIUS = 0.32;

const grid = createGrid(COLS, ROWS);
for (let row = 0; row < ROWS; row += 1) {
  for (let col = 0; col < COLS; col += 1) {
    const border = col === 0 || row === 0 || col === COLS - 1 || row === ROWS - 1;
    setTile(grid, col, row, border ? TILE_WALL : TILE_FLOOR);
  }
}
setTile(grid, 8, 0, TILE_DOOR);
setTile(grid, 9, 0, TILE_DOOR);

const results = [];
const check = (name, passed, info) => results.push({ name, passed, info });

check('floor center is walkable', !collides(grid, 9, 7, RADIUS), 'x=9 z=7');
check('door tile is solid', isSolid(grid, 8, 0) && getTile(grid, 8, 0) === TILE_DOOR, 'tile (8,0)');
check('outside the grid is solid', isSolid(grid, -1, 5), 'tile (-1,5)');
check('circle touches tile border', circleIntersectsTile(1.1, 1.5, RADIUS, 0, 1), 'circle at x=1.1');

const north = moveWithSliding(grid, 9, 7, 0, -6, RADIUS);
check(
  'north move stops at the wall',
  north.blockedZ && north.z >= 1 + RADIUS - 1e-6 && north.z <= 1 + RADIUS + 0.03,
  `z=${north.z.toFixed(3)} (expected ~${(1 + RADIUS).toFixed(3)})`,
);

const door = moveWithSliding(grid, 8.5, 7, 0, -6, RADIUS);
check(
  'closed door blocks the player',
  door.blockedZ && door.z >= 1 + RADIUS - 1e-6 && door.z <= 1 + RADIUS + 0.03,
  `z=${door.z.toFixed(3)}`,
);

const slide = moveWithSliding(grid, 9, 2, 0.3, -1.5, RADIUS);
check(
  'player slides along the wall',
  slide.blockedZ && !slide.blockedX && slide.x > 9.29 && slide.z <= 1 + RADIUS + 0.03,
  `x=${slide.x.toFixed(3)} z=${slide.z.toFixed(3)}`,
);

const free = moveWithSliding(grid, 9, 7, 0.2, -0.2, RADIUS);
check(
  'open diagonal move is free',
  Math.abs(free.x - 9.2) < 1e-9 && Math.abs(free.z - 6.8) < 1e-9 && !free.blockedX && !free.blockedZ,
  `x=${free.x.toFixed(3)} z=${free.z.toFixed(3)}`,
);

const corner = moveWithSliding(grid, 1.6, 1.6, -1, -1, RADIUS);
check(
  'corner keeps the radius free',
  corner.x >= 1 + RADIUS - 1e-6 && corner.z >= 1 + RADIUS - 1e-6 && corner.blockedX && corner.blockedZ,
  `x=${corner.x.toFixed(3)} z=${corner.z.toFixed(3)}`,
);

/* ------------------------- wall corners and props ------------------------- */

check('north wall faces the room', wallRunsAlongX(grid, 5, 0), 'tile (5,0)');
check('west wall is turned a quarter', !wallRunsAlongX(grid, 0, 5), 'tile (0,5)');
check('corner tile keeps the default run', wallRunsAlongX(grid, 0, 0), 'tile (0,0)');

// Props (barrels, crates) block movement but must never count as stone, because
// only real walls may pull the camera in.
const propGrid = createGrid(9, 9);
for (let row = 0; row < 9; row += 1) {
  for (let col = 0; col < 9; col += 1) {
    setTile(propGrid, col, row, TILE_FLOOR);
  }
}
setTile(propGrid, 4, 4, TILE_PROP);
check('props block the player', collides(propGrid, 4.5, 4.5, RADIUS), 'barrel at tile (4,4)');
check('props are no stone', !isStone(propGrid, 4, 4), 'tile (4,4)');

const failed = results.filter((entry) => !entry.passed);
for (const entry of results) {
  console.log(`${entry.passed ? 'OK  ' : 'FAIL'} ${entry.name} | ${entry.info}`);
}
console.log(`\n${results.length - failed.length}/${results.length} collision checks passed`);
if (failed.length > 0) {
  process.exitCode = 1;
}
