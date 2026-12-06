/**
 * Dungeon Starter 3D - room decoration.
 *
 * The procedural blueprint already decided *where* every prop stands, this
 * module only turns those placements into meshes:
 * - wall props (torches, banners) hang on a stone tile and look into the room,
 * - floor props (barrels, crates, chests, rubble) stand in the middle of a tile,
 * - solid props claim their tile in the collision grid (TILE_PROP), so the hero
 *   walks around them while the camera pull-in ignores them completely.
 */
import { Group, Mesh, PointLight, Vector3 } from 'three';
import { setTile, TILE_FLOOR, TILE_PROP } from '../core/grid';
import type { DungeonGrid } from '../core/grid';
import { FACING_DIRECTION } from '../core/roomLayout';
import type { DecorKind, RoomBlueprint } from '../core/roomLayout';
import type { ModelTemplate, PropModels } from './kaykit';
import { buildRoomAtmosphere } from './atmosphere';

export interface DecorBuild {
  readonly group: Group;
  readonly propCount: number;
  readonly lightCount: number;
  /** Tiles that became solid because a prop stands on them. */
  readonly solidTileCount: number;
  readonly fallbackCount: number;
  /** Frees the atmosphere buffers; the shared prop templates stay untouched. */
  dispose(): void;
}

/** Height, mount height and light flag of every decoration model. */
interface PropMetrics {
  /** World height the model is scaled to. */
  readonly height: number;
  /** World height of the lowest model point (0 = standing on the floor). */
  readonly bottom: number;
  /** True for props that carry their own warm light. */
  readonly light: boolean;
}

const METRICS: Readonly<Record<DecorKind, PropMetrics>> = {
  torch: { height: 0.95, bottom: 1.45, light: true },
  banner: { height: 2.1, bottom: 0.62, light: false },
  barrelLarge: { height: 0.95, bottom: 0, light: false },
  barrelSmall: { height: 0.8, bottom: 0, light: false },
  boxSmall: { height: 0.55, bottom: 0, light: false },
  crates: { height: 1.05, bottom: 0, light: false },
  chest: { height: 0.62, bottom: 0, light: false },
  coins: { height: 0.24, bottom: 0, light: false },
  rubble: { height: 0.55, bottom: 0, light: false },
  // Forged crypt furniture: the geometry is already built at this height, so it
  // lands at scale 1 and stands on the floor.
  sarcophagus: { height: 0.77, bottom: 0, light: false },
  pillarBroken: { height: 1.34, bottom: 0, light: false },
  brazier: { height: 0.87, bottom: 0, light: true },
  bonePile: { height: 0.25, bottom: 0, light: false },
  cage: { height: 2.1, bottom: 0, light: false },
};

/** Warm torch light; cheap, no shadows, one per torch. */
const TORCH_LIGHT_COLOR = 0xffb066;
const TORCH_LIGHT_INTENSITY = 6.5;
const TORCH_LIGHT_DISTANCE = 7.5;
const TORCH_LIGHT_DECAY = 2;

/** A fire bowl glows wider and more orange than a torch. */
const BRAZIER_LIGHT_COLOR = 0xff7d33;
const BRAZIER_LIGHT_INTENSITY = 5.5;
const BRAZIER_LIGHT_DISTANCE = 6.5;

/** Adds one shadowless point light that belongs to a prop. */
function addPropLight(
  group: Group,
  x: number,
  y: number,
  z: number,
  color: number,
  intensity: number,
  distance: number,
): void {
  const light = new PointLight(color, intensity, distance, TORCH_LIGHT_DECAY);
  light.name = 'prop-light';
  light.position.set(x, y, z);
  group.add(light);
}

interface Placement {
  readonly x: number;
  readonly z: number;
  readonly height: number;
  readonly bottom: number;
  readonly yaw: number;
}

/** Instantiates one prop template at its placement. */
function instantiate(template: ModelTemplate, placement: Placement): Mesh {
  const scale = placement.height / Math.max(0.0001, template.size.y);
  const mesh = new Mesh(template.geometry, template.material);
  mesh.name = 'room-prop';
  mesh.scale.setScalar(scale);
  mesh.position.set(placement.x, placement.bottom - template.min.y * scale, placement.z);
  mesh.rotation.y = placement.yaw;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Builds the decoration of one room into a group. */
export function buildRoomDecor(
  models: PropModels,
  grid: DungeonGrid,
  blueprint: RoomBlueprint,
): DecorBuild {
  const group = new Group();
  group.name = 'room-decor';
  const lightOffset = new Vector3();
  let lightCount = 0;
  let solidTileCount = 0;

  for (const prop of blueprint.wallProps) {
    const metrics = METRICS[prop.kind];
    const direction = FACING_DIRECTION[prop.facing];
    const x = prop.col + 0.5 + direction.x * 0.5;
    const z = prop.row + 0.5 + direction.z * 0.5;
    group.add(
      instantiate(models.templates[prop.kind], {
        x,
        z,
        height: metrics.height,
        bottom: metrics.bottom,
        yaw: Math.atan2(direction.x, direction.z),
      }),
    );

    if (metrics.light) {
      lightOffset.set(direction.x, 0, direction.z).multiplyScalar(0.5);
      addPropLight(
        group,
        x + lightOffset.x,
        metrics.bottom + 0.6,
        z + lightOffset.z,
        TORCH_LIGHT_COLOR,
        TORCH_LIGHT_INTENSITY,
        TORCH_LIGHT_DISTANCE,
      );
      lightCount += 1;
    }
  }

  for (const prop of blueprint.floorProps) {
    const metrics = METRICS[prop.kind];
    group.add(
      instantiate(models.templates[prop.kind], {
        x: prop.col + 0.5,
        z: prop.row + 0.5,
        height: metrics.height,
        bottom: metrics.bottom,
        yaw: prop.yaw,
      }),
    );

    // A fire bowl stands on the floor and lights the stone around it.
    if (metrics.light) {
      addPropLight(
        group,
        prop.col + 0.5,
        metrics.height + 0.25,
        prop.row + 0.5,
        BRAZIER_LIGHT_COLOR,
        BRAZIER_LIGHT_INTENSITY,
        BRAZIER_LIGHT_DISTANCE,
      );
      lightCount += 1;
    }

    if (!prop.solid) {
      continue;
    }
    if (grid.tiles[prop.row * grid.cols + prop.col] === TILE_FLOOR) {
      setTile(grid, prop.col, prop.row, TILE_PROP);
      solidTileCount += 1;
    }
  }

  // Blood, moss, cobwebs and chains: no collision, pure atmosphere.
  const atmosphere = buildRoomAtmosphere(blueprint, grid);
  group.add(atmosphere.group);

  return {
    group,
    propCount: blueprint.wallProps.length + blueprint.floorProps.length,
    lightCount,
    solidTileCount,
    fallbackCount: models.fallbackCount,
    dispose: atmosphere.dispose,
  };
}
