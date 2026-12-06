/**
 * Dungeon Starter 3D - combat effects.
 *
 * Two building blocks, both pooled and asset free:
 * - **geometry** (flat rings, crescents, small spheres, ray tubes) for shapes
 *   with a real silhouette,
 * - **soft sprites** baked at runtime (`src/game3d/fxTextures.ts`: glow, smoke,
 *   star) for everything that has to look like light, dust or a flash.
 *
 * What a cast looks like comes from the skill data itself
 * (`SkillDefinition.fx` + `fxColor`), so a blade swing, an arrow volley, a frost
 * ray and a hex never share a picture:
 *
 * - `slash`: a crescent sweeps in front of the hero, a flash sits on the warden,
 * - `shot`: a glowing bolt flies from the hero to every target,
 * - `slam`: a shock ring runs over the floor while dust puffs climb up,
 * - `beam`: a ray connects the hero with every target,
 * - `heal`: light motes climb out of the floor around the hero,
 * - `shield`: a bubble pops up around the hero, ringed by light,
 * - `dash`: after images and a light trail stay behind along the dash,
 * - `hex`: dark smoke crawls out of the ground,
 * - `nova`: a shell bursts around the hero (the ultimate).
 *
 * Everything is pooled: meshes, materials and textures exist once, a spawn only
 * re-colours, re-scales and re-aims a free slot. A frame without effects costs
 * one loop over a couple of hundred invisible objects.
 */
