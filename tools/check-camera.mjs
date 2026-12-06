/**
 * Headless camera check for the orbited 3D view.
 *
 * It rebuilds the pure helpers from src/core/input.ts and src/game3d/camera.ts
 * (bundled to tmp/*.mjs by `npm run check`) and proves the World of Warcraft
 * style rules: "W" always walks away from the camera, "D" always walks to the
 * right of the screen, the Q / E keys turn the camera the expected way, and the
 * invisible ceiling keeps the camera inside the dungeon.
 */
import {
  cameraHeightRange,
  clampCameraHeight,
  CEILING_MARGIN,
  pullInCamera,
} from '../tmp/camera.mjs';
import { createGrid, setTile, TILE_FLOOR, TILE_PROP, TILE_WALL } from '../tmp/grid.mjs';
import { cameraTurnRate, rotateMoveVector } from '../tmp/input.mjs';

const results = [];
const check = (name, passed, info) => results.push({ name, passed, info });

const near = (a, b) => Math.abs(a - b) < 1e-9;
const QUARTER = Math.PI / 2;
const FORWARD = { x: 0, z: -1 };
const RIGHT = { x: 1, z: 0 };

// yaw 0 = camera behind the hero, looking north (-Z): nothing changes.
const neutral = rotateMoveVector(FORWARD, 0);
check('yaw 0 keeps W pointing north', near(neutral.x, 0) && near(neutral.z, -1), `x=${neutral.x} z=${neutral.z}`);

const neutralRight = rotateMoveVector(RIGHT, 0);
check('yaw 0 keeps D pointing east', near(neutralRight.x, 1) && near(neutralRight.z, 0), `x=${neutralRight.x} z=${neutralRight.z}`);

// yaw -90 deg puts the camera to the west: W now walks east.
const turnedRight = rotateMoveVector(FORWARD, -QUARTER);
check('yaw -90 deg turns W to the east', near(turnedRight.x, 1) && near(turnedRight.z, 0), `x=${turnedRight.x} z=${turnedRight.z}`);

const strafeRight = rotateMoveVector(RIGHT, -QUARTER);
check('yaw -90 deg turns D to the south', near(strafeRight.x, 0) && near(strafeRight.z, 1), `x=${strafeRight.x} z=${strafeRight.z}`);

// yaw +90 deg puts the camera to the east: W now walks west.
const turnedLeft = rotateMoveVector(FORWARD, QUARTER);
check('yaw +90 deg turns W to the west', near(turnedLeft.x, -1) && near(turnedLeft.z, 0), `x=${turnedLeft.x} z=${turnedLeft.z}`);

// A half turn faces the other way.
const backwards = rotateMoveVector(FORWARD, Math.PI);
check('yaw 180 deg turns W to the south', near(backwards.x, 0) && near(backwards.z, 1), `x=${backwards.x} z=${backwards.z}`);

// A turned diagonal keeps its speed (no fast diagonals while looking around).
const diagonal = rotateMoveVector({ x: 0.6, z: -0.8 }, 0.7);
check(
  'turned move keeps its length',
  near(Math.hypot(diagonal.x, diagonal.z), 1),
  `length=${Math.hypot(diagonal.x, diagonal.z).toFixed(6)}`,
);

// Turning back cancels the turn.
const roundTrip = rotateMoveVector(rotateMoveVector(FORWARD, -1.1), 1.1);
check(
  'turning back returns the original direction',
  near(roundTrip.x, 0) && near(roundTrip.z, -1),
  `x=${roundTrip.x} z=${roundTrip.z}`,
);

check('Q turns the camera left', cameraTurnRate(new Set(['q'])) === 1, 'rate=+1');
check('E turns the camera right', cameraTurnRate(new Set(['e'])) === -1, 'rate=-1');
check('Q + E cancel out', cameraTurnRate(new Set(['q', 'e'])) === 0, 'rate=0');
check('walking keys do not turn the camera', cameraTurnRate(new Set(['w', 'a'])) === 0, 'rate=0');

// Invisible ceiling: the 3D camera may never rise over the wall crown.
const WALL_HEIGHT = 2.9;
const MIN_HEIGHT = 0.42;
const range = cameraHeightRange(WALL_HEIGHT, MIN_HEIGHT);
check(
  'ceiling sits below the wall crown',
  near(range.max, WALL_HEIGHT - CEILING_MARGIN) && range.max < WALL_HEIGHT,
  `ceiling=${range.max.toFixed(2)} wallTop=${WALL_HEIGHT}`,
);
check('floor is the lowest camera height', near(range.min, MIN_HEIGHT), `floor=${range.min}`);
check(
  'high orbit is stopped at the ceiling',
  near(clampCameraHeight(7.5, range), range.max),
  `y 7.50 -> ${clampCameraHeight(7.5, range).toFixed(2)}`,
);
check(
  'low orbit is stopped above the floor',
  near(clampCameraHeight(-1.4, range), range.min),
  `y -1.40 -> ${clampCameraHeight(-1.4, range).toFixed(2)}`,
);
check('normal height stays untouched', near(clampCameraHeight(1.7, range), 1.7), 'y 1.70 -> 1.70');

// The pull-in may only react to walls: a barrel between camera and hero must
// not yank the camera forward.
const boomGrid = createGrid(9, 9);
for (let row = 0; row < 9; row += 1) {
  for (let col = 0; col < 9; col += 1) {
    setTile(boomGrid, col, row, TILE_FLOOR);
  }
}
const boomFocus = { x: 4.5, y: 1.45, z: 4.5 };
const boomEnd = { x: 4.5, y: 2.2, z: 7.5 };
setTile(boomGrid, 4, 6, TILE_PROP);
const overProp = pullInCamera(boomGrid, boomFocus, boomEnd, WALL_HEIGHT);
check(
  'a prop does not pull the camera in',
  !overProp.blocked && near(overProp.factor, 1),
  `factor=${overProp.factor.toFixed(2)}`,
);
setTile(boomGrid, 4, 6, TILE_WALL);
const overWall = pullInCamera(boomGrid, boomFocus, boomEnd, WALL_HEIGHT);
check(
  'a wall pulls the camera in',
  overWall.blocked && overWall.factor < 0.9,
  `factor=${overWall.factor.toFixed(2)}`,
);

const failed = results.filter((entry) => !entry.passed);
for (const entry of results) {
  console.log(`${entry.passed ? 'OK  ' : 'FAIL'} ${entry.name} | ${entry.info}`);
}
console.log(`\n${results.length - failed.length}/${results.length} camera checks passed`);
if (failed.length > 0) {
  process.exitCode = 1;
}
