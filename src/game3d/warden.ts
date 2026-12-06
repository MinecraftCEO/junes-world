/**
 * Dungeon Starter 3D - the monsters that guard a room's gate.
 *
 * The KayKit Skeleton pack brings four rigged monsters (Minion, Rogue, Warrior,
 * Mage). They share the very same Rig_Medium skeleton as the hero, so one
 * animation library drives all of them and `weapons.ts` can hang a blade into
 * their `handslot` bones.
 *
 * Every monster sleeps until the hero comes close, then walks straight at him and
 * hits him every WARDEN_ATTACK_INTERVAL seconds. There is no path finding: rooms
 * are open rectangles, so chasing in a straight line plus wall sliding is enough.
 *
 * The floor guardian is the same code with a bigger body, a two handed sword and
 * more health, which keeps the whole fight in one small piece of code.
 *
 * The health bar above the head is two thin planes that always turn towards the
 * camera, which is much cheaper than a canvas sprite per enemy.
 */
import {
  AnimationMixer,
  Box3,
  BoxGeometry,
  CircleGeometry,
  Color,
  Group,
  LoopOnce,
  LoopRepeat,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Vector3,
} from 'three';
import type { AnimationAction, AnimationClip } from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import {
  BOSS_SPEED_FACTOR,
  WARDEN_AGGRO_RANGE,
  WARDEN_ATTACK_INTERVAL,
  WARDEN_ATTACK_RANGE,
  WARDEN_DAMAGE,
  WARDEN_RADIUS,
  WARDEN_SPEED,
  wardenHealth,
} from '../core/combat';
import { MONSTER_ROOM_KINDS, monsterWeapons } from '../core/gear';
import type { AttackStyle, MonsterKind } from '../core/gear';
import { moveWithSliding } from '../core/grid';
import type { DungeonGrid, Point2 } from '../core/grid';
import { loadCombatClips, pickAttackClip, pickDeathClip } from './combatClips';
import { findClip, loadGltf, UNIT_ASSET_PATHS } from './kaykit';
import { equipWeapons, loadWeaponModels } from './weapons';

/** How long the dissolve of a defeated monster takes (seconds). */
const DEATH_TIME = 0.55;
/** How long a hit visibly squashes the body (seconds). */
const HIT_TIME = 0.14;
/** Length of the little lunge that shows an attack (seconds). */
const LUNGE_TIME = 0.22;
/** Cross fade between idle and walk (seconds). */
const FADE_TIME = 0.16;
/** Attack clips play a touch faster than they were recorded. */
const ATTACK_SPEED = 1.1;
/** Cross fade into and out of a swing (seconds). */
const ATTACK_FADE = 0.08;

/** One monster type: model, look and how the shared combat values scale. */
interface MonsterSpec {
  /** Key inside `UNIT_ASSET_PATHS`. */
  readonly model: keyof typeof UNIT_ASSET_PATHS;
  /** Body height in world units (the hero is 1.75 tall). */
  readonly height: number;
  /** Colour the bone texture is multiplied with. */
  readonly tint: number;
  /** Faint self glow, so a monster still reads in a dark corner. */
  readonly emissive: number;
  /** Width of the health bar above the head. */
  readonly barWidth: number;
  /** Multipliers on the shared combat values. */
  readonly health: number;
  readonly damage: number;
  readonly speed: number;
  /** Which animation family its swing uses. */
  readonly attack: AttackStyle;
}

/**
 * The four skeleton types plus the floor guardian. Minions are small, quick and
 * brittle; warriors are slow, heavy hitters; mages spread a little more damage.
 */
export const MONSTER_SPECS: Readonly<Record<MonsterKind, MonsterSpec>> = {
  minion: {
    model: 'skeletonMinion',
    height: 1.5,
    tint: 0xe8e2ce,
    emissive: 0x0e0d08,
    barWidth: 0.72,
    health: 0.7,
    damage: 0.8,
    speed: 1.12,
    attack: 'unarmed',
  },
  rogue: {
    model: 'skeletonRogue',
    height: 1.68,
    tint: 0xc6ccd2,
    emissive: 0x0b0d10,
    barWidth: 0.85,
    health: 0.9,
    damage: 1,
    speed: 1.18,
    attack: 'dualWield',
  },
  warrior: {
    model: 'skeletonWarrior',
    height: 1.8,
    tint: 0xd9b58c,
    emissive: 0x120a04,
    barWidth: 0.95,
    health: 1.3,
    damage: 1.2,
    speed: 0.9,
    attack: 'oneHanded',
  },
  mage: {
    model: 'skeletonMage',
    height: 1.72,
    tint: 0xb7aae2,
    emissive: 0x120a22,
    barWidth: 0.85,
    health: 1,
    damage: 1.15,
    speed: 0.95,
    attack: 'magic',
  },
  boss: {
    model: 'skeletonWarrior',
    height: 2.2,
    tint: 0xff8f6a,
    emissive: 0x2a0803,
    barWidth: 1.2,
    health: 1,
    damage: 1,
    speed: 1,
    attack: 'twoHanded',
  },
};

