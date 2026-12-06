/**
 * Dungeon Starter 3D - KayKit asset loading.
 *
 * Only the free KayKit packs are used (dungeon tiles, adventurer, shared
 * animation rigs). Every model is optional: when a file is missing or broken the
 * caller receives a clean box fallback instead of an exception, so the scene
 * always renders.
 */
import { BoxGeometry, Cache, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { AnimationClip, BufferGeometry, Material, Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { AssetDecorKind, DecorKind } from '../core/roomLayout';
import { createForgedPropTemplates } from './dungeonProps';

/** Assets live in /public, so Vite serves them without hashing. */
const BASE = `${import.meta.env.BASE_URL}assets/kaykit`;

export const ROOM_ASSET_PATHS = {
  floor: `${BASE}/dungeon/floor_tile_small.gltf`,
  floorBroken: `${BASE}/dungeon/floor_tile_small_broken_A.gltf`,
  wall: `${BASE}/dungeon/wall.gltf`,
  doorway: `${BASE}/dungeon/wall_doorway.gltf`,
} as const;

export const UNIT_ASSET_PATHS = {
  knight: `${BASE}/units/Knight.glb`,
  /** The four KayKit skeleton monsters - the same rig family as the knight. */
  skeletonMinion: `${BASE}/units/Skeleton_Minion.glb`,
  skeletonRogue: `${BASE}/units/Skeleton_Rogue.glb`,
  skeletonWarrior: `${BASE}/units/Skeleton_Warrior.glb`,
  skeletonMage: `${BASE}/units/Skeleton_Mage.glb`,
  /** Shared Rig_Medium clips: idle, walk and run for every character. */
  idleClips: `${BASE}/units/Rig_Medium_General.glb`,
  movementClips: `${BASE}/units/Rig_Medium_MovementBasic.glb`,
  /** Combat set: melee swings, bow and magic casts, skeleton deaths. */
  meleeClips: `${BASE}/units/Rig_Medium_CombatMelee.glb`,
  rangedClips: `${BASE}/units/Rig_Medium_CombatRanged.glb`,
  specialClips: `${BASE}/units/Rig_Medium_Special.glb`,
} as const;

/** First clip whose name matches one of the wanted names (case insensitive). */
export function findClip(
  clips: readonly AnimationClip[],
  names: readonly string[],
): AnimationClip | null {
  for (const wanted of names) {
    const found = clips.find((clip) => clip.name.toLowerCase() === wanted.toLowerCase());
    if (found) {
      return found;
    }
  }
  return null;
}

/**
 * Decoration props that live in the dungeon files (all from the same KayKit set).
 * The crypt furniture the generator also places (coffins, columns, fire bowls,
 * bones, cages) is forged from geometry instead - see `dungeonProps.ts`.
 */
export const PROP_ASSET_PATHS: Readonly<Record<AssetDecorKind, string>> = {
  torch: `${BASE}/dungeon/torch_mounted.gltf`,
  banner: `${BASE}/dungeon/banner_patternA_red.gltf`,
  barrelLarge: `${BASE}/dungeon/barrel_large.gltf`,
  barrelSmall: `${BASE}/dungeon/barrel_small.gltf`,
  boxSmall: `${BASE}/dungeon/box_small.gltf`,
  crates: `${BASE}/dungeon/crates_stacked.gltf`,
  chest: `${BASE}/dungeon/chest.gltf`,
  rubble: `${BASE}/dungeon/rubble_half.gltf`,
  coins: `${BASE}/dungeon/coin_stack_medium.gltf`,
};

export type PropName = DecorKind;

export interface PropModels {
  /** One template per prop, every model optional (fallback box on failure). */
  readonly templates: Readonly<Record<PropName, ModelTemplate>>;
  /** Number of props that had to be replaced by a placeholder. */
  readonly fallbackCount: number;
}

/** One reusable mesh template taken from a glTF file. */
export interface ModelTemplate {
  readonly geometry: BufferGeometry;
  readonly material: Material;
  /** Bounding box size in model space. */
  readonly size: Vector3;
  /** Bounding box minimum in model space. */
  readonly min: Vector3;
  /** False when the real asset was replaced by a placeholder box. */
  readonly fromAsset: boolean;
}

export interface RoomModels {
  readonly floor: ModelTemplate;
  readonly floorBroken: ModelTemplate;
  readonly wall: ModelTemplate;
  readonly doorway: ModelTemplate;
  /** Number of models that had to be replaced by a placeholder. */
  readonly fallbackCount: number;
}

const loader = new GLTFLoader();
Cache.enabled = true;

/** Loads one glTF/GLB file, null on any error. */
export async function loadGltf(url: string): Promise<GLTF | null> {
  try {
    return await loader.loadAsync(url);
  } catch (error) {
    console.warn(`[DungeonStarter] Could not load "${url}", using a placeholder instead.`, error);
    return null;
  }
}

function findMesh(root: Object3D, preferredName?: string): Mesh | null {
  const meshes: Mesh[] = [];
  root.traverse((child) => {
    if (child instanceof Mesh) {
      meshes.push(child);
    }
  });
  if (meshes.length === 0) {
    return null;
  }
  if (!preferredName) {
    return meshes[0] ?? null;
  }

  // glTF exporters sometimes add suffixes, so fall back to a prefix match - but
  // never grab a door leaf (the starter room brings its own closed door).
  const exact = meshes.find((mesh) => mesh.name === preferredName);
  if (exact) {
    return exact;
  }
  const prefixed = meshes.find(
    (mesh) => mesh.name.startsWith(preferredName) && !mesh.name.toLowerCase().includes('door_'),
  );
  return prefixed ?? meshes[0] ?? null;
}

/** Wraps a baked geometry plus material into a template. */
function templateFromGeometry(geometry: BufferGeometry, material: Material): ModelTemplate | null {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box) {
    geometry.dispose();
    return null;
  }
  return {
    geometry,
    material,
    size: box.getSize(new Vector3()),
    min: box.min.clone(),
    fromAsset: true,
  };
}

/** Turns a loaded glTF scene into a template with baked transforms. */
function templateFromScene(gltf: GLTF, preferredName?: string): ModelTemplate | null {
  gltf.scene.updateMatrixWorld(true);
  const mesh = findMesh(gltf.scene, preferredName);
  if (!mesh) {
    return null;
  }
  const geometry = mesh.geometry.clone();
  geometry.applyMatrix4(mesh.matrixWorld);
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (!material) {
    geometry.dispose();
    return null;
  }
  return templateFromGeometry(geometry, material);
}

/**
 * Turns a prop glTF into one template and merges its parts (a chest is a body
 * plus a lid, for example). Merging only happens when every part shares one
 * material, which is always the case for the KayKit dungeon texture atlas.
 */
function templateFromSceneMerged(gltf: GLTF): ModelTemplate | null {
  gltf.scene.updateMatrixWorld(true);
  const meshes: Mesh[] = [];
  gltf.scene.traverse((child) => {
    if (child instanceof Mesh) {
      meshes.push(child);
    }
  });
  const first = meshes[0];
  if (!first) {
    return null;
  }
  const materialOf = (mesh: Mesh): Material | undefined =>
    Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const material = materialOf(first);
  if (!material) {
    return null;
  }
  if (meshes.some((mesh) => materialOf(mesh) !== material)) {
    return null;
  }

  const parts: BufferGeometry[] = [];
  for (const mesh of meshes) {
    const geometry = mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrixWorld);
    parts.push(geometry);
  }
  if (parts.length === 1) {
    return templateFromGeometry(parts[0]!, material);
  }

  const merged = mergeGeometries(parts, false);
  for (const part of parts) {
    part.dispose();
  }
  if (!merged) {
    console.warn('[DungeonStarter] Could not merge a prop model, using its first part.');
    const single = meshes[0]!.geometry.clone();
    single.applyMatrix4(meshes[0]!.matrixWorld);
    return templateFromGeometry(single, material);
  }
  return templateFromGeometry(merged, material);
}

