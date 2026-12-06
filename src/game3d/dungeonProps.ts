/**
 * Dungeon Starter 3D - crypt furniture forged from raw geometry.
 *
 * The free dungeon pack only ships barrels, crates and rubble, so a big hall read
 * like a warehouse. These five props are built from boxes, cylinders, spheres and
 * tori instead: a stone coffin, a broken column, a fire bowl, a pile of bones and
 * a hanging cage. No model file, no image, no base64 - just geometry, exactly like
 * the door leaf in `room.ts`.
 *
 * Every template is built once at load time and then shared by every room, so a
 * room change only throws the meshes away (see `decor.ts`).
 */
import {
  BoxGeometry,
  CylinderGeometry,
  Euler,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ForgedDecorKind } from '../core/roomLayout';
import type { ModelTemplate } from './kaykit';

/** Pale tomb stone: coffins and columns. */
const STONE_MATERIAL = new MeshStandardMaterial({ color: 0x6b6761, roughness: 0.93, metalness: 0.03 });
/** Blackened iron: cages and the fire bowl itself. */
const IRON_MATERIAL = new MeshStandardMaterial({ color: 0x34373e, roughness: 0.48, metalness: 0.72 });
/** Old bones. */
const BONE_MATERIAL = new MeshStandardMaterial({ color: 0xd4c9ae, roughness: 0.88, metalness: 0.02 });
/** Iron with a dull inner glow, so a fire bowl still reads as lit from up close. */
const EMBER_MATERIAL = new MeshStandardMaterial({
  color: 0x3a2c22,
  roughness: 0.7,
  metalness: 0.5,
  emissive: 0xff6a1e,
  emissiveIntensity: 0.4,
});

/** Stamps one primitive into the local space of a prop. */
type AddPart = (
  geometry: BufferGeometry,
  x: number,
  y: number,
  z: number,
  rotation?: readonly [number, number, number],
) => void;

const scratchEuler = new Euler();
const scratchQuaternion = new Quaternion();
const scratchPosition = new Vector3();
const scratchMatrix = new Matrix4();
const UNIT_SCALE = new Vector3(1, 1, 1);

/** Builds the `add` helper of one prop (all parts share the prop material). */
function forge(parts: BufferGeometry[]): AddPart {
  return (geometry, x, y, z, rotation = [0, 0, 0]) => {
    scratchEuler.set(rotation[0], rotation[1], rotation[2], 'YXZ');
    scratchQuaternion.setFromEuler(scratchEuler);
    scratchPosition.set(x, y, z);
    scratchMatrix.compose(scratchPosition, scratchQuaternion, UNIT_SCALE);
    geometry.applyMatrix4(scratchMatrix);
    parts.push(geometry);
  };
}

/** Merges the parts into one template; null when the merge fails. */
function template(parts: BufferGeometry[], material: Material): ModelTemplate | null {
  const merged = parts.length === 1 ? parts[0]! : mergeGeometries(parts, false);
  if (parts.length > 1) {
    for (const part of parts) {
      if (part !== merged) {
        part.dispose();
      }
    }
  }
  if (!merged) {
    console.warn('[DungeonStarter] Could not merge a forged prop, using a plain block.');
    return null;
  }
  merged.computeBoundingBox();
  const box = merged.boundingBox;
  if (!box) {
    merged.dispose();
    return null;
  }
  return {
    geometry: merged,
    material,
    size: box.getSize(new Vector3()),
    min: box.min.clone(),
    // The forged geometry *is* the model, so it never counts as a placeholder.
    fromAsset: true,
  };
}

/** Plain block fallback - only used when a merge fails. */
function blockTemplate(material: Material): ModelTemplate {
  return {
    geometry: new BoxGeometry(1, 1, 1),
    material,
    size: new Vector3(1, 1, 1),
    min: new Vector3(-0.5, -0.5, -0.5),
    fromAsset: true,
  };
}

/* --------------------------------- models --------------------------------- */

/** Stone coffin: plinth, body, lid and ridge. 0.98 x 1.32 tiles, 0.77 high. */
function forgeSarcophagus(add: AddPart): void {
  add(new BoxGeometry(0.98, 0.14, 1.32), 0, 0.07, 0);
  add(new BoxGeometry(0.84, 0.42, 1.14), 0, 0.35, 0);
  add(new BoxGeometry(0.94, 0.12, 1.26), 0, 0.62, 0);
  add(new BoxGeometry(0.42, 0.09, 0.96), 0, 0.72, 0);
}