/** Strength of the tint glow above. */
const EMISSIVE_INTENSITY = 0.85;

export interface WardenCamera {
  readonly x: number;
  readonly z: number;
}

export interface Warden {
  readonly object: Group;
  readonly boss: boolean;
  /** Monster type, so the HUD could name it later. */
  readonly kind: MonsterKind;
  /** Live position of the monster on the floor plane. */
  readonly x: number;
  readonly z: number;
  readonly alive: boolean;
  /** True once the death animation finished and the group can be dropped. */
  readonly gone: boolean;
  readonly health: number;
  readonly maxHealth: number;
  /** Applies damage; returns true when this hit finished the monster. */
  hit(damage: number): boolean;
  /** Runs the AI; returns the damage this monster deals to the hero in this frame. */
  update(dt: number, hero: Point2, camera: WardenCamera, grid: DungeonGrid): number;
}


/* ------------------------------- the models ------------------------------- */

const monsterSources = new Map<MonsterKind, Promise<Object3D | null>>();

/** Parses one skeleton file once per session; every monster is a clone of it. */
function loadMonster(kind: MonsterKind): Promise<Object3D | null> {
  const cached = monsterSources.get(kind);
  if (cached) {
    return cached;
  }
  const request = (async () => {
    const gltf = await loadGltf(UNIT_ASSET_PATHS[MONSTER_SPECS[kind].model]);
    return gltf ? gltf.scene : null;
  })();
  monsterSources.set(kind, request);
  return request;
}

/** One clip library for every character in the game (hero and monsters). */
let clipLibrary: Promise<readonly AnimationClip[]> | null = null;

function loadClips(): Promise<readonly AnimationClip[]> {
  clipLibrary ??= (async () => {
    const clips: AnimationClip[] = [];
    for (const url of [UNIT_ASSET_PATHS.idleClips, UNIT_ASSET_PATHS.movementClips]) {
      const library = await loadGltf(url);
      if (library) {
        clips.push(...library.animations);
      }
    }
    return clips;
  })();
  return clipLibrary;
}

/** Tinted copies of the bone materials, shared by every monster of a type. */
const tintCache = new Map<string, MeshStandardMaterial>();

function tintMaterial(material: MeshStandardMaterial, spec: MonsterSpec): MeshStandardMaterial {
  const key = `${material.uuid}:${spec.tint}:${spec.emissive}`;
  const cached = tintCache.get(key);
  if (cached) {
    return cached;
  }
  const clone = material.clone();
  // Multiplying the bone texture keeps the ribs readable while the glow makes
  // the type unmistakable at a glance.
  clone.color = new Color(spec.tint);
  clone.emissive = new Color(spec.emissive);
  clone.emissiveIntensity = EMISSIVE_INTENSITY;
  tintCache.set(key, clone);
  return clone;
}

/* ------------------------------- health bar ------------------------------- */

/** One health bar above a monster head: dark track plus a coloured fill. */
interface HealthBar {
  readonly group: Group;
  setRatio(ratio: number): void;
  setVisible(visible: boolean): void;
}

function createHealthBar(width: number, headHeight: number): HealthBar {
  const group = new Group();
  group.position.y = headHeight + 0.34;

  const track = new Mesh(
    new PlaneGeometry(width + 0.05, 0.16),
    new MeshBasicMaterial({ color: 0x0a0e14, transparent: true, opacity: 0.82, depthWrite: false }),
  );

  // The fill geometry starts at the left edge and grows to the right, so a
  // single scale value on X is the whole progress bar.
  const fillGeometry = new PlaneGeometry(1, 0.11);
  fillGeometry.translate(0.5, 0, 0);
  const fill = new Mesh(
    fillGeometry,
    new MeshBasicMaterial({ color: 0xd94141, transparent: true, opacity: 0.95, depthWrite: false }),
  );
  fill.position.set(-width / 2, 0, 0.012);

  group.add(track, fill);

  return {
    group,
    setRatio(ratio: number) {
      fill.scale.x = Math.max(0.0001, width * Math.min(1, Math.max(0, ratio)));
    },
    setVisible(visible: boolean) {
      group.visible = visible;
    },
  };
}