/** Unit box placeholder used whenever an asset is unavailable. */
export function placeholderTemplate(color: number): ModelTemplate {
  return {
    geometry: new BoxGeometry(1, 1, 1),
    material: new MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05 }),
    size: new Vector3(1, 1, 1),
    min: new Vector3(-0.5, -0.5, -0.5),
    fromAsset: false,
  };
}

async function loadTemplate(
  url: string,
  meshName: string | undefined,
  fallbackColor: number,
): Promise<ModelTemplate> {
  const gltf = await loadGltf(url);
  if (!gltf) {
    return placeholderTemplate(fallbackColor);
  }
  const template = templateFromScene(gltf, meshName);
  if (template) {
    return template;
  }
  console.warn(`[DungeonStarter] "${url}" holds no usable mesh, using a placeholder instead.`);
  return placeholderTemplate(fallbackColor);
}

/**
 * Loads the four room pieces. The doorway file also contains the open door leaf;
 * only the frame is used, because the starter room has its own closed door.
 */
export async function loadRoomModels(): Promise<RoomModels> {
  const [floor, floorBroken, wall, doorway] = await Promise.all([
    loadTemplate(ROOM_ASSET_PATHS.floor, undefined, 0x6b6350),
    loadTemplate(ROOM_ASSET_PATHS.floorBroken, undefined, 0x5d5646),
    loadTemplate(ROOM_ASSET_PATHS.wall, undefined, 0x3a3a40),
    loadTemplate(ROOM_ASSET_PATHS.doorway, 'wall_doorway', 0x4a4036),
  ]);

  const fallbackCount = [floor, floorBroken, wall, doorway].filter((m) => !m.fromAsset).length;

  return { floor, floorBroken, wall, doorway, fallbackCount };
}

/** Loads one prop; multi part models are merged into a single template. */
async function loadPropTemplate(url: string, name: string, fallbackColor: number): Promise<ModelTemplate> {
  const gltf = await loadGltf(url);
  if (!gltf) {
    return placeholderTemplate(fallbackColor);
  }
  const template = templateFromSceneMerged(gltf) ?? templateFromScene(gltf, name);
  if (template) {
    return template;
  }
  console.warn(`[DungeonStarter] "${url}" holds no usable mesh, using a placeholder instead.`);
  return placeholderTemplate(fallbackColor);
}

/** Loads every decoration prop of the starter room in parallel. */
export async function loadPropModels(): Promise<PropModels> {
  const names = Object.keys(PROP_ASSET_PATHS) as AssetDecorKind[];
  const loaded = await Promise.all(
    names.map(async (name) => {
      const template = await loadPropTemplate(PROP_ASSET_PATHS[name], name, 0x6f5a3c);
      return [name, template] as const;
    }),
  );
  // Crypt furniture is forged from raw geometry, so it can never be a fallback.
  const templates = {
    ...createForgedPropTemplates(),
    ...(Object.fromEntries(loaded) as Record<AssetDecorKind, ModelTemplate>),
  } as Record<PropName, ModelTemplate>;
  const fallbackCount = loaded.filter(([, template]) => !template.fromAsset).length;
  return { templates, fallbackCount };
}

