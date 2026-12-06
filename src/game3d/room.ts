/**
 * Dungeon Starter 3D - turns a procedural blueprint into a real room.
 *
 * The blueprint (`src/core/roomLayout.ts`) says which tiles are floor, where the
 * doorways sit and which props stand where. This module only converts that into
 * three.js meshes plus the collision grid:
 * - floor tiles as one InstancedMesh, stone as another (inner stone blocks simply
 *   become wall pieces, which is what makes pillars and cut corners work),
 * - doorway frames for both doorways, plus a closed leaf for a locked gate,
 * - a dark lid over the room (only shown in the 3D view) and a base plate.
 *
 * Every room of a floor is built in the same world area, so the scene only ever
 * holds the room the hero stands in.
 */
import {
  BoxGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { createGrid, setTile, TILE_DOOR, TILE_FLOOR, TILE_PROP, TILE_WALL, wallRunsAlongX } from '../core/grid';
import type { DungeonGrid, Point2 } from '../core/grid';
import { DOOR_WIDTH, isFloorCell, MAX_ROOM_COLS, MAX_ROOM_ROWS } from '../core/roomLayout';
import type { DoorSpan, RoomBlueprint } from '../core/roomLayout';
import type { ModelTemplate, RoomModels } from './kaykit';

export const WALL_HEIGHT = 2.9;
/**
 * Height of the stone inside a big carved corner (cross, l-shape, arena). Only
 * the rim carries a full wall, so a hall is not half filled with one grey block.
 */
const LEDGE_HEIGHT = 0.55;
/** World size of one grid tile: the floor tiles are scaled to exactly this. */
export const TILE_SIZE = 1;
/**
 * Walls fill their tile completely and overlap their neighbours by a hair, so
 * perpendicular walls meet without a seam - on every shape the generator makes.
 */
const WALL_OVERLAP = 0.02;
export const WALL_THICKNESS = TILE_SIZE + WALL_OVERLAP;

/** Rough centre of the biggest possible room - used to place sun and shadows. */
export const NOMINAL_ROOM_CENTER: Point2 = { x: MAX_ROOM_COLS / 2, z: MAX_ROOM_ROWS / 2 };

/** What a doorway does: none = solid wall, open = walk through, locked = gate. */
export type DoorwayState = 'none' | 'open' | 'locked';

export interface RoomOptions {
  readonly blueprint: RoomBlueprint;
  /** State of the north gate (the way deeper into the floor). */
  readonly northDoor: DoorwayState;
  /** State of the south doorway (the way back). */
  readonly southDoor: DoorwayState;
  /** Salt for the floor and wall tints. */
  readonly seed: number;
}

export interface RoomBuild {
  readonly group: Group;
  readonly grid: DungeonGrid;
  readonly blueprint: RoomBlueprint;
  /** Where the hero appears (world units). */
  readonly spawn: Point2;
  readonly roomCenter: Point2;
  /** Dark lid over the room: only shown in the 3D view (hides the void above). */
  readonly ceiling: Mesh;
  readonly floorTileCount: number;
  readonly wallTileCount: number;
  /** Doorways this room actually has (null when the side is a solid wall). */
  readonly northDoorway: DoorSpan | null;
  readonly southDoorway: DoorSpan | null;
  /** True once the north gate stands open. */
  readonly northDoorOpen: boolean;
  /** Unlocks the north gate: the tiles become floor, the leaf sinks away. */
  openNorthDoor(): void;
  /** Animates the sinking door leaf; call it once per frame. */
  update(dt: number): void;
  /** Frees the per-room instance buffers; shared templates stay untouched. */
  dispose(): void;
}

/**
 * These materials and geometries are created once and shared by every room.
 * Rooms are rebuilt on every transition, so a fresh copy per build would slowly
 * fill the GPU memory.
 */
const SLAB_MATERIAL = new MeshStandardMaterial({ color: 0x6b4324, roughness: 0.8, metalness: 0.04 });
const IRON_MATERIAL = new MeshStandardMaterial({ color: 0x2c2f36, roughness: 0.45, metalness: 0.75 });
const HANDLE_MATERIAL = new MeshStandardMaterial({ color: 0xc9a227, roughness: 0.35, metalness: 0.85 });
const SEAL_MATERIAL = new MeshStandardMaterial({
  color: 0x2a0d0d,
  emissive: 0xff3b30,
  emissiveIntensity: 0.55,
  transparent: true,
  opacity: 0.26,
  side: DoubleSide,
  depthWrite: false,
});
const CEILING_MATERIAL = new MeshStandardMaterial({
  color: 0x0d1117,
  roughness: 1,
  metalness: 0,
  side: DoubleSide,
});
const BASE_MATERIAL = new MeshStandardMaterial({ color: 0x0b0e13, roughness: 1, metalness: 0 });

const DOOR_LEAF_WIDTH = DOOR_WIDTH;
const SLAB_HEIGHT = WALL_HEIGHT - 0.85;
const SLAB_GEOMETRY = new BoxGeometry(DOOR_LEAF_WIDTH - 0.14, SLAB_HEIGHT, 0.16);
const BAND_GEOMETRY = new BoxGeometry(DOOR_LEAF_WIDTH - 0.08, 0.15, 0.22);
const HANDLE_GEOMETRY = new SphereGeometry(0.085, 12, 10);
const SEAL_GEOMETRY = new PlaneGeometry(DOOR_LEAF_WIDTH - 0.5, SLAB_HEIGHT - 0.5);
/** Large enough for the biggest room the generator makes. */
const CEILING_GEOMETRY = new PlaneGeometry(MAX_ROOM_COLS + 6, MAX_ROOM_ROWS + 6);
const BASE_GEOMETRY = new PlaneGeometry(MAX_ROOM_COLS + 16, MAX_ROOM_ROWS + 16);

/** Deterministic pseudo random value in [0, 1): a room always looks the same. */
function hash01(a: number, b: number, seed: number): number {
  let h = a * 374761393 + b * 668265263 + seed * 1442695041;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** True when a tile can be walked on (floor or a prop on the floor). */
function isWalkTile(grid: DungeonGrid, col: number, row: number): boolean {
  if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) {
    return false;
  }
  const tile = grid.tiles[row * grid.cols + col];
  return tile === TILE_FLOOR || tile === TILE_PROP;
}

/**
 * Stone tiles that can be reached from the outer ring through stone: the rock
 * mass the room was carved out of. Everything inside it that does not touch the
 * floor becomes a low ledge instead of a full height wall.
 */
function markOuterStone(grid: DungeonGrid, cols: number, rows: number): Uint8Array {
  const seen = new Uint8Array(cols * rows);
  const stack: number[] = [];

  const push = (col: number, row: number): void => {
    if (col < 0 || row < 0 || col >= cols || row >= rows) {
      return;
    }
    const index = row * cols + col;
    if (seen[index] === 1 || grid.tiles[index] !== TILE_WALL) {
      return;
    }
    seen[index] = 1;
    stack.push(index);
  };

  for (let col = 0; col < cols; col += 1) {
    push(col, 0);
    push(col, rows - 1);
  }
  for (let row = 0; row < rows; row += 1) {
    push(0, row);
    push(cols - 1, row);
  }
  while (stack.length > 0) {
    const current = stack.pop()!;
    const col = current % cols;
    const row = (current - col) / cols;
    push(col - 1, row);
    push(col + 1, row);
    push(col, row - 1);
    push(col, row + 1);
  }
  return seen;
}

/** Builds the collision grid from the blueprint plus the two door states. */
export function createRoomGrid(blueprint: RoomBlueprint, options: RoomOptions): DungeonGrid {
  const grid = createGrid(blueprint.cols, blueprint.rows);
  for (let row = 0; row < blueprint.rows; row += 1) {
    for (let col = 0; col < blueprint.cols; col += 1) {
      setTile(grid, col, row, isFloorCell(blueprint, col, row) ? TILE_FLOOR : TILE_WALL);
    }
  }

  const applyDoor = (span: DoorSpan | null, state: DoorwayState): void => {
    if (!span || state === 'none') {
      return;
    }
    for (let offset = 0; offset < DOOR_WIDTH; offset += 1) {
      setTile(grid, span.col + offset, span.row, state === 'locked' ? TILE_DOOR : TILE_FLOOR);
    }
  };
  applyDoor(findDoorway(blueprint, 'north'), options.northDoor);
  applyDoor(findDoorway(blueprint, 'south'), options.southDoor);
  return grid;
}

/** The doorway of one side, or null when the blueprint has none there. */
export function findDoorway(blueprint: RoomBlueprint, side: 'north' | 'south'): DoorSpan | null {
  return blueprint.doors.find((door) => door.side === side) ?? null;
}

/** Uniform X/Z scale for a tile so it covers exactly one world unit. */
function tileScale(template: ModelTemplate): Vector3 {
  return new Vector3(
    1 / Math.max(0.0001, template.size.x),
    1,
    1 / Math.max(0.0001, template.size.z),
  );
}

/** Y position that puts the top surface of a tile on y = 0. */
function tileTopOffset(template: ModelTemplate): number {
  return -(template.min.y + template.size.y);
}

/** Scale and Y position that grow a model from the floor to a target height. */
function uprightPlacement(
  template: ModelTemplate,
  width: number,
  height: number,
  depth: number,
): { scale: Vector3; y: number } {
  const scale = new Vector3(
    width / Math.max(0.0001, template.size.x),
    height / Math.max(0.0001, template.size.y),
    depth / Math.max(0.0001, template.size.z),
  );
  return { scale, y: -template.min.y * scale.y };
}

function instancedFromTemplate(
  template: ModelTemplate,
  count: number,
  castShadow: boolean,
  receiveShadow: boolean,
): InstancedMesh {
  const mesh = new InstancedMesh(template.geometry, template.material, Math.max(1, count));
  mesh.count = count;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  mesh.frustumCulled = false;
  return mesh;
}

/** Door leaf of a locked gate: wooden slab, iron bands, brass handle, seal. */
function buildDoorLeaf(center: Point2, facingSouth: boolean): Group {
  const group = new Group();
  group.name = 'closed-door';
  const side = facingSouth ? -1 : 1;

  const slab = new Mesh(SLAB_GEOMETRY, SLAB_MATERIAL);
  slab.position.set(center.x, SLAB_HEIGHT / 2 + 0.02, center.z);
  slab.castShadow = true;
  slab.receiveShadow = true;
  group.add(slab);

  for (const y of [0.55, SLAB_HEIGHT - 0.45]) {
    const band = new Mesh(BAND_GEOMETRY, IRON_MATERIAL);
    band.position.set(center.x, y, center.z);
    band.castShadow = true;
    group.add(band);
  }

  const handle = new Mesh(HANDLE_GEOMETRY, HANDLE_MATERIAL);
  handle.position.set(center.x + DOOR_LEAF_WIDTH / 2 - 0.42, 1.2, center.z + side * 0.13);
  handle.castShadow = true;
  group.add(handle);

  // A red seal on the inner face marks the gate as locked from across the room.
  const seal = new Mesh(SEAL_GEOMETRY, SEAL_MATERIAL);
  seal.position.set(center.x, SLAB_HEIGHT / 2 + 0.05, center.z + side * 0.1);
  group.add(seal);

  return group;
}

/** Builds every mesh of one room and returns the collision grid along with it. */
export function buildRoom(models: RoomModels, options: RoomOptions): RoomBuild {
  const blueprint = options.blueprint;
  const cols = blueprint.cols;
  const rows = blueprint.rows;
  const group = new Group();
  group.name = 'dungeon-room';
  const grid = createRoomGrid(blueprint, options);

  const matrix = new Matrix4();
  const position = new Vector3();
  const upright = new Quaternion();
  const tint = new Color();

  /* --------------------------------- floor -------------------------------- */

  const floorScale = tileScale(models.floor);
  const floorY = tileTopOffset(models.floor);
  const brokenScale = tileScale(models.floorBroken);
  const brokenY = tileTopOffset(models.floorBroken);

  const floorCells: { col: number; row: number }[] = [];
  const brokenCells: { col: number; row: number }[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (!isFloorCell(blueprint, col, row)) {
        continue;
      }
      if (hash01(col, row, options.seed + 7) < 0.09) {
        brokenCells.push({ col, row });
      } else {
        floorCells.push({ col, row });
      }
    }
  }

  const floorMesh = instancedFromTemplate(models.floor, floorCells.length, false, true);
  floorCells.forEach((cell, index) => {
    position.set(cell.col + 0.5, floorY, cell.row + 0.5);
    matrix.compose(position, upright, floorScale);
    floorMesh.setMatrixAt(index, matrix);
    // A soft checkerboard tint keeps every single tile readable.
    const light = (cell.col + cell.row) % 2 === 0 ? 1 : 0.82;
    const jitter = 0.94 + hash01(cell.col, cell.row, options.seed + 21) * 0.12;
    tint.setRGB(light * jitter, light * jitter, light * jitter);
    floorMesh.setColorAt(index, tint);
  });
  floorMesh.instanceMatrix.needsUpdate = true;
  if (floorMesh.instanceColor) {
    floorMesh.instanceColor.needsUpdate = true;
  }
  group.add(floorMesh);

  const brokenMesh = instancedFromTemplate(models.floorBroken, brokenCells.length, false, true);
  brokenCells.forEach((cell, index) => {
    position.set(cell.col + 0.5, brokenY, cell.row + 0.5);
    matrix.compose(position, upright, brokenScale);
    brokenMesh.setMatrixAt(index, matrix);
    const light = (cell.col + cell.row) % 2 === 0 ? 0.9 : 0.74;
    tint.setRGB(light, light, light);
    brokenMesh.setColorAt(index, tint);
  });
  brokenMesh.instanceMatrix.needsUpdate = true;
  if (brokenMesh.instanceColor) {
    brokenMesh.instanceColor.needsUpdate = true;
  }
  group.add(brokenMesh);

  /* --------------------------------- walls -------------------------------- */

  // Every stone tile of the grid becomes a wall piece - that includes the outer
  // ring, the inner pillars and the cut off corners of non rectangular shapes.
  const wallPlacement = uprightPlacement(models.wall, WALL_THICKNESS, WALL_HEIGHT, WALL_THICKNESS);
  const ledgePlacement = uprightPlacement(models.wall, WALL_THICKNESS, LEDGE_HEIGHT, WALL_THICKNESS);
  const outerStone = markOuterStone(grid, cols, rows);
  const wallCells: { col: number; row: number; alongX: boolean; ledge: boolean }[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (grid.tiles[row * grid.cols + col] !== TILE_WALL) {
        continue;
      }
      const touchesFloor =
        isWalkTile(grid, col - 1, row) ||
        isWalkTile(grid, col + 1, row) ||
        isWalkTile(grid, col, row - 1) ||
        isWalkTile(grid, col, row + 1);
      // Rock deep inside a carved corner is only drawn as a low ledge: a full
      // wall there would fill half of a big hall with one grey stone block.
      const ledge = !touchesFloor && outerStone[row * cols + col] === 1;
      // The piece faces the side the room is on, which keeps the corners flush.
      wallCells.push({ col, row, alongX: wallRunsAlongX(grid, col, row), ledge });
    }
  }

  const wallMesh = instancedFromTemplate(models.wall, wallCells.length, true, true);
  const turned = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
  wallCells.forEach((cell, index) => {
    const placement = cell.ledge ? ledgePlacement : wallPlacement;
    position.set(cell.col + 0.5, placement.y, cell.row + 0.5);
    matrix.compose(position, cell.alongX ? upright : turned, placement.scale);
    wallMesh.setMatrixAt(index, matrix);
    let shade = 0.9 + hash01(cell.col, cell.row, options.seed + 3) * 0.16;
    if (cell.ledge) {
      // Darker, so the low rock reads as the bottom of a cliff.
      shade *= 0.55;
    }
    tint.setRGB(shade, shade, shade);
    wallMesh.setColorAt(index, tint);
  });
  wallMesh.instanceMatrix.needsUpdate = true;
  if (wallMesh.instanceColor) {
    wallMesh.instanceColor.needsUpdate = true;
  }
  group.add(wallMesh);

  /* -------------------------------- doorways ------------------------------- */

  const northDoorway = findDoorway(blueprint, 'north');
  const southDoorway = findDoorway(blueprint, 'south');

  const addDoorwayFrame = (span: DoorSpan): void => {
    const placement = uprightPlacement(models.doorway, DOOR_WIDTH, WALL_HEIGHT, WALL_THICKNESS);
    const frame = new Mesh(models.doorway.geometry, models.doorway.material);
    frame.name = `doorway-frame-${span.side}`;
    frame.position.set(span.centerX, placement.y, span.row + 0.5);
    frame.scale.copy(placement.scale);
    frame.rotation.y = span.side === 'south' ? Math.PI : 0;
    frame.castShadow = true;
    frame.receiveShadow = true;
    group.add(frame);
  };

  // "open" means the way north is passable from the start. A locked gate opens
  // later, and a room without a north doorway (the boss hall) has no way north -
  // its exit is the portal instead.
  let northDoorOpen = northDoorway !== null && options.northDoor === 'open';
  let doorLeaf: Group | null = null;

  if (northDoorway && options.northDoor !== 'none') {
    addDoorwayFrame(northDoorway);
  }
  if (southDoorway && options.southDoor !== 'none') {
    addDoorwayFrame(southDoorway);
  }
  if (northDoorway && options.northDoor === 'locked') {
    doorLeaf = buildDoorLeaf({ x: northDoorway.centerX, z: northDoorway.row + 0.5 }, false);
    group.add(doorLeaf);
  }

  // A warm light just inside the north doorway marks the way deeper inside.
  if (northDoorway) {
    const doorwayLight = new PointLight(0xffb066, 4.5, 6, 2);
    doorwayLight.name = 'doorway-light';
    doorwayLight.position.set(northDoorway.centerX, 2.2, 1.7);
    group.add(doorwayLight);
  }

  /* -------------------------------- ceiling -------------------------------- */

  // The room has no roof mesh, so the 3D camera would look straight into the
  // black void above the walls. This dark lid sits just under the wall crown and
  // is only switched on in the 3D view (the iso overview looks in from above).
  const ceiling = new Mesh(CEILING_GEOMETRY, CEILING_MATERIAL);
  ceiling.name = 'room-ceiling';
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(cols / 2, WALL_HEIGHT - 0.02, rows / 2);
  ceiling.visible = false;
  ceiling.receiveShadow = false;
  ceiling.castShadow = false;
  group.add(ceiling);

  /* ---------------------------- dark base plate ---------------------------- */

  // A large dark plate under the room hides the void behind the walls.
  const base = new Mesh(BASE_GEOMETRY, BASE_MATERIAL);
  base.name = 'room-base';
  base.rotation.x = -Math.PI / 2;
  base.position.set(cols / 2, -0.62, rows / 2);
  group.add(base);

  /* --------------------------------- state --------------------------------- */

  const roomCenter: Point2 = { x: cols / 2, z: rows / 2 };

  const openNorthDoor = (): void => {
    if (northDoorOpen) {
      return;
    }
    northDoorOpen = true;
    if (!northDoorway || options.northDoor !== 'locked') {
      // Nothing to carve: the boss hall has a solid wall here.
      return;
    }
    for (let offset = 0; offset < DOOR_WIDTH; offset += 1) {
      setTile(grid, northDoorway.col + offset, northDoorway.row, TILE_FLOOR);
    }
  };

  const update = (dt: number): void => {
    if (!doorLeaf || !northDoorOpen) {
      return;
    }
    // The unlocked leaf sinks into the floor and disappears.
    doorLeaf.position.y = Math.max(-SLAB_HEIGHT - 0.6, doorLeaf.position.y - dt * 2.4);
    if (doorLeaf.position.y <= -SLAB_HEIGHT - 0.55) {
      doorLeaf.visible = false;
    }
  };

  /**
   * Only the instance buffers of this room are dropped. Geometry and material
   * belong to the shared templates and are reused by the next room.
   */
  const dispose = (): void => {
    group.traverse((child) => {
      const instanced = child as InstancedMesh;
      if (instanced.isInstancedMesh) {
        instanced.dispose();
      }
    });
  };

  return {
    group,
    grid,
    blueprint,
    spawn: blueprint.spawn,
    roomCenter,
    ceiling,
    floorTileCount: floorCells.length + brokenCells.length,
    wallTileCount: wallCells.length,
    northDoorway,
    southDoorway,
    get northDoorOpen() {
      return northDoorOpen;
    },
    openNorthDoor,
    update,
    dispose,
  };
}