/** Simple stand-in when a skeleton asset cannot be loaded. */
function buildFallbackBody(height: number, tint: number): Object3D {
  const body = new Group();
  const material = new MeshStandardMaterial({ color: tint, roughness: 0.6, metalness: 0.2 });
  const torso = new Mesh(new BoxGeometry(0.5, height * 0.62, 0.34), material);
  torso.position.y = height * 0.34;
  torso.castShadow = true;
  body.add(torso);
  const head = new Mesh(new BoxGeometry(0.28, 0.28, 0.28), material);
  head.position.y = height * 0.78;
  head.castShadow = true;
  body.add(head);
  return body;
}

/** Idle and walk clips of one monster (the same library the hero uses). */
interface MonsterAnimation {
  mixer: AnimationMixer;
  idle: AnimationAction | null;
  run: AnimationAction | null;
  active: 'idle' | 'run' | null;
}

export interface WardenSpawn {
  readonly x: number;
  readonly z: number;
  readonly boss: boolean;
}

/** Deterministic monster type of one spawn: the same room keeps its skeletons. */
function monsterKindFor(spawn: WardenSpawn): MonsterKind {
  const roll =
    Math.abs(Math.round(spawn.x * 7349 + spawn.z * 1571)) % MONSTER_ROOM_KINDS.length;
  return MONSTER_ROOM_KINDS[roll] ?? 'minion';
}