/** Broken column: plinth, snapped shaft, slanted crown and fallen chunks. 1.34 high. */
function forgePillar(add: AddPart): void {
  add(new BoxGeometry(0.78, 0.16, 0.78), 0, 0.08, 0);
  add(new CylinderGeometry(0.26, 0.32, 1.02, 10), 0, 0.67, 0);
  add(new CylinderGeometry(0.3, 0.24, 0.16, 10), 0.02, 1.26, 0, [0.16, 0, 0.1]);
  add(new BoxGeometry(0.34, 0.16, 0.28), 0.33, 0.08, -0.34, [0, 0.7, 0.12]);
  add(new BoxGeometry(0.22, 0.11, 0.24), -0.3, 0.055, 0.3, [0, -0.5, 0]);
}

/** Fire bowl on a short stand with glowing coals. 0.87 high, carries a light. */
function forgeBrazier(add: AddPart): void {
  add(new CylinderGeometry(0.3, 0.34, 0.07, 12), 0, 0.035, 0);
  add(new CylinderGeometry(0.055, 0.09, 0.36, 8), 0, 0.25, 0);
  add(new CylinderGeometry(0.36, 0.17, 0.3, 12), 0, 0.53, 0);
  add(new CylinderGeometry(0.3, 0.26, 0.12, 12), 0, 0.7, 0);
  add(new SphereGeometry(0.075, 8, 6), 0.16, 0.79, 0.1);
  add(new SphereGeometry(0.06, 8, 6), -0.14, 0.77, -0.12);
  add(new SphereGeometry(0.05, 8, 6), 0.02, 0.83, 0.18);
}

/** A heap of long bones plus two skulls. 0.25 high, walkable. */
function forgeBones(add: AddPart): void {
  add(new BoxGeometry(0.52, 0.07, 0.09), 0, 0.05, 0, [0, 0.4, 0]);
  add(new BoxGeometry(0.46, 0.06, 0.08), 0.06, 0.05, 0.12, [0, -0.7, 0]);
  add(new BoxGeometry(0.4, 0.06, 0.08), -0.1, 0.11, -0.04, [0, 1.1, 0]);
  add(new SphereGeometry(0.12, 10, 8), 0.16, 0.13, -0.16);
  add(new BoxGeometry(0.14, 0.08, 0.1), 0.16, 0.055, -0.27);
  add(new SphereGeometry(0.07, 8, 6), -0.2, 0.07, 0.2);
}

/** Gibbet cage: floor plate, six bars, two rings and a hook. 2.1 high. */
function forgeCage(add: AddPart): void {
  add(new CylinderGeometry(0.42, 0.46, 0.08, 12), 0, 0.04, 0);
  add(new CylinderGeometry(0.44, 0.3, 0.14, 12), 0, 1.83, 0);
  for (let bar = 0; bar < 6; bar += 1) {
    const angle = (bar / 6) * Math.PI * 2;
    add(
      new CylinderGeometry(0.028, 0.028, 1.72, 6),
      Math.cos(angle) * 0.36,
      0.9,
      Math.sin(angle) * 0.36,
    );
  }
  add(new TorusGeometry(0.38, 0.026, 6, 16), 0, 0.5, 0, [Math.PI / 2, 0, 0]);
  add(new TorusGeometry(0.38, 0.026, 6, 16), 0, 1.45, 0, [Math.PI / 2, 0, 0]);
  add(new CylinderGeometry(0.024, 0.024, 0.12, 6), 0, 1.96, 0);
  add(new TorusGeometry(0.08, 0.024, 6, 12), 0, 2.02, 0, [0, Math.PI / 2, 0]);
}

interface ForgedSpec {
  readonly material: Material;
  readonly build: (add: AddPart) => void;
}

const FORGED_SPECS: Readonly<Record<ForgedDecorKind, ForgedSpec>> = {
  sarcophagus: { material: STONE_MATERIAL, build: forgeSarcophagus },
  pillarBroken: { material: STONE_MATERIAL, build: forgePillar },
  brazier: { material: EMBER_MATERIAL, build: forgeBrazier },
  bonePile: { material: BONE_MATERIAL, build: forgeBones },
  cage: { material: IRON_MATERIAL, build: forgeCage },
};

/** Builds one template per forged prop (called once by `loadPropModels`). */
export function createForgedPropTemplates(): Record<ForgedDecorKind, ModelTemplate> {
  const names = Object.keys(FORGED_SPECS) as ForgedDecorKind[];
  const entries = names.map((name) => {
    const spec = FORGED_SPECS[name];
    const parts: BufferGeometry[] = [];
    spec.build(forge(parts));
    const built = template(parts, spec.material);
    return [name, built ?? blockTemplate(spec.material)] as const;
  });
  return Object.fromEntries(entries) as Record<ForgedDecorKind, ModelTemplate>;
}
