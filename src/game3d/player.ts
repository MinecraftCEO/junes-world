/**
 * Dungeon Starter 3D - the player character.
 *
 * Loads the KayKit Knight, clones it with SkeletonUtils (so several characters
 * can share one source model later) and drives idle / run animations from the
 * shared Rig_Medium clips. If any of that is missing the player becomes a simple
 * coloured figure, and movement keeps working either way.
 */
import {
  AnimationMixer,
  Box3,
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  Group,
  LoopOnce,
  LoopRepeat,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import type { AnimationAction, AnimationClip, Object3D } from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { moveWithSliding } from '../core/grid';
import type { DungeonGrid } from '../core/grid';
import { attackStyleFor } from '../core/gear';
import type { AttackStyle, WeaponHold } from '../core/gear';
import type { MoveVector } from '../core/input';
import { loadCombatClips, pickAttackClip } from './combatClips';
import { loadGltf, findClip, UNIT_ASSET_PATHS } from './kaykit';
import { equipWeapons, loadWeaponModels, unequipWeapons } from './weapons';

export const PLAYER_RADIUS = 0.32;
export const PLAYER_HEIGHT = 1.75;

/** Big halls are wide, so the hero walks a little faster than in the first demo. */
const MOVE_SPEED = 5.6;
const ACCELERATION = 18;
const TURN_SPEED = 14;
const RUN_THRESHOLD = 0.18;
const FADE_TIME = 0.18;
/** Attack clips play a little faster than they were recorded. */
const ATTACK_SPEED = 1.25;
/** Cross fade into and out of an attack (seconds). */
const ATTACK_FADE = 0.07;

export interface Player {
  /** Root object: add it to the scene and read its live position. */
  readonly object: Group;
  readonly position: Vector3;
  /** Facing of the character in radians (0 = looking south / +Z). */
  readonly facing: number;
  readonly usedFallbackModel: boolean;
  /** Animation clips that were actually found (printed once on start). */
  readonly clipNames: readonly string[];
  update(dt: number, move: MoveVector): void;
  /** The room the hero may walk in. Rooms are swapped, so this is not final. */
  setGrid(grid: DungeonGrid): void;
  /** Puts the hero at a spot and stops all momentum (room change, respawn). */
  teleport(x: number, z: number): void;
  /**
   * Scales the walking speed (race bonus, e.g. Otherworlder +8 % = 1.08).
   * 1 is the normal speed.
   */
  setSpeedMultiplier(multiplier: number): void;
  /**
   * Puts the weapons of the character's class into its hands. Works for the real
   * KayKit knight only - the fallback figure has no hand sockets.
   */
  setWeapon(holds: readonly WeaponHold[]): Promise<void>;
  /**
   * Plays one attack animation. Without a style the weapons decide (bow, one
   * handed, two handed, dual wield or magic); heal and shield casts pass 'magic'
   * so the hero raises a hand instead of swinging a sword.
   */
  playAttack(style?: AttackStyle): void;
}

interface AnimationSet {
  mixer: AnimationMixer;
  idle: AnimationAction | null;
  run: AnimationAction | null;
  active: 'idle' | 'run' | null;
}

/** Simple stand-in used when the KayKit character cannot be loaded. */
function buildFallbackFigure(): Group {
  const figure = new Group();
  figure.name = 'player-fallback';

  const bodyMaterial = new MeshStandardMaterial({ color: 0x4f74c8, roughness: 0.55, metalness: 0.15 });
  const skinMaterial = new MeshStandardMaterial({ color: 0xd9b08c, roughness: 0.75, metalness: 0.02 });
  const darkMaterial = new MeshStandardMaterial({ color: 0x1b1f2a, roughness: 0.5, metalness: 0.4 });

  const body = new Mesh(new CylinderGeometry(0.26, 0.32, 0.95, 14), bodyMaterial);
  body.position.y = 0.55;
  body.castShadow = true;
  figure.add(body);

  const head = new Mesh(new SphereGeometry(0.21, 16, 12), skinMaterial);
  head.position.y = 1.2;
  head.castShadow = true;
  figure.add(head);

  // The visor makes the facing direction obvious, like the KayKit knight.
  const visor = new Mesh(new BoxGeometry(0.28, 0.08, 0.06), darkMaterial);
  visor.position.set(0, 1.23, 0.2);
  figure.add(visor);

  return figure;
}

interface CharacterSource {
  object: Object3D;
  clips: AnimationClip[];
  fallback: boolean;
}

async function loadCharacter(): Promise<CharacterSource> {
  const knight = await loadGltf(UNIT_ASSET_PATHS.knight);
  if (!knight) {
    return { object: buildFallbackFigure(), clips: [], fallback: true };
  }

  // SkeletonUtils.clone keeps the skeleton intact when one source model is used
  // more than once (companions, enemies and respawns come in later steps).
  const model = SkeletonUtils.clone(knight.scene);
  model.traverse((child) => {
    if ((child as Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = false;
    }
  });

  const bounds = new Box3().setFromObject(model);
  const size = bounds.getSize(new Vector3());
  if (size.y > 0.001) {
    const scale = PLAYER_HEIGHT / size.y;
    model.scale.setScalar(scale);
    // Put the feet exactly on the floor.
    model.position.y = -bounds.min.y * scale;
  }

  const clips: AnimationClip[] = [];
  for (const url of [UNIT_ASSET_PATHS.idleClips, UNIT_ASSET_PATHS.movementClips]) {
    const library = await loadGltf(url);
    if (library) {
      clips.push(...library.animations);
    }
  }

  return { object: model, clips, fallback: false };
}

/** Creates the player. The room grid is handed over once the first room exists. */
export async function createPlayer(): Promise<Player> {
  const root = new Group();
  root.name = 'player';

  const { object: character, clips, fallback } = await loadCharacter();
  root.add(character);

  // Soft blob shadow: cheap, and it keeps the figure grounded on low shadow maps.
  const blob = new Mesh(
    new CircleGeometry(0.46, 22),
    new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.02;
  root.add(blob);

  const idleClip = findClip(clips, ['Idle_A', 'Idle_B']);
  const runClip = findClip(clips, ['Running_A', 'Running_B', 'Walking_A', 'Walking_B']);

  let animation: AnimationSet | null = null;
  if (clips.length > 0) {
    const mixer = new AnimationMixer(character);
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

  const velocity = new Vector3();
  const desiredVelocity = new Vector3();
  const position = root.position;
  /** Grid of the room the hero is standing in (set by the dungeon run). */
  let grid: DungeonGrid | null = null;
  /** Walking speed multiplier from the character's race. */
  let speedMultiplier = 1;

  const setSpeedMultiplier = (multiplier: number): void => {
    speedMultiplier = Math.min(2, Math.max(0.4, multiplier));
  };

  /** Weapons currently hanging in the hands (replaced on the next change). */
  let equipped: Object3D[] = [];
  /** Guards against an older model load finishing after a newer one. */
  let weaponRequest = 0;

  /**
   * Puts the class weapons into the hands. The knight is scaled inside the root,
   * so the weapons follow that scale automatically - and because every weapon is
   * a clone of one cached scene, geometry and material are shared with the
   * skeletons that carry the same blade.
   */
  const setWeapon = async (holds: readonly WeaponHold[]): Promise<void> => {
    const request = (weaponRequest += 1);
    const models = fallback || holds.length === 0 ? null : await loadWeaponModels();
    if (request !== weaponRequest) {
      return;
    }
    unequipWeapons(equipped);
    equipped = models ? equipWeapons(character, holds, models) : [];
    attackStyle = attackStyleFor(holds);
  };

  /* ------------------------------- attacks -------------------------------- */

  /** Which swing family the current class weapons use. */
  let attackStyle: AttackStyle = 'oneHanded';
  /** The attack clip that is playing right now. */
  let attackAction: AnimationAction | null = null;
  /** Seconds left in which an attack owns the body instead of idle / run. */
  let attackLock = 0;
  /** Combat clips arrive in the background; a cast before that has no swing. */
  let combatClips: ReadonlyMap<string, AnimationClip> | null = null;
  void loadCombatClips().then((loaded) => {
    combatClips = loaded;
  });

  const playAttack = (style?: AttackStyle): void => {
    if (!animation || !combatClips) {
      return;
    }
    const clip = pickAttackClip(combatClips, style ?? attackStyle);
    if (!clip) {
      return;
    }
    // Fade the previous swing out, so two quick casts do not blend into mush.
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
    // Hand the body back shortly before the clip ends, so walking resumes.
    attackLock = Math.max(0.18, (clip.duration / ATTACK_SPEED) * 0.8);
  };

  const setGrid = (next: DungeonGrid): void => {
    grid = next;
  };

  const teleport = (x: number, z: number): void => {
    position.set(x, 0, z);
    velocity.set(0, 0, 0);
    desiredVelocity.set(0, 0, 0);
  };

  const update = (dt: number, move: MoveVector): void => {
    const step = Math.max(0, Math.min(dt, 0.05));

    desiredVelocity.set(move.x * MOVE_SPEED * speedMultiplier, 0, move.z * MOVE_SPEED * speedMultiplier);
    const blend = 1 - Math.exp(-ACCELERATION * Math.max(0.0001, step));
    velocity.lerp(desiredVelocity, blend);
    if (velocity.lengthSq() < 0.0004) {
      velocity.set(0, 0, 0);
    }

    // Circle against tile collision with sliding, resolved per axis. Without a
    // grid (still loading) the hero simply stands still.
    if (grid) {
      const result = moveWithSliding(
        grid,
        position.x,
        position.z,
        velocity.x * step,
        velocity.z * step,
        PLAYER_RADIUS,
      );
      position.x = result.x;
      position.z = result.z;
      if (result.blockedX) {
        velocity.x = 0;
      }
      if (result.blockedZ) {
        velocity.z = 0;
      }
    }

    const speed = Math.hypot(velocity.x, velocity.z);
    if (speed > 0.05) {
      // KayKit models look towards +Z, so the yaw comes straight from the velocity.
      const targetYaw = Math.atan2(velocity.x, velocity.z);
      let delta = targetYaw - character.rotation.y;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      character.rotation.y += delta * Math.min(1, TURN_SPEED * step);
    }

    if (animation) {
      const moving = speed > RUN_THRESHOLD;
      if (attackLock > 0) {
        // A swing owns the body until it is nearly done; walking resumes after.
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
        animation.run.timeScale = Math.min(1.6, Math.max(0.6, speed / MOVE_SPEED));
      }
      animation.mixer.update(step);
    }
  };

  return {
    object: root,
    position,
    get facing() {
      return character.rotation.y;
    },
    usedFallbackModel: fallback,
    clipNames: [idleClip?.name, runClip?.name].filter((name): name is string => Boolean(name)),
    update,
    setGrid,
    teleport,
    setSpeedMultiplier,
    setWeapon,
    playAttack,
  };
}