import {
  AdditiveBlending,
  CylinderGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import type { BufferGeometry, Scene, Texture } from 'three';
import type { CastExtra, SkillFx } from '../core/skills';
import { fxTextures } from './fxTextures';

/** Colours of the effects that no skill triggers (gate, aura, hits). */
export const FX_COLORS = {
  /** Violet ring when a gate gives way. */
  gate: 0xb07bff,
  /** The breathing ring under an auto fighting hero. */
  auto: 0xff5f52,
  /** Non lethal hit flash on a warden. */
  hit: 0xffe0b8,
  /** Kill flash and the ring a dead warden leaves behind. */
  kill: 0xff7a5c,
  /** Dust of a slam - not a light, so a warm stone grey. */
  dust: 0xbaa88f,
} as const;

/** One cast: what, where, how far and which spots it lands on. */
export interface CastEffect {
  /** Shape family of the skill (see `src/core/skills.ts`). */
  readonly fx: SkillFx;
  /** Colour of the skill (`SkillDefinition.fxColor`). */
  readonly color: number;
  /** Hero spot, the effect starts here. */
  readonly x: number;
  readonly z: number;
  /** Hero facing in radians (0 = looking towards +Z). */
  readonly facing: number;
  /** Reach of the cast in world units - sizes the shape. */
  readonly size: number;
  /** Spots the cast lands on: the wardens it hit, or the dash path. */
  readonly targets: readonly { readonly x: number; readonly z: number }[];
  /** Signature ingredient of this skill on top of the shape (optional). */
  readonly extra?: CastExtra;
}

export interface Effects {
  /** Live effect objects (0 when nothing is happening). */
  readonly activeCount: number;
  /** Plain ring on the floor (a gate opening - no skill behind it). */
  ring(color: number, x: number, z: number, size: number): void;
  /** Plays the effect family of one cast. */
  cast(effect: CastEffect): void;
  /** Flash on a warden that just lost health (a kill flashes bigger). */
  spark(x: number, z: number, killed: boolean): void;
  /** Call once per frame: animates every effect and moves the auto fight aura. */
  update(dt: number, hero: { x: number; z: number }, autoFight: boolean): void;
  /** Removes the effect objects from the scene (their materials go with them). */
  dispose(): void;
}

/** Height of the hero chest: bolts start and rays leave there. */
const CHEST_HEIGHT = 1.05;
/** Height a hit flash sits on a warden. */
const HIT_HEIGHT = 0.95;
/** Everything that lies on the floor hovers a hair above it (no z-fighting). */
const FLOOR_HEIGHT = 0.05;
const TAU = Math.PI * 2;

/** Flat ring (grows outward) - bursts, shock waves, after images. */
const RING_GEOMETRY = new RingGeometry(0.74, 1, 40);
/** Open ring, apex at the top: the crescent of a swing. */
const ARC_GEOMETRY = new RingGeometry(0.58, 1, 26, 1, Math.PI / 2 - 1.05, 2.1);
/** Small sphere - the core of a bubble or a nova shell. */
const ORB_GEOMETRY = new SphereGeometry(1, 12, 10);
/** Tapered tube: wide where the hero stands, thin where the ray lands. */
const RAY_GEOMETRY = new CylinderGeometry(0.07, 0.42, 1, 8, 1, true);
const UP = new Vector3(0, 1, 0);

const RING_POOL = 26;
const ARC_POOL = 10;
const CORE_POOL = 20;
const GLOW_POOL = 72;
const PUFF_POOL = 40;
const STAR_POOL = 16;
const RAY_POOL = 16;

/** How a slot moves while it lives. */
type AnimKind = 'grow' | 'travel' | 'rise' | 'sweep' | 'ray' | 'pop' | 'turn' | 'sink' | 'still';

/** The animations a mote can be spawned with. */
type MoteAnim = 'travel' | 'rise' | 'pop' | 'still' | 'sink';

/** Motes are the small stuff: a hard core, a soft glow or a smoke puff. */
type Mote = 'core' | 'glow' | 'puff';

interface Slot {
  /** A mesh for a real silhouette, a sprite for anything light or smoke. */
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial> | Sprite;
  readonly material: MeshBasicMaterial | SpriteMaterial;
  active: boolean;
  anim: AnimKind;
  age: number;
  life: number;
  /** World start and end of the motion. */
  readonly from: Vector3;
  readonly to: Vector3;
  /** Sideways drift of rising effects. */
  readonly drift: Vector3;
  /** Scale at spawn and at the end of the life. */
  startScale: number;
  endScale: number;
  /** Opacity at spawn (fades out from there). */
  alpha: number;
  /** Start angle of a swing, and the phase offset of a wobbling mote. */
  spin: number;
  /** Radians a swing travels over its life. */
  swing: number;
  /** Sprite squash: 0.35 turns a star into a splinter, 1 keeps it round. */
  squash: number;
}

type Pose = 'flat' | 'upright';

function newSlot(
  mesh: Mesh<BufferGeometry, MeshBasicMaterial> | Sprite,
  material: MeshBasicMaterial | SpriteMaterial,
): Slot {
  mesh.visible = false;
  mesh.frustumCulled = false;
  return {
    mesh,
    material,
    active: false,
    anim: 'grow',
    age: 0,
    life: 1,
    from: new Vector3(),
    to: new Vector3(),
    drift: new Vector3(),
    startScale: 1,
    endScale: 1,
    alpha: 1,
    spin: 0,
    swing: 0,
    squash: 1,
  };
}

function createMeshSlot(
  scene: Scene,
  geometry: BufferGeometry,
  name: string,
  pose: Pose,
): Slot {
  const material = new MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  if (pose === 'flat') {
    mesh.rotation.x = -Math.PI / 2;
  }
  scene.add(mesh);
  return newSlot(mesh, material);
}

function createSpriteSlot(scene: Scene, texture: Texture, name: string): Slot {
  const material = new SpriteMaterial({
    map: texture,
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: AdditiveBlending,
    fog: false,
  });
  const sprite = new Sprite(material);
  sprite.name = name;
  scene.add(sprite);
  return newSlot(sprite, material);
}

/** A free slot, or the oldest one when the pool is full (a cast always shows). */
function take(pool: readonly Slot[]): Slot {
  const free = pool.find((slot) => !slot.active);
  const slot = free ?? pool.reduce((oldest, entry) => (entry.age >= oldest.age ? entry : oldest));
  slot.active = true;
  slot.age = 0;
  slot.mesh.visible = true;
  return slot;
}

export function createEffects(scene: Scene): Effects {
  const textures = fxTextures();

  // Shapes with a silhouette.
  const rings = Array.from({ length: RING_POOL }, () =>
    createMeshSlot(scene, RING_GEOMETRY, 'fx-ring', 'flat'),
  );
  const arcs = Array.from({ length: ARC_POOL }, () =>
    createMeshSlot(scene, ARC_GEOMETRY, 'fx-arc', 'upright'),
  );
  const cores = Array.from({ length: CORE_POOL }, () =>
    createMeshSlot(scene, ORB_GEOMETRY, 'fx-core', 'upright'),
  );
  const rays = Array.from({ length: RAY_POOL }, () =>
    createMeshSlot(scene, RAY_GEOMETRY, 'fx-ray', 'upright'),
  );

  // Light, dust and flashes - soft sprites, they always face the camera.
  const glows = Array.from({ length: GLOW_POOL }, () =>
    createSpriteSlot(scene, textures.glow, 'fx-glow'),
  );
  const puffs = Array.from({ length: PUFF_POOL }, () =>
    createSpriteSlot(scene, textures.smoke, 'fx-puff'),
  );
  const stars = Array.from({ length: STAR_POOL }, () =>
    createSpriteSlot(scene, textures.star, 'fx-star'),
  );

  const pools = [rings, arcs, cores, glows, puffs, stars, rays];

  // The auto fight aura: one flat ring that follows the hero while it is on.
  const aura = createMeshSlot(scene, RING_GEOMETRY, 'fx-auto-aura', 'flat');
  aura.material.color.setHex(FX_COLORS.auto);

  /** Seconds since start, only used for the breathing aura. */
  let clock = 0;
  /** Scratch vectors - a spawn copies out of them, nothing is kept. */
  const drift = new Vector3();
  const zero = new Vector3();
  const axis = new Vector3();

  /* ------------------------------ spawn helpers ----------------------------- */

  const spawnRing = (
    color: number,
    x: number,
    z: number,
    startScale: number,
    endScale: number,
    life: number,
    y: number,
    alpha: number,
  ): void => {
    const slot = take(rings);
    slot.anim = 'grow';
    slot.life = life;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.alpha = alpha;
    slot.squash = 1;
    slot.from.set(x, y, z);
    slot.to.copy(slot.from);
    slot.mesh.position.copy(slot.from);
    // A ring is flat on the floor unless a skill stands it up (`turn`).
    slot.mesh.rotation.set(-Math.PI / 2, 0, 0);
    slot.mesh.scale.setScalar(startScale);
    slot.material.color.setHex(color);
    slot.material.opacity = alpha;
  };

  /** A crescent in front of the hero that swings around its own centre. */
  const spawnArc = (
    color: number,
    x: number,
    z: number,
    facing: number,
    scale: number,
    life: number,
    swing: number,
    startAngle: number,
  ): void => {
    const slot = take(arcs);
    slot.anim = 'sweep';
    slot.life = life;
    slot.startScale = scale * 0.55;
    slot.endScale = scale * 1.1;
    slot.alpha = 0.95;
    slot.spin = startAngle;
    slot.swing = swing;
    slot.from.set(x, HIT_HEIGHT - 0.05, z);
    slot.to.copy(slot.from);
    slot.mesh.position.copy(slot.from);
    slot.mesh.scale.setScalar(slot.startScale);
    if (slot.mesh instanceof Mesh) {
      slot.mesh.rotation.set(0, facing, startAngle);
    }
    slot.material.color.setHex(color);
    slot.material.opacity = slot.alpha;
  };

  /** A ray from the hero to one target: aimed once, then only faded. */
  const spawnRay = (
    color: number,
    startX: number,
    startY: number,
    startZ: number,
    endX: number,
    endY: number,
    endZ: number,
    thickness: number,
    life: number,
  ): void => {
    const slot = take(rays);
    slot.anim = 'ray';
    slot.life = life;
    slot.startScale = thickness;
    slot.endScale = thickness * 1.7;
    slot.alpha = 0.95;
    slot.from.set(startX, startY, startZ);
    slot.to.set(endX, endY, endZ);
    axis.copy(slot.to).sub(slot.from);
    const length = Math.max(0.05, axis.length());
    slot.mesh.position.lerpVectors(slot.from, slot.to, 0.5);
    slot.mesh.quaternion.setFromUnitVectors(UP, axis.normalize());
    slot.mesh.scale.set(thickness, length, thickness);
    slot.material.color.setHex(color);
    slot.material.opacity = slot.alpha;
  };

  const poolOf = (mote: Mote): readonly Slot[] =>
    mote === 'core' ? cores : mote === 'puff' ? puffs : glows;

  /**
   * One mote of an effect. `travel` flies from the start to the end spot,
   * `rise` climbs up to `endY`, `pop` swells in place around the start spot.
   */
  const spawnMote = (
    mote: Mote,
    color: number,
    anim: MoteAnim,
    startX: number,
    startY: number,
    startZ: number,
    endX: number,
    endY: number,
    endZ: number,
    startScale: number,
    endScale: number,
    life: number,
    alpha: number,
    spin: number,
  ): void => {
    const slot = take(poolOf(mote));
    slot.anim = anim;
    slot.life = life;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.alpha = alpha;
    slot.spin = spin;
    slot.squash = 1;
    slot.from.set(startX, startY, startZ);
    slot.to.set(endX, endY, endZ);
    slot.drift.copy(drift);
    slot.mesh.position.copy(slot.from);
    slot.mesh.scale.setScalar(startScale);
    slot.material.color.setHex(color);
    slot.material.opacity = alpha;
  };

  /** A four pointed flash: the moment something is hit or an ultimate bursts. */
  const spawnStar = (
    color: number,
    x: number,
    y: number,
    z: number,
    startScale: number,
    endScale: number,
    life: number,
    alpha: number,
  ): void => {
    const slot = take(stars);
    slot.anim = 'pop';
    slot.life = life;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.alpha = alpha;
    slot.squash = 1;
    slot.from.set(x, y, z);
    slot.to.copy(slot.from);
    slot.mesh.position.copy(slot.from);
    slot.mesh.scale.setScalar(startScale);
    slot.material.color.setHex(color);
    slot.material.opacity = alpha;
  };

  /** A star stretched into a thin splinter that flies to its spot (N2). */
  const spawnSplinter = (
    color: number,
    startX: number,
    startY: number,
    startZ: number,
    endX: number,
    endY: number,
    endZ: number,
    scale: number,
    life: number,
    spin: number,
  ): void => {
    const slot = take(stars);
    slot.anim = 'travel';
    slot.life = life;
    slot.startScale = scale;
    slot.endScale = scale * 0.75;
    slot.alpha = 0.9;
    slot.squash = 0.32;
    slot.spin = spin;
    slot.from.set(startX, startY, startZ);
    slot.to.set(endX, endY, endZ);
    slot.drift.copy(drift);
    slot.mesh.position.copy(slot.from);
    slot.mesh.scale.set(scale, scale * slot.squash, 1);
    slot.material.color.setHex(color);
    slot.material.opacity = slot.alpha;
  };

  /** A ring that stands upright in the air and turns once around its axis (N1). */
  const spawnUprightRing = (color: number, x: number, z: number, scale: number, life: number): void => {
    const slot = take(rings);
    slot.anim = 'turn';
    slot.life = life;
    slot.startScale = scale;
    slot.endScale = scale * 0.85;
    slot.alpha = 0.85;
    slot.squash = 1;
    slot.spin = 0;
    slot.from.set(x, CHEST_HEIGHT - 0.1, z);
    slot.to.copy(slot.from);
    slot.mesh.position.copy(slot.from);
    slot.mesh.rotation.set(0, 0, 0);
    slot.mesh.scale.setScalar(scale);
    slot.material.color.setHex(color);
    slot.material.opacity = slot.alpha;
  };

  /** A ring that holds still and only fades at the very end (N4 / N7). */
  const spawnHoldRing = (color: number, x: number, z: number, scale: number, life: number): void => {
    const slot = take(rings);
    slot.anim = 'still';
    slot.life = life;
    slot.startScale = scale;
    slot.endScale = scale;
    slot.alpha = 0.8;
    slot.squash = 1;
    slot.from.set(x, FLOOR_HEIGHT, z);
    slot.to.copy(slot.from);
    slot.mesh.position.copy(slot.from);
    slot.mesh.rotation.set(-Math.PI / 2, 0, 0);
    slot.mesh.scale.setScalar(scale);
    slot.material.color.setHex(color);
    slot.material.opacity = slot.alpha;
  };

  /* --------------------------- the nine cast looks -------------------------- */

  /** Blades, claws, wind: a crescent (two on a sweep) plus a flash on the warden. */
  const playSlash = (cast: CastEffect): void => {
    const scale = Math.min(2.8, Math.max(1.5, cast.size * 0.55));
    const cuts = cast.targets.length > 0 ? 2 : 1;
    // Swing towards the warden that was hit, else towards where the hero looks.
    const first = cast.targets[0];
    const aim = first ? Math.atan2(first.x - cast.x, first.z - cast.z) : cast.facing;
    const forwardX = Math.sin(aim);
    const forwardZ = Math.cos(aim);
    for (let index = 0; index < cuts; index += 1) {
      const reach = 0.45 + index * 0.35;
      spawnArc(
        cast.color,
        cast.x + forwardX * reach,
        cast.z + forwardZ * reach,
        aim,
        scale * (index === 0 ? 1 : 0.82),
        0.28 + index * 0.07,
        index === 0 ? -2.1 : 2.1,
        index === 0 ? 1 : -1,
      );
    }
    // The air the blade cuts through glows for a blink.
    drift.copy(zero);
    spawnMote(
      'glow',
      cast.color,
      'pop',
      cast.x + forwardX * 0.8,
      CHEST_HEIGHT - 0.25,
      cast.z + forwardZ * 0.8,
      cast.x + forwardX * 0.8,
      CHEST_HEIGHT - 0.25,
      cast.z + forwardZ * 0.8,
      0.6,
      1.9,
      0.26,
      0.45,
      0,
    );
    if (first) {
      spawnStar(cast.color, first.x, HIT_HEIGHT, first.z, 0.4, 1.5, 0.26, 0.75);
    }
    spawnRing(
      cast.color,
      cast.x,
      cast.z,
      cast.size * 0.2,
      cast.size * 0.72,
      0.3,
      FLOOR_HEIGHT,
      0.4,
    );
  };

  /** Arrows, bolts, drains: a glowing bolt flies to every target. */
  const playShot = (cast: CastEffect): void => {
    spawnRing(cast.color, cast.x, cast.z, 0.3, 0.95, 0.24, FLOOR_HEIGHT + 0.01, 0.35);
    const forwardX = Math.sin(cast.facing);
    const forwardZ = Math.cos(cast.facing);
    drift.copy(zero);
    for (const target of cast.targets) {
      const distance = Math.hypot(target.x - cast.x, target.z - cast.z);
      spawnMote(
        'glow',
        cast.color,
        'travel',
        cast.x + forwardX * 0.5,
        CHEST_HEIGHT,
        cast.z + forwardZ * 0.5,
        target.x,
        HIT_HEIGHT,
        target.z,
        0.9,
        0.55,
        0.1 + distance * 0.03,
        0.95,
        0,
      );
      // The bolt lights the spot up for a blink before the hit flash takes over.
      spawnMote(
        'glow',
        cast.color,
        'rise',
        target.x,
        HIT_HEIGHT,
        target.z,
        target.x,
        HIT_HEIGHT + 0.7,
        target.z,
        0.5,
        1.1,
        0.34,
        0.5,
        0,
      );
    }
  };

  /** Slams, stomps, fire, traps: a shock ring, a flash and rising dust. */
  const playSlam = (cast: CastEffect): void => {
    spawnRing(cast.color, cast.x, cast.z, cast.size * 0.25, cast.size, 0.36, FLOOR_HEIGHT, 0.8);
    spawnRing(
      cast.color,
      cast.x,
      cast.z,
      cast.size * 0.15,
      cast.size * 0.62,
      0.62,
      FLOOR_HEIGHT + 0.01,
      0.4,
    );
    spawnStar(cast.color, cast.x, 0.35, cast.z, 0.7, cast.size * 1.1, 0.3, 0.7);
    const puffs = 5 + Math.round(cast.size);
    for (let index = 0; index < puffs; index += 1) {
      const angle = (index / puffs) * TAU + Math.random() * 0.5;
      const radius = cast.size * (0.15 + Math.random() * 0.45);
      const startX = cast.x + Math.cos(angle) * radius;
      const startZ = cast.z + Math.sin(angle) * radius;
      drift.copy(zero);
      spawnMote(
        'puff',
        FX_COLORS.dust,
        'rise',
        startX,
        0.12,
        startZ,
        startX,
        0.9 + Math.random() * 0.8,
        startZ,
        0.7 + Math.random() * 0.5,
        1.9,
        0.5 + Math.random() * 0.3,
        0.4,
        Math.random() * TAU,
      );
    }
  };

  /** Runes, frost, holy, sun, chains, songs: a ray per target plus a glow there. */
  const playBeam = (cast: CastEffect): void => {
    spawnRing(cast.color, cast.x, cast.z, 0.25, 1.1, 0.3, FLOOR_HEIGHT + 0.01, 0.4);
    drift.copy(zero);
    // The light gathers in the hero's hand before it leaves.
    const handX = cast.x + Math.sin(cast.facing) * 0.35;
    const handZ = cast.z + Math.cos(cast.facing) * 0.35;
    spawnMote(
      'glow',
      cast.color,
      'pop',
      handX,
      CHEST_HEIGHT,
      handZ,
      handX,
      CHEST_HEIGHT,
      handZ,
      0.4,
      1.3,
      0.24,
      0.8,
      0,
    );
    for (const target of cast.targets) {
      spawnRay(
        cast.color,
        cast.x,
        CHEST_HEIGHT,
        cast.z,
        target.x,
        CHEST_HEIGHT - 0.1,
        target.z,
        0.28,
        0.22,
      );
      spawnMote(
        'glow',
        cast.color,
        'pop',
        target.x,
        CHEST_HEIGHT - 0.1,
        target.z,
        target.x,
        CHEST_HEIGHT - 0.1,
        target.z,
        0.7,
        1.9,
        0.28,
        0.7,
        0,
      );
    }
  };

  /** Heal: light motes climb out of the floor around the hero. */
  const playHeal = (cast: CastEffect): void => {
    spawnRing(cast.color, cast.x, cast.z, 0.4, 1.5, 0.65, FLOOR_HEIGHT, 0.45);
    drift.copy(zero);
    spawnMote(
      'glow',
      cast.color,
      'pop',
      cast.x,
      CHEST_HEIGHT - 0.1,
      cast.z,
      cast.x,
      CHEST_HEIGHT - 0.1,
      cast.z,
      0.8,
      2.4,
      0.45,
      0.4,
      0,
    );
    const motes = 7;
    for (let index = 0; index < motes; index += 1) {
      const angle = (index / motes) * TAU;
      const radius = 0.45 + (index % 3) * 0.22;
      const startX = cast.x + Math.cos(angle) * radius;
      const startZ = cast.z + Math.sin(angle) * radius;
      drift.set(Math.cos(angle) * 0.1, 0, Math.sin(angle) * 0.1);
      spawnMote(
        'glow',
        cast.color,
        'rise',
        startX,
        0.15,
        startZ,
        startX,
        1.6 + (index % 3) * 0.2,
        startZ,
        0.35,
        0.9,
        0.6 + (index % 4) * 0.08,
        0.8,
        index * 1.3,
      );
    }
  };

  /** Shield: a bubble pops up around the hero, ringed by rising light. */
  const playShield = (cast: CastEffect): void => {
    const shell = take(cores);
    shell.anim = 'pop';
    shell.life = 0.5;
    shell.startScale = 0.45;
    shell.endScale = 1.35;
    shell.alpha = 0.35;
    shell.from.set(cast.x, CHEST_HEIGHT, cast.z);
    shell.to.copy(shell.from);
    shell.mesh.position.copy(shell.from);
    shell.mesh.scale.setScalar(shell.startScale);
    shell.material.color.setHex(cast.color);
    shell.material.opacity = shell.alpha;

    drift.copy(zero);
    spawnMote(
      'glow',
      cast.color,
      'pop',
      cast.x,
      CHEST_HEIGHT,
      cast.z,
      cast.x,
      CHEST_HEIGHT,
      cast.z,
      1.2,
      3.2,
      0.5,
      0.45,
      0,
    );
    spawnRing(cast.color, cast.x, cast.z, 0.5, 1.6, 0.5, FLOOR_HEIGHT, 0.4);
    for (let index = 0; index < 4; index += 1) {
      const angle = (index / 4) * TAU + 0.4;
      const offsetX = Math.cos(angle) * 0.8;
      const offsetZ = Math.sin(angle) * 0.8;
      drift.set(offsetX * 0.2, 0, offsetZ * 0.2);
      spawnMote(
        'glow',
        cast.color,
        'rise',
        cast.x + offsetX,
        0.2,
        cast.z + offsetZ,
        cast.x + offsetX,
        1.5,
        cast.z + offsetZ,
        0.3,
        0.7,
        0.55,
        0.7,
        index,
      );
    }
  };

  /** Dash: after images and a light trail stay behind along the path. */
  const playDash = (cast: CastEffect): void => {
    const count = cast.targets.length;
    drift.copy(zero);
    for (let index = 0; index < count; index += 1) {
      const point = cast.targets[index];
      if (!point) {
        continue;
      }
      // Fading out towards the end: the hero was here a moment ago.
      const strength = 1 - index / Math.max(1, count);
      spawnRing(
        cast.color,
        point.x,
        point.z,
        0.25 + strength * 0.35,
        0.5 + strength * 1.05,
        0.26 + index * 0.02,
        FLOOR_HEIGHT,
        0.2 + strength * 0.35,
      );
      spawnMote(
        'glow',
        cast.color,
        'pop',
        point.x,
        0.5,
        point.z,
        point.x,
        0.5,
        point.z,
        0.5 * strength + 0.2,
        1.4 * strength + 0.4,
        0.3 + index * 0.02,
        0.2 + strength * 0.3,
        0,
      );
    }
    const last = cast.targets[count - 1];
    spawnMote(
      'glow',
      cast.color,
      'travel',
      cast.x,
      0.6,
      cast.z,
      last?.x ?? cast.x,
      0.6,
      last?.z ?? cast.z,
      0.9,
      0.3,
      0.2,
      0.8,
      0,
    );
  };

  /** Hex: dark smoke with a wobble crawls out of the ground. */
  const playHex = (cast: CastEffect): void => {
    spawnRing(cast.color, cast.x, cast.z, 0.3, 1.4, 0.7, FLOOR_HEIGHT, 0.45);
    drift.copy(zero);
    spawnMote(
      'glow',
      cast.color,
      'pop',
      cast.x,
      CHEST_HEIGHT - 0.3,
      cast.z,
      cast.x,
      CHEST_HEIGHT - 0.3,
      cast.z,
      0.7,
      2.6,
      0.5,
      0.35,
      0,
    );
    const wisps = 6 + cast.targets.length * 2;
    for (let index = 0; index < wisps; index += 1) {
      const angle = Math.random() * TAU;
      const radius = 0.25 + Math.random() * 0.9;
      const startX = cast.x + Math.cos(angle) * radius;
      const startZ = cast.z + Math.sin(angle) * radius;
      drift.set(Math.cos(angle) * 0.45, 0, Math.sin(angle) * 0.45);
      spawnMote(
        'puff',
        cast.color,
        'rise',
        startX,
        0.15,
        startZ,
        startX,
        1.2 + Math.random() * 1.1,
        startZ,
        0.6 + Math.random() * 0.4,
        1.8,
        0.6 + Math.random() * 0.4,
        0.4,
        Math.random() * TAU,
      );
    }
  };

  /** Ultimate: a shell bursts around the hero, spokes fly out, rays hit wardens. */
  const playNova = (cast: CastEffect): void => {
    const shell = take(cores);
    shell.anim = 'pop';
    shell.life = 0.5;
    shell.startScale = 0.5;
    shell.endScale = Math.max(2.2, cast.size * 0.9);
    shell.alpha = 0.4;
    shell.from.set(cast.x, CHEST_HEIGHT - 0.15, cast.z);
    shell.to.copy(shell.from);
    shell.mesh.position.copy(shell.from);
    shell.mesh.scale.setScalar(shell.startScale);
    shell.material.color.setHex(cast.color);
    shell.material.opacity = shell.alpha;

    drift.copy(zero);
    spawnStar(cast.color, cast.x, CHEST_HEIGHT - 0.1, cast.z, 0.8, cast.size * 1.2, 0.4, 0.7);
    spawnMote(
      'glow',
      cast.color,
      'pop',
      cast.x,
      CHEST_HEIGHT,
      cast.z,
      cast.x,
      CHEST_HEIGHT,
      cast.z,
      1.4,
      cast.size * 1.7,
      0.5,
      0.45,
      0,
    );
    spawnRing(
      cast.color,
      cast.x,
      cast.z,
      cast.size * 0.2,
      cast.size * 1.25,
      0.5,
      FLOOR_HEIGHT,
      0.8,
    );
    spawnRing(
      cast.color,
      cast.x,
      cast.z,
      cast.size * 0.1,
      cast.size * 0.7,
      0.8,
      FLOOR_HEIGHT + 0.01,
      0.35,
    );
    const spokes = 9;
    for (let index = 0; index < spokes; index += 1) {
      const angle = (index / spokes) * TAU;
      spawnMote(
        'glow',
        cast.color,
        'travel',
        cast.x,
        CHEST_HEIGHT,
        cast.z,
        cast.x + Math.cos(angle) * cast.size * 1.15,
        0.5,
        cast.z + Math.sin(angle) * cast.size * 1.15,
        1,
        0.4,
        0.5,
        0.8,
        0,
      );
    }
    for (const target of cast.targets.slice(0, 6)) {
      spawnRay(cast.color, cast.x, CHEST_HEIGHT, cast.z, target.x, HIT_HEIGHT, target.z, 0.22, 0.3);
    }
  };

  /* --------------------------- signature ingredients ------------------------ */

  /** Scale with the sprite squash of the slot (a splinter is thin, not round). */
  const setSlotScale = (slot: Slot, scale: number): void => {
    if (slot.squash !== 1 && slot.mesh instanceof Sprite) {
      slot.mesh.scale.set(scale, scale * slot.squash, 1);
    } else {
      slot.mesh.scale.setScalar(scale);
    }
  };

  /**
   * The signature ingredient of a skill (see `CastExtra`): one small extra motion
   * on top of the nine shapes, so two skills of the same family still differ.
   */
  const applyExtra = (cast: CastEffect): void => {
    const extra = cast.extra;
    if (!extra) {
      return;
    }
    const size = Math.min(6.4, Math.max(1.6, cast.size));
    const forwardX = Math.sin(cast.facing);
    const forwardZ = Math.cos(cast.facing);
    switch (extra) {
      case 'wreath': {
        // Twelve motes stand in a circle around the hero and climb: a wreath.
        const count = 12;
        for (let index = 0; index < count; index += 1) {
          const angle = (index / count) * TAU;
          spawnMote(
            'glow',
            cast.color,
            'rise',
            cast.x + Math.cos(angle) * size * 0.85,
            0.3,
            cast.z + Math.sin(angle) * size * 0.85,
            cast.x + Math.cos(angle) * size,
            1.6,
            cast.z + Math.sin(angle) * size,
            0.75,
            0.3,
            0.9,
            0.9,
            angle,
          );
        }
        break;
      }
      case 'chain': {
        // The effect jumps from target to target, never back to the hero.
        const points: readonly { x: number; z: number }[] =
          cast.targets.length > 0
            ? cast.targets
            : [{ x: cast.x + forwardX * size, z: cast.z + forwardZ * size }];
        let previous: { x: number; z: number } = { x: cast.x, z: cast.z };
        for (const point of points.slice(0, 5)) {
          spawnRay(cast.color, previous.x, HIT_HEIGHT, previous.z, point.x, HIT_HEIGHT, point.z, 0.15, 0.36);
          previous = point;
        }
        break;
      }
      case 'inward': {
        // Light flies towards the hero instead of away from him.
        for (let index = 0; index < 8; index += 1) {
          const angle = (index / 8) * TAU;
          spawnMote(
            'glow',
            cast.color,
            'travel',
            cast.x + Math.cos(angle) * size,
            1.2,
            cast.z + Math.sin(angle) * size,
            cast.x,
            CHEST_HEIGHT,
            cast.z,
            0.85,
            0.3,
            0.55,
            0.9,
            0,
          );
        }
        break;
      }
      case 'wall': {
        // A row of smoke stands in front of the hero and falls apart late.
        const count = 7;
        for (let index = 0; index < count; index += 1) {
          const offset = (index - (count - 1) / 2) * 0.6;
          const x = cast.x + forwardX * size * 0.7 + forwardZ * offset;
          const z = cast.z + forwardZ * size * 0.7 - forwardX * offset;
          spawnMote('puff', cast.color, 'still', x, 0.7, z, x, 0.7, z, 1, 1.3, 0.8, 0.55, index);
        }
        break;
      }
      case 'crawl': {
        // Smoke crawls along the floor instead of climbing (roots, blight).
        for (let index = 0; index < 6; index += 1) {
          const angle = (index / 6) * TAU + cast.facing;
          spawnMote(
            'puff',
            cast.color,
            'rise',
            cast.x + Math.cos(angle) * size * 0.4,
            FLOOR_HEIGHT + 0.05,
            cast.z + Math.sin(angle) * size * 0.4,
            cast.x + Math.cos(angle) * size * 1.05,
            FLOOR_HEIGHT + 0.25,
            cast.z + Math.sin(angle) * size * 1.05,
            0.8,
            1.15,
            1.1,
            0.7,
            angle,
          );
        }
        break;
      }
      case 'echo': {
        // A weaker, thinner copy follows the first one.
        for (const target of cast.targets.slice(0, 4)) {
          spawnSplinter(cast.color, cast.x, CHEST_HEIGHT, cast.z, target.x, HIT_HEIGHT, target.z, 0.55, 0.75, 0);
        }
        spawnHoldRing(cast.color, cast.x, cast.z, size * 0.7, 0.7);
        break;
      }
      case 'turn': {
        // An upright seal turns once around its own axis.
        spawnUprightRing(cast.color, cast.x, cast.z, Math.max(1.2, size * 0.55), 0.85);
        break;
      }
      case 'stay': {
        // The seal stays on the floor and only fades at the very end.
        spawnHoldRing(cast.color, cast.x, cast.z, Math.max(1, size * 0.6), 1.1);
        spawnSplinter(
          cast.color,
          cast.x,
          CHEST_HEIGHT,
          cast.z,
          cast.x + forwardX * size * 0.6,
          HIT_HEIGHT,
          cast.z + forwardZ * size * 0.6,
          0.5,
          0.6,
          0,
        );
        break;
      }
    }
  };

  /* -------------------------------- animation ------------------------------- */

  const stepSlot = (slot: Slot, dt: number): void => {
    slot.age += dt;
    const progress = Math.min(1, slot.age / Math.max(0.01, slot.life));
    switch (slot.anim) {
      case 'grow': {
        const scale = slot.startScale + (slot.endScale - slot.startScale) * progress;
        setSlotScale(slot, scale);
        slot.material.opacity = slot.alpha * (1 - progress) ** 1.4;
        break;
      }
      case 'travel': {
        // A small arc makes a bolt feel thrown instead of dragged.
        const lift = Math.sin(progress * Math.PI) * 0.55;
        slot.mesh.position.lerpVectors(slot.from, slot.to, progress);
        slot.mesh.position.y += lift;
        const scale = slot.startScale + (slot.endScale - slot.startScale) * progress;
        setSlotScale(slot, scale);
        slot.material.opacity = slot.alpha * (progress < 0.75 ? 1 : (1 - progress) / 0.25);
        break;
      }
      case 'rise': {
        // Wobbling sideways while it climbs: smoke, light motes, dust.
        const wobble = Math.sin(slot.age * 7 + slot.spin) * 0.14;
        slot.mesh.position.set(
          slot.from.x + slot.drift.x * progress + wobble,
          slot.from.y + (slot.to.y - slot.from.y) * progress,
          slot.from.z + slot.drift.z * progress + Math.cos(slot.age * 6 + slot.spin) * 0.14,
        );
        const scale = slot.startScale + (slot.endScale - slot.startScale) * progress;
        setSlotScale(slot, scale);
        // Fades in while it climbs and out again.
        slot.material.opacity = slot.alpha * Math.sin(Math.PI * progress) ** 0.7;
        break;
      }
      case 'sink': {
        // Falls instead of climbing: flaking ash, falling blood, a broken seal.
        slot.mesh.position.set(
          slot.from.x + Math.sin(slot.age * 4 + slot.spin) * 0.12,
          slot.from.y + (slot.to.y - slot.from.y) * progress,
          slot.from.z + Math.cos(slot.age * 4 + slot.spin) * 0.12,
        );
        const scale = slot.startScale + (slot.endScale - slot.startScale) * progress;
        setSlotScale(slot, scale);
        slot.material.opacity = slot.alpha * (1 - progress) ** 0.9;
        break;
      }
      case 'still': {
        // Holds its place and only fades away in the last quarter.
        const scale = slot.startScale + (slot.endScale - slot.startScale) * progress;
        setSlotScale(slot, scale);
        slot.material.opacity = slot.alpha * (progress < 0.7 ? 1 : (1 - progress) / 0.3);
        break;
      }
      case 'turn': {
        // An upright ring rotating around its own axis (a turning seal).
        if (slot.mesh instanceof Mesh) {
          slot.mesh.rotation.y = slot.spin + TAU * progress;
        }
        const scale = slot.startScale + (slot.endScale - slot.startScale) * progress;
        setSlotScale(slot, scale);
        slot.material.opacity = slot.alpha * (1 - progress) ** 0.9;
        break;
      }
      case 'sweep': {
        if (slot.mesh instanceof Mesh) {
          slot.mesh.rotation.z = slot.spin + slot.swing * progress;
        }
        const scale =
          slot.startScale + (slot.endScale - slot.startScale) * Math.min(1, progress * 1.7);
        setSlotScale(slot, scale);
        slot.material.opacity = slot.alpha * (1 - progress) ** 1.2;
        break;
      }
      case 'ray': {
        const thickness = slot.startScale + (slot.endScale - slot.startScale) * progress;
        slot.mesh.scale.x = thickness;
        slot.mesh.scale.z = thickness;
        slot.material.opacity = slot.alpha * (1 - progress) ** 1.1;
        break;
      }
      case 'pop': {
        const scale = slot.startScale + (slot.endScale - slot.startScale) * progress;
        setSlotScale(slot, scale);
        slot.material.opacity = slot.alpha * (1 - progress) ** 1.3;
        break;
      }
    }
    if (progress >= 1) {
      slot.active = false;
      slot.mesh.visible = false;
    }
  };

  const stepPool = (pool: readonly Slot[], dt: number): void => {
    for (const slot of pool) {
      if (slot.active) {
        stepSlot(slot, dt);
      }
    }
  };

  return {
    get activeCount() {
      let total = 0;
      for (const pool of pools) {
        for (const slot of pool) {
          total += slot.active ? 1 : 0;
        }
      }
      return total;
    },
    ring(color, x, z, size) {
      spawnRing(color, x, z, Math.max(0.4, size) * 0.25, size, 0.42, FLOOR_HEIGHT, 0.75);
    },
    cast(effect) {
      switch (effect.fx) {
        case 'slash':
          playSlash(effect);
          break;
        case 'shot':
          playShot(effect);
          break;
        case 'slam':
          playSlam(effect);
          break;
        case 'beam':
          playBeam(effect);
          break;
        case 'heal':
          playHeal(effect);
          break;
        case 'shield':
          playShield(effect);
          break;
        case 'dash':
          playDash(effect);
          break;
        case 'hex':
          playHex(effect);
          break;
        case 'nova':
          playNova(effect);
          break;
      }
      // The signature ingredient of this very skill on top of the shape.
      applyExtra(effect);
    },
    spark(x, z, killed) {
      if (killed) {
        // A dead warden leaves a bright flash and a ring on the floor.
        spawnStar(FX_COLORS.kill, x, HIT_HEIGHT, z, 0.6, 2.2, 0.5, 0.95);
        spawnRing(FX_COLORS.kill, x, z, 0.4, 2.2, 0.6, FLOOR_HEIGHT, 0.7);
        return;
      }
      spawnStar(FX_COLORS.hit, x, HIT_HEIGHT, z, 0.35, 1.2, 0.26, 0.85);
    },
    update(dt, hero, autoFight) {
      const step = Math.max(0, Math.min(dt, 0.1));
      clock += step;
      for (const pool of pools) {
        stepPool(pool, step);
      }

      // Auto fight aura: a slow breathing ring right under the hero.
      aura.mesh.visible = autoFight;
      if (autoFight) {
        aura.mesh.position.set(hero.x, FLOOR_HEIGHT - 0.01, hero.z);
        const breathing = 0.5 + 0.5 * Math.sin(clock * 3.2);
        aura.mesh.scale.setScalar(1.05 + breathing * 0.18);
        aura.material.opacity = 0.22 + breathing * 0.2;
      }
    },
    dispose() {
      for (const pool of pools) {
        for (const slot of pool) {
          scene.remove(slot.mesh);
          slot.material.dispose();
        }
      }
      scene.remove(aura.mesh);
      aura.material.dispose();
    },
  };
}

