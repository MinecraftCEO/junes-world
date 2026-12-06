/**
 * Dungeon Starter 3D - room atmosphere.
 *
 * Pure set dressing without collision: blood stains and moss on the floor,
 * cobwebs in the ceiling corners and iron chains hanging out of the dark. Every
 * element is one InstancedMesh, so a whole room costs four draw calls - and the
 * layout is deterministic, because the blueprint itself is the seed.
 *
 * The ceiling is only visible in the 3D view, but the chains and webs hang below
 * it, so both camera modes see them.
 */
import {
  BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';
import type { Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../core/dungeon';
import { TILE_FLOOR, TILE_PROP, TILE_WALL } from '../core/grid';
import type { DungeonGrid } from '../core/grid';
import type { RoomBlueprint } from '../core/roomLayout';
import { WALL_HEIGHT } from './room';

export interface RoomAtmosphere {
  readonly group: Group;
  /** Frees the instance buffers; geometry and material are shared. */
  dispose(): void;
}

/** Dried blood on the stone. */
const BLOOD_MATERIAL = new MeshStandardMaterial({
  color: 0x37090b,
  roughness: 0.55,
  metalness: 0.05,
  transparent: true,
  opacity: 0.62,
  depthWrite: false,
});
/** Moss in the damp corners. */
const MOSS_MATERIAL = new MeshStandardMaterial({
  color: 0x27401f,
  roughness: 0.95,
  metalness: 0,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
});
/** Faint grey web threads. */
const WEB_MATERIAL = new MeshStandardMaterial({
  color: 0xaab4bd,
  roughness: 0.9,
  metalness: 0,
  transparent: true,
  opacity: 0.32,
  depthWrite: false,
  side: DoubleSide,
});
/** Old iron chains. */
const CHAIN_MATERIAL = new MeshStandardMaterial({
  color: 0x2b2e34,
  roughness: 0.45,
  metalness: 0.75,
});

/** Flat disc for stains and moss, lying on the floor. */
function createDiscGeometry(): BufferGeometry {
  const geometry = new CircleGeometry(0.5, 12);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

/** Pushes one thin ribbon (a quad in the floor plane) into a vertex list. */
function pushRibbon(
  positions: number[],
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  width: number,
): void {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const length = Math.hypot(dx, dz) || 1;
  const px = (-dz / length) * (width / 2);
  const pz = (dx / length) * (width / 2);
  positions.push(x0 + px, 0, z0 + pz, x0 - px, 0, z0 - pz, x1 + px, 0, z1 + pz);
  positions.push(x0 - px, 0, z0 - pz, x1 - px, 0, z1 - pz, x1 + px, 0, z1 + pz);
}

/**
 * Quarter cobweb: radial threads plus three arcs, all as thin ribbons. The fan
 * opens toward +X / +Z, so a corner only has to be turned into place.
 */
function createWebGeometry(): BufferGeometry {
  const positions: number[] = [];
  const rings = [0.34, 0.62, 0.92];
  const outer = rings[rings.length - 1]!;
  const spokes = 5;
  const span = Math.PI / 2;

  for (let spoke = 0; spoke < spokes; spoke += 1) {
    const angle = (spoke / (spokes - 1)) * span;
    pushRibbon(positions, 0, 0, Math.cos(angle) * outer, Math.sin(angle) * outer, 0.014);
  }
  for (const radius of rings) {
    const steps = 5;
    for (let step = 0; step < steps; step += 1) {
      const from = (step / steps) * span;
      const to = ((step + 1) / steps) * span;
      pushRibbon(
        positions,
        Math.cos(from) * radius,
        Math.sin(from) * radius,
        Math.cos(to) * radius,
        Math.sin(to) * radius,
        0.01,
      );
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** A hanging chain: alternating torus links, growing downward from the origin. */
function createChainGeometry(links: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let link = 0; link < links; link += 1) {
    const geometry = new TorusGeometry(0.052, 0.016, 5, 10);
    if (link % 2 === 1) {
      geometry.rotateY(Math.PI / 2);
    }
    geometry.translate(0, -link * 0.082, 0);
    parts.push(geometry);
  }
  const merged = mergeGeometries(parts, false) ?? parts[0]!;
  for (const part of parts) {
    if (part !== merged) {
      part.dispose();
    }
  }
  return merged;
}

const DISC_GEOMETRY = createDiscGeometry();
const WEB_GEOMETRY = createWebGeometry();
const CHAIN_GEOMETRY = createChainGeometry(14);

/* -------------------------------- placement ------------------------------- */

interface Instance {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly scale: number;
}

/** Builds one InstancedMesh from a list of placements (null when empty). */
function createInstances(
  name: string,
  geometry: BufferGeometry,
  material: Material,
  instances: readonly Instance[],
): InstancedMesh | null {
  if (instances.length === 0) {
    return null;
  }
  const mesh = new InstancedMesh(geometry, material, instances.length);
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  const matrix = new Matrix4();
  const position = new Vector3();
  const quaternion = new Quaternion();
  const scale = new Vector3();
  const up = new Vector3(0, 1, 0);
  instances.forEach((instance, index) => {
    position.set(instance.x, instance.y, instance.z);
    quaternion.setFromAxisAngle(up, instance.yaw);
    scale.setScalar(instance.scale);
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(index, matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/** Stable number from the blueprint, so a room always looks exactly the same. */
function blueprintSeed(blueprint: RoomBlueprint): number {
  let hash =
    (blueprint.cols * 73856093) ^ (blueprint.rows * 19349663) ^ (blueprint.kind.length * 83492791);
  for (let index = 0; index < blueprint.floor.length; index += 11) {
    hash = (Math.imul(hash, 31) + (blueprint.floor[index] ?? 0)) | 0;
  }
  return Math.abs(hash);
}

function clampCount(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Builds blood, moss, cobwebs and chains of one room. */
export function buildRoomAtmosphere(blueprint: RoomBlueprint, grid: DungeonGrid): RoomAtmosphere {
  const group = new Group();
  group.name = 'room-atmosphere';
  const rng = createRng(blueprintSeed(blueprint));
  const instanced: InstancedMesh[] = [];

  const isStone = (col: number, row: number): boolean => {
    if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) {
      return true;
    }
    return grid.tiles[row * grid.cols + col] === TILE_WALL;
  };

  /** Free floor the set dressing may use. */
  const floorCells: { col: number; row: number }[] = [];
  /** Floor cells that touch stone - the damp, dirty rim of the room. */
  const wallCells: { col: number; row: number }[] = [];
  /** Corners between two walls, with the direction into the room. */
  const cornerCells: { x: number; z: number; dcol: number; drow: number }[] = [];

  for (let row = 1; row < grid.rows - 1; row += 1) {
    for (let col = 1; col < grid.cols - 1; col += 1) {
      const tile = grid.tiles[row * grid.cols + col];
      if (tile !== TILE_FLOOR && tile !== TILE_PROP) {
        continue;
      }
      floorCells.push({ col, row });
      const north = isStone(col, row - 1);
      const south = isStone(col, row + 1);
      const west = isStone(col - 1, row);
      const east = isStone(col + 1, row);
      if (north || south || west || east) {
        wallCells.push({ col, row });
      }
      if (north && west) {
        cornerCells.push({ x: col, z: row, dcol: 1, drow: 1 });
      }
      if (north && east) {
        cornerCells.push({ x: col + 1, z: row, dcol: -1, drow: 1 });
      }
      if (south && west) {
        cornerCells.push({ x: col, z: row + 1, dcol: 1, drow: -1 });
      }
      if (south && east) {
        cornerCells.push({ x: col + 1, z: row + 1, dcol: -1, drow: -1 });
      }
    }
  }

  const floorArea = Math.max(1, (grid.cols - 2) * (grid.rows - 2));
  const pickCell = (
    cells: readonly { col: number; row: number }[],
    index: number,
  ): { col: number; row: number } | null => cells[index] ?? null;

  /* ------------------------------ blood stains ----------------------------- */

  const stainsWanted = clampCount(floorArea / 190, 2, 7);
  const stains: Instance[] = [];
  for (let index = 0; index < stainsWanted && floorCells.length > 0; index += 1) {
    const cell = pickCell(floorCells, Math.floor(rng() * floorCells.length));
    if (!cell) {
      break;
    }
    stains.push({
      x: cell.col + 0.5,
      z: cell.row + 0.5,
      y: 0.012,
      yaw: rng() * Math.PI * 2,
      scale: 0.55 + rng() * 0.85,
    });
  }

  /* ---------------------------------- moss --------------------------------- */

  const mossWanted = clampCount(floorArea / 150, 3, 10);
  const moss: Instance[] = [];
  const mossCells = wallCells.length > 0 ? wallCells : floorCells;
  for (let index = 0; index < mossWanted && mossCells.length > 0; index += 1) {
    const cell = pickCell(mossCells, Math.floor(rng() * mossCells.length));
    if (!cell) {
      break;
    }
    moss.push({
      x: cell.col + 0.5 + (rng() - 0.5) * 0.6,
      z: cell.row + 0.5 + (rng() - 0.5) * 0.6,
      y: 0.008,
      yaw: rng() * Math.PI * 2,
      scale: 0.7 + rng() * 1.1,
    });
  }

  /* -------------------------------- cobwebs -------------------------------- */

  const websWanted = clampCount(cornerCells.length * 0.5, 2, 8);
  const webs: Instance[] = [];
  for (let index = 0; index < websWanted && cornerCells.length > 0; index += 1) {
    const corner = cornerCells[Math.floor(rng() * cornerCells.length)];
    if (!corner) {
      break;
    }
    // The fan opens along +X / +Z, so the turn follows the corner direction.
    webs.push({
      x: corner.x,
      z: corner.z,
      y: WALL_HEIGHT - 0.55,
      yaw: Math.atan2(corner.dcol - corner.drow, corner.dcol + corner.drow),
      scale: 0.8 + rng() * 0.6,
    });
  }

  /* --------------------------------- chains -------------------------------- */

  const chainsWanted = clampCount(floorArea / 420, 1, 4);
  const chains: Instance[] = [];
  for (let index = 0; index < chainsWanted && floorCells.length > 0; index += 1) {
    const cell = pickCell(floorCells, Math.floor(rng() * floorCells.length));
    if (!cell) {
      break;
    }
    chains.push({
      x: cell.col + 0.5,
      z: cell.row + 0.5,
      y: WALL_HEIGHT - 0.1,
      yaw: rng() * Math.PI * 2,
      scale: 0.85 + rng() * 0.5,
    });
  }

  /* ---------------------------------- build -------------------------------- */

  const layers: readonly (readonly [string, BufferGeometry, Material, readonly Instance[]])[] = [
    ['blood-stain', DISC_GEOMETRY, BLOOD_MATERIAL, stains],
    ['moss-patch', DISC_GEOMETRY, MOSS_MATERIAL, moss],
    ['cobweb', WEB_GEOMETRY, WEB_MATERIAL, webs],
    ['chain', CHAIN_GEOMETRY, CHAIN_MATERIAL, chains],
  ];
  for (const [name, geometry, material, instances] of layers) {
    const mesh = createInstances(name, geometry, material, instances);
    if (mesh) {
      instanced.push(mesh);
      group.add(mesh);
    }
  }

  const dispose = (): void => {
    for (const mesh of instanced) {
      mesh.dispose();
    }
  };

  return { group, dispose };
}