/** Builds one monster at the given spot. The skeleton model is shared and cloned. */
export async function createWarden(spawn: WardenSpawn): Promise<Warden> {
  const kind: MonsterKind = spawn.boss ? 'boss' : monsterKindFor(spawn);
  const spec = MONSTER_SPECS[kind];
  const holds = monsterWeapons(kind);
  const [source, weaponModels, clips, combatClips] = await Promise.all([
    loadMonster(kind),
    loadWeaponModels(),
    loadClips(),
    loadCombatClips(),
  ]);

  const root = new Group();
  root.name = spawn.boss ? 'warden-boss' : `warden-${kind}`;
  root.position.set(spawn.x, 0, spawn.z);

  // The model sits in an inner group, so hit squash and the attack lunge never
  // move the health bar that hangs on the root.
  const visual = new Group();
  root.add(visual);

  let animation: MonsterAnimation | null = null;

  if (source) {
    const model = SkeletonUtils.clone(source);
    model.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) {
        return;
      }
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      const material: unknown = mesh.material;
      if (Array.isArray(material)) {
        mesh.material = material.map((entry) =>
          entry instanceof MeshStandardMaterial ? tintMaterial(entry, spec) : entry,
        );
      } else if (material instanceof MeshStandardMaterial) {
        mesh.material = tintMaterial(material, spec);
      }
    });
    const bounds = new Box3().setFromObject(model);
    const size = bounds.getSize(new Vector3());
    if (size.y > 0.001) {
      const scale = spec.height / size.y;
      model.scale.setScalar(scale);
      model.position.y = -bounds.min.y * scale;
    }
    visual.add(model);

    // Weapon in hand: the sockets belong to the skeleton, so the blade follows
    // every animation frame without extra work.
    equipWeapons(model, holds, weaponModels);

    const idleClip = findClip(clips, ['Idle_A', 'Idle_B']);
    const runClip = findClip(clips, ['Running_A', 'Running_B', 'Walking_A', 'Walking_B']);
    if (idleClip || runClip) {
      const mixer = new AnimationMixer(model);
      const idle = idleClip ? mixer.clipAction(idleClip) : null;
      const run = runClip ? mixer.clipAction(runClip) : null;
      for (const action of [idle, run]) {
        if (action) {
          action.setLoop(LoopRepeat, Number.POSITIVE_INFINITY);
        }
      }
      idle?.play();
      animation = { mixer, idle, run, active: idle ? 'idle' : null };
    }
  } else {
    visual.add(buildFallbackBody(spec.height, spec.tint));
  }

  /* ------------------------------- attacks -------------------------------- */

  /** Seconds left in which a swing owns the body instead of idle / walk. */
  let attackLock = 0;
  /** The swing that is playing right now. */
  let attackAction: AnimationAction | null = null;
  /** How long the death animation needs (0.3 = no death clip available). */
  let deathLength = DEATH_TIME;

  /** One swing, picked from the family that fits the monster's weapon. */
  const playAttack = (): void => {
    if (!animation) {
      return;
    }
    const clip = pickAttackClip(combatClips, spec.attack);
    if (!clip) {
      return;
    }
    attackAction?.fadeOut(ATTACK_FADE);
    const action = animation.mixer.clipAction(clip);
    action.reset();
    action.setLoop(LoopOnce, 1);
    action.clampWhenFinished = false;
    action.timeScale = ATTACK_SPEED;
    action.fadeIn(ATTACK_FADE).play();
    animation.idle?.fadeOut(ATTACK_FADE);
    animation.run?.fadeOut(ATTACK_FADE);
    animation.active = null;
    attackAction = action;
    attackLock = Math.max(0.2, (clip.duration / ATTACK_SPEED) * 0.7);
  };

  /** A defeated skeleton falls over before it sinks into the floor. */
  const playDeath = (): void => {
    if (!animation) {
      deathLength = 0.3;
      return;
    }
    const clip = pickDeathClip(combatClips);
    if (!clip) {
      deathLength = DEATH_TIME;
      return;
    }
    attackAction?.fadeOut(0.05);
    animation.idle?.fadeOut(0.12);
    animation.run?.fadeOut(0.12);
    const action = animation.mixer.clipAction(clip);
    action.reset();
    action.setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.timeScale = 1;
    action.fadeIn(0.08).play();
    animation.active = null;
    deathLength = clip.duration;
  };

  // Soft blob shadow: cheap and it keeps the figure on the floor.
  const blob = new Mesh(
    new CircleGeometry(0.5, 20),
    new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.02;
  root.add(blob);

  const maxHealth = Math.max(1, Math.round(wardenHealth(spawn.boss) * spec.health));
  const bar = createHealthBar(spec.barWidth, spec.height);
  root.add(bar.group);

  const speed = WARDEN_SPEED * (spawn.boss ? BOSS_SPEED_FACTOR : 1) * spec.speed;
  const damagePerHit = WARDEN_DAMAGE * spec.damage;
  let posX = spawn.x;
  let posZ = spawn.z;
  let health = maxHealth;
  let alive = true;
  let gone = false;
  let yaw = Math.PI;
  let elapsed = 0;
  let deathTimer = 0;
  let attackTimer = WARDEN_ATTACK_INTERVAL * 0.6;
  let hitPulse = 0;
  let lunge = 0;
  // A tiny phase offset keeps a group of monsters from moving in lockstep.
  const phase = (spawn.x * 1.7 + spawn.z * 2.3) % (Math.PI * 2);
  if (animation) {
    animation.mixer.setTime(phase * 0.4);
  }

  const hit = (damage: number): boolean => {
    if (!alive) {
      return false;
    }
    health = Math.max(0, health - damage);
    hitPulse = HIT_TIME;
    bar.setRatio(health / maxHealth);
    if (health > 0) {
      return false;
    }
    alive = false;
    deathTimer = 0;
    bar.setVisible(false);
    playDeath();
    return true;
  };


  const update = (
    dt: number,
    hero: Point2,
    camera: WardenCamera,
    grid: DungeonGrid,
  ): number => {
    const step = Math.max(0, Math.min(dt, 0.05));

    // The bar always faces the camera, so it stays readable from any angle.
    bar.group.rotation.y = Math.atan2(camera.x - posX, camera.z - posZ);

    if (!alive) {
      // The skeleton falls over, then the corpse sinks away.
      if (root.visible) {
        deathTimer += step;
        if (animation) {
          animation.mixer.update(step);
        }
        const fadeStart = Math.max(0.2, deathLength - 0.25);
        if (deathTimer >= fadeStart) {
          const progress = Math.min(1, (deathTimer - fadeStart) / 0.25);
          root.scale.setScalar(Math.max(0.001, 1 - progress * 0.55));
          root.position.y = -progress * 0.18;
          if (progress >= 1) {
            root.visible = false;
            gone = true;
          }
        }
      }
      return 0;
    }

    elapsed += step;
    hitPulse = Math.max(0, hitPulse - step);
    lunge = Math.max(0, lunge - step);

    const dx = hero.x - posX;
    const dz = hero.z - posZ;
    const distance = Math.hypot(dx, dz);
    let damage = 0;
    let moving = false;

    if (distance < WARDEN_AGGRO_RANGE && distance > 0.0001) {
      const directionX = dx / distance;
      const directionZ = dz / distance;

      // Close the gap until melee range; wall sliding keeps the monster out of
      // the stone, exactly like the hero movement.
      if (distance > WARDEN_ATTACK_RANGE * 0.82) {
        const travel = speed * step;
        const fromX = posX;
        const fromZ = posZ;
        const moved = moveWithSliding(
          grid,
          posX,
          posZ,
          directionX * travel,
          directionZ * travel,
          WARDEN_RADIUS,
        );
        posX = moved.x;
        posZ = moved.z;
        moving = Math.hypot(posX - fromX, posZ - fromZ) > 0.0002;
      }

      attackTimer -= step;
      if (distance <= WARDEN_ATTACK_RANGE && attackTimer <= 0) {
        attackTimer = WARDEN_ATTACK_INTERVAL;
        damage = damagePerHit;
        lunge = LUNGE_TIME;
        // The swing animation is the hit: it starts exactly when damage lands.
        playAttack();
      }

      // Turn towards the hero (KayKit models look towards +Z).
      const targetYaw = Math.atan2(directionX, directionZ);
      let delta = targetYaw - yaw;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      yaw += delta * Math.min(1, 9 * step);
    } else if (distance >= WARDEN_AGGRO_RANGE) {
      // Outside the room the hero cannot be reached: idle and reset the swing.
      attackTimer = Math.max(attackTimer, WARDEN_ATTACK_INTERVAL * 0.5);
    }

    root.position.x = posX;
    root.position.z = posZ;
    root.rotation.y = yaw;

    if (animation) {
      // Real walk and idle clips from the KayKit library instead of a bob.
      if (attackLock > 0) {
        // A swing owns the body until it is nearly done.
        attackLock = Math.max(0, attackLock - step);
        if (attackLock === 0) {
          animation.active = null;
        }
      } else if (moving && animation.active !== 'run' && animation.run) {
        animation.run.reset().fadeIn(FADE_TIME).play();
        animation.idle?.fadeOut(FADE_TIME);
        animation.active = 'run';
      } else if (!moving && animation.active !== 'idle' && animation.idle) {
        animation.idle.reset().fadeIn(FADE_TIME).play();
        animation.run?.fadeOut(FADE_TIME);
        animation.active = 'idle';
      }
      if (animation.run && moving && attackLock === 0) {
        animation.run.timeScale = Math.min(1.6, Math.max(0.6, speed / WARDEN_SPEED));
      }
      animation.mixer.update(step);
    }

    // Hit squash and the forward lunge of an attack. The breathing bob only runs
    // on the stand-in body - the rig brings its own idle motion.
    const squash = hitPulse > 0 ? hitPulse / HIT_TIME : 0;
    const bob = animation ? 0 : Math.sin(elapsed * 2.6 + phase) * 0.022;
    // The swing animation already throws the body forward, so only a nudge is left.
    const lungeReach = animation ? 0.09 : 0.2;
    visual.position.y = bob - squash * 0.06;
    visual.position.z =
      lunge > 0 ? Math.sin((1 - lunge / LUNGE_TIME) * Math.PI) * lungeReach : 0;
    visual.scale.set(1 + squash * 0.07, 1 - squash * 0.09, 1 + squash * 0.07);

    return damage;
  };

  return {
    object: root,
    boss: spawn.boss,
    kind,
    get x() {
      return posX;
    },
    get z() {
      return posZ;
    },
    get alive() {
      return alive;
    },
    get gone() {
      return gone;
    },
    get health() {
      return health;
    },
    maxHealth,
    hit,
    update,
  };
}

/** Builds a whole group of monsters in parallel. */
export async function createWardens(spawns: readonly WardenSpawn[]): Promise<Warden[]> {
  return Promise.all(spawns.map((spawn) => createWarden(spawn)));
}

