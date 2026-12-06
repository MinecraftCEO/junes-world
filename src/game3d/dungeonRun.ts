/**
 * Dungeon Starter 3D - the dungeon run.
 *
 * Owns everything that happens between two portals:
 * - the floor plan (start room, 10..25 buffer rooms, boss room) and the
 *   procedural blueprint of every room on it,
 * - the room that is currently in the scene (only ever one),
 * - the wardens of that room and the gate rule ("all wardens down = gate open"),
 * - the portals (next floor, previous floor, town placeholder),
 * - hero health, skill cooldowns and the respawn after a death,
 * - the floor map for the minimap (which rooms are already visited).
 *
 * The scene only ever holds one room, so a phone renders the walls and floor of a
 * single room instead of a whole floor. Changing rooms therefore rebuilds the
 * room and is wrapped in a short screen fade.
 */
import type { Group, Scene } from 'three';
import { autoFightDamage, autoFightIncoming, pickAutoFightSkill } from '../core/autoFight';
import {
  GATE_CLEAR_HEAL,
  PLAYER_MAX_HEALTH,
  RESPAWN_INVULNERABLE,
  clampHealth,
  selectTargets,
} from '../core/combat';
import type { FloorAddress, FloorPlan, RoomPlan } from '../core/dungeon';
import {
  createFloorPlan,
  createRng,
  floorSeed,
  nextFloor,
  previousFloor,
  FLOORS_PER_BIOME,
} from '../core/dungeon';
import { moveWithSliding } from '../core/grid';
import type { DungeonGrid, Point2 } from '../core/grid';
import { createFloorLayout, createRoomBlueprint } from '../core/roomLayout';
import type { FloorLayout, RoomBlueprint } from '../core/roomLayout';
import { STARTER_SKILLS } from '../core/skills';
import type { SkillDefinition } from '../core/skills';
import { BASE_STATS, effectiveCooldown, healAmount, mitigate, rollDamage } from '../core/stats';
import type { CharacterStats } from '../core/stats';
import { insideDoorZone, northDoorZone, southDoorZone } from '../core/trigger';
import type { DoorZone } from '../core/trigger';
import type { MinimapFloor, MinimapRoom } from '../ui/minimap';
import type { Fade } from '../ui/fade';
import { buildRoomDecor } from './decor';
import type { CastEffect } from './effects';
import { FX_COLORS } from './effects';
import type { PropModels, RoomModels } from './kaykit';
import { PLAYER_RADIUS } from './player';
import type { Player } from './player';
import { createPortal } from './portal';
import type { Portal } from './portal';
import { buildRoom } from './room';
import type { RoomBuild, RoomOptions } from './room';
import { createWardens } from './warden';
import type { Warden, WardenSpawn } from './warden';

/** What the HUD shows about the run: floor, room and the state of the gate. */
export interface RunStatus {
  readonly floorLabel: string;
  readonly roomLabel: string;
  readonly gateLabel: string;
  readonly gateState: 'none' | 'locked' | 'open';
}

export interface DungeonHost {
  readonly scene: Scene;
  readonly fade: Fade;
  /** New room layout: camera pull-in and room extent both need it. */
  setRoomGrid(grid: DungeonGrid): void;
  /** Whole floor for the minimap (visited / not visited rooms). */
  setFloorMap(floor: MinimapFloor): void;
  setStatus(status: RunStatus): void;
  setHealth(health: number, maxHealth: number): void;
  showBanner(title: string, subtitle: string): void;
  flashDamage(): void;
  /** Plays the effect family of one cast (shape and colour come from the skill). */
  showCastEffect(cast: CastEffect): void;
  /** Plain ring on the floor - a gate giving way, not a skill. */
  showSkillEffect(color: number, x: number, z: number, size: number): void;
  /** Flash on a warden that just lost health; a kill flashes bigger. */
  showHitEffect(x: number, z: number, killed: boolean): void;
  /**
   * A gate just opened, so the room is cleared. `boss` is true when the guardian
   * of the floor fell - that is where talent points come from.
   */
  onRoomCleared?(boss: boolean): void;
}

export interface DungeonRun {
  readonly status: RunStatus;
  /** Index of the room the hero is in (0 = start room). */
  readonly roomIndex: number;
  /** Runs wardens, portals, gate checks and the door / portal triggers. */
  update(dt: number, camera: Point2): void;
  /** Applies a skill; false when it is still cooling down (HUD shows nothing). */
  castSkill(index: number): boolean;
  /** Applies the character stats (race + talents): health, damage, healing,
   * cooldowns and incoming damage. The run is at full health afterwards, unless
   * `keepHealth` is set (a talent bought mid-run keeps the same share of the bar). */
  setStats(stats: CharacterStats, options?: { readonly keepHealth?: boolean }): void;
  /** Swaps the six skill buttons of the run to the kit of a class + tree. */
  setLoadout(skills: readonly SkillDefinition[]): void;
  /** True while auto fight fires the skills for the hero. */
  readonly autoFight: boolean;
  /**
   * Auto fight plays the skills by itself. The handicap is part of the deal:
   * half damage dealt, double damage taken.
   */
  setAutoFight(enabled: boolean): void;
  /** Nearest living warden of the room, so auto fight can walk towards it. */
  nearestWarden(): Point2 | null;
  /**
   * Where auto fight walks when the room holds no warden: through the open north
   * gate or into the portal that leads on. Null when there is nowhere to go.
   */
  autoFightExit(): Point2 | null;
  /** The dark lid above the room only exists for the 3D camera. */
  setCeilingVisible(visible: boolean): void;
}

/** Duration of the fade between two rooms in milliseconds. */
const FADE_OUT_MS = 220;
const FADE_IN_MS = 260;

function labelFor(plan: FloorPlan, planRoom: RoomPlan): string {
  if (planRoom.kind === 'start') {
    return 'Start Hall';
  }
  if (planRoom.kind === 'end') {
    return 'Boss Hall';
  }
  return `Buffer ${planRoom.index} / ${plan.bufferCount}`;
}

function floorLabelFor(address: FloorAddress): string {
  return `Biome ${address.biome} - Floor ${address.floor} / ${FLOORS_PER_BIOME}`;
}

/** Deterministic seed of one room: same floor, same room, same layout. */
function seedFor(address: FloorAddress, index: number): number {
  return Math.abs(floorSeed(address.biome, address.floor) + index * 7919) % 1_000_000;
}

/** Builds the blueprint of every room of a floor (fast enough to do at once). */
function createBlueprints(plan: FloorPlan, address: FloorAddress): RoomBlueprint[] {
  return plan.rooms.map((room) => createRoomBlueprint(seedFor(address, room.index), room.kind));
}

export async function createDungeonRun(
  host: DungeonHost,
  player: Player,
  models: RoomModels,
  props: PropModels,
): Promise<DungeonRun> {
  let address: FloorAddress = { biome: 1, floor: 1 };
  let plan = createFloorPlan(address.biome, address.floor);
  let blueprints = createBlueprints(plan, address);
  let layout: FloorLayout = createFloorLayout(blueprints);
  let roomIndex = 0;
  /** Rooms of the current floor whose gate is already open. */
  const cleared = new Set<number>();
  /** Rooms of the current floor the hero has already been in. */
  const visited = new Set<number>();

  let room: RoomBuild | null = null;
  let decorGroup: Group | null = null;
  /** Frees the atmosphere buffers of the decor group (instanced meshes). */
  let decorDispose: (() => void) | null = null;
  let wardens: Warden[] = [];
  let portals: Portal[] = [];
  /** Was the hero inside this portal during the last frame? */
  const portalLatches = new Map<string, boolean>();
  let northZone: DoorZone | null = null;
  let southZone: DoorZone | null = null;

  let health = PLAYER_MAX_HEALTH;
  /** Max health of the current character (race bonus raises it). */
  let maxHealth = PLAYER_MAX_HEALTH;
  /** Combat values of the current character. */
  let stats: CharacterStats = BASE_STATS;
  let invulnerable = 0;
  let busy = false;
  let autoFighting = false;
  let insideNorth = false;
  let insideSouth = false;
  let lastAliveCount = -1;
  /** The six buttons of the current character (class + talent tree). */
  let loadout: readonly SkillDefinition[] = STARTER_SKILLS;
  let cooldowns = STARTER_SKILLS.map(() => 0);

  let status: RunStatus = {
    floorLabel: floorLabelFor(address),
    roomLabel: 'Start Hall',
    gateLabel: 'Loading',
    gateState: 'none',
  };

  const planRoom = (): RoomPlan | null => plan.rooms[roomIndex] ?? null;
  const blueprintOf = (index: number): RoomBlueprint | null => blueprints[index] ?? null;

  const optionsFor = (index: number, target: RoomPlan): RoomOptions => {
    const blueprint = blueprintOf(index);
    if (!blueprint) {
      throw new Error(`Room ${index} has no blueprint`);
    }
    const seed = seedFor(address, index) % 1000;
    if (target.kind === 'start') {
      return { blueprint, northDoor: 'open', southDoor: 'none', seed };
    }
    if (target.kind === 'end') {
      return { blueprint, northDoor: 'none', southDoor: 'open', seed };
    }
    return {
      blueprint,
      northDoor: cleared.has(index) ? 'open' : 'locked',
      southDoor: 'open',
      seed,
    };
  };

  /** Warden spots come from the blueprint, so they always sit on free floor. */
  const spawnsFor = (index: number, target: RoomPlan): WardenSpawn[] => {
    const blueprint = blueprintOf(index);
    if (!blueprint || target.wardenCount <= 0) {
      return [];
    }
    if (target.boss) {
      return [{ x: blueprint.bossSpot.x, z: blueprint.bossSpot.z, boss: true }];
    }
    const rng = createRng(seedFor(address, index) + 17);
    const shuffled = [...blueprint.wardenSpots];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const swap = Math.floor(rng() * (i + 1));
      const temporary = shuffled[i]!;
      shuffled[i] = shuffled[swap]!;
      shuffled[swap] = temporary;
    }
    return shuffled
      .slice(0, target.wardenCount)
      .map((spot) => ({ x: spot.x, z: spot.z, boss: false }));
  };

  const buildPortals = (index: number, target: RoomPlan, built: RoomBuild): Portal[] => {
    const spots = blueprintOf(index)?.portalSpots ?? [];
    if (target.kind === 'start') {
      const back = previousFloor(address.biome, address.floor);
      const list: Portal[] = [];
      const left = spots[0];
      const right = spots[1];
      if (left) {
        list.push(createPortal('previous-floor', left.x, left.z, back !== null));
      }
      if (right) {
        list.push(createPortal('town', right.x, right.z, false));
      }
      return list;
    }
    if (target.kind === 'end') {
      const spot = spots[0];
      return spot ? [createPortal('next-floor', spot.x, spot.z, built.northDoorOpen)] : [];
    }
    return [];
  };

  const updateStatus = (): void => {
    const target = planRoom();
    if (!target || !room) {
      return;
    }
    const aliveCount = wardens.filter((warden) => warden.alive).length;
    let gateLabel: string;
    let gateState: RunStatus['gateState'];

    if (target.kind === 'start') {
      gateLabel = 'North exit open';
      gateState = 'open';
    } else if (room.northDoorOpen) {
      gateLabel = target.kind === 'end' ? 'Portal open' : 'Gate open';
      gateState = 'open';
    } else if (target.boss) {
      gateLabel = 'Boss guards the portal';
      gateState = 'locked';
    } else {
      gateLabel = `Gate: ${aliveCount} warden${aliveCount === 1 ? '' : 's'} left`;
      gateState = 'locked';
    }

    status = {
      floorLabel: floorLabelFor(address),
      roomLabel: labelFor(plan, target),
      gateLabel,
      gateState,
    };
    host.setStatus(status);
  };

  /** Hands the whole floor plan (visited colours, gates, corridors) to the map. */
  const publishFloorMap = (): void => {
    const rooms: MinimapRoom[] = [];
    for (const entry of layout.rooms) {
      const blueprint = blueprintOf(entry.index);
      if (!blueprint) {
        continue;
      }
      rooms.push({
        ...entry,
        visited: visited.has(entry.index),
        current: entry.index === roomIndex,
        gateOpen: cleared.has(entry.index) || (entry.index === roomIndex && room?.northDoorOpen === true),
        blueprint,
      });
    }
    const current = layout.rooms[roomIndex] ?? null;
    host.setFloorMap({
      width: layout.width,
      height: layout.height,
      rooms,
      corridors: layout.corridors,
      currentX: current?.x ?? 0,
      currentY: current?.y ?? 0,
      currentRows: current?.rows ?? 1,
    });
  };

  const disposeRoom = (): void => {
    if (room) {
      room.dispose();
      host.scene.remove(room.group);
      room = null;
    }
    if (decorGroup) {
      decorDispose?.();
      decorDispose = null;
      host.scene.remove(decorGroup);
      decorGroup = null;
    }
    for (const warden of wardens) {
      host.scene.remove(warden.object);
    }
    for (const portal of portals) {
      host.scene.remove(portal.group);
    }
    wardens = [];
    portals = [];
    portalLatches.clear();
    northZone = null;
    southZone = null;
    // Geometries and materials belong to the shared templates, so removing the
    // groups is the whole cleanup - nothing has to be disposed here.
  };

  const openGate = (): void => {
    if (!room || room.northDoorOpen) {
      return;
    }
    const target = planRoom();
    room.openNorthDoor();
    // A violet ring marks the moment the gate gives way.
    const doorway = room.northDoorway;
    if (doorway) {
      host.showSkillEffect(FX_COLORS.gate, doorway.centerX, doorway.row + 0.5, 3.4);
    }
    cleared.add(roomIndex);
    health = clampHealth(health + GATE_CLEAR_HEAL, maxHealth);
    host.setHealth(health, maxHealth);
    // The room is cleared: this is where the hero earns talent points.
    host.onRoomCleared?.(target?.boss === true);
    for (const portal of portals) {
      if (portal.kind === 'next-floor') {
        portal.setEnabled(true);
      }
    }
    host.showBanner(
      target?.boss ? 'Guardian slain' : 'Gate unlocked',
      target?.boss
        ? 'The portal to the next floor is awake.'
        : 'The north gate sinks into the floor.',
    );
    updateStatus();
    publishFloorMap();
  };

  /** Rebuilds the whole scene for one room and places the hero. */
  const enterRoom = async (index: number): Promise<void> => {
    const target = plan.rooms[index];
    if (!target) {
      return;
    }
    roomIndex = index;
    disposeRoom();

    const built = buildRoom(models, optionsFor(index, target));
    // A revisited room stays cleared: gate open, boss portal awake.
    if (cleared.has(index)) {
      built.openNorthDoor();
    }
    room = built;
    host.scene.add(built.group);

    const decor = buildRoomDecor(props, built.grid, built.blueprint);
    decorGroup = decor.group;
    decorDispose = decor.dispose;
    host.scene.add(decorGroup);

    portals = buildPortals(index, target, built);
    for (const portal of portals) {
      host.scene.add(portal.group);
    }

    const spawnPoints = cleared.has(index) ? [] : spawnsFor(index, target);
    wardens = await createWardens(spawnPoints);
    for (const warden of wardens) {
      host.scene.add(warden.object);
    }

    northZone = built.northDoorway ? northDoorZone(built.northDoorway.centerX) : null;
    southZone = built.southDoorway
      ? southDoorZone(built.southDoorway.centerX, built.grid.rows)
      : null;

    visited.add(index);
    host.setRoomGrid(built.grid);
    player.setGrid(built.grid);
    player.teleport(built.spawn.x, built.spawn.z);
    publishFloorMap();

    // A fresh spawn must never count as "walked into the doorway".
    insideNorth =
      northZone !== null && insideDoorZone(built.spawn.x, built.spawn.z, northZone);
    insideSouth =
      southZone !== null && insideDoorZone(built.spawn.x, built.spawn.z, southZone);

    lastAliveCount = -1;
    host.setHealth(health, maxHealth);
    updateStatus();

    if (target.kind === 'start') {
      host.showBanner(
        `Floor ${address.floor}`,
        `${plan.bufferCount} rooms and a guardian stand between you and the next floor.`,
      );
    } else if (target.kind === 'end') {
      host.showBanner('Boss Hall', 'The floor guardian holds the portal - cut it down.');
    } else if (spawnPoints.length === 0) {
      host.showBanner(labelFor(plan, target), 'Already cleared, the gate stands open.');
    } else {
      host.showBanner(
        labelFor(plan, target),
        `${spawnPoints.length} wardens block the north gate.`,
      );
    }
  };

  /** Fades out, swaps the room (or the whole floor) and fades back in. */
  const travel = async (nextAddress: FloorAddress, index: number): Promise<void> => {
    if (busy) {
      return;
    }
    busy = true;
    try {
      await host.fade.toBlack(FADE_OUT_MS);

      if (nextAddress.floor !== address.floor || nextAddress.biome !== address.biome) {
        address = { biome: nextAddress.biome, floor: nextAddress.floor };
        plan = createFloorPlan(address.biome, address.floor);
        blueprints = createBlueprints(plan, address);
        layout = createFloorLayout(blueprints);
        cleared.clear();
        visited.clear();
      }

      await enterRoom(index);
    } catch (error) {
      // A broken room must never lock the run: report it and carry on.
      console.error('[DungeonStarter] Room change failed.', error);
    } finally {
      await host.fade.fromBlack(FADE_IN_MS);
      busy = false;
    }
  };

  /** Death sends the hero back to the entry hall of the current floor. */
  const die = (): void => {
    if (busy) {
      return;
    }
    host.showBanner('You died', 'You wake up in the entry hall of this floor.');
    health = maxHealth;
    host.setHealth(health, maxHealth);
    void travel(address, 0).then(() => {
      invulnerable = RESPAWN_INVULNERABLE;
    });
  };

  const update = (dt: number, camera: Point2): void => {
    const built = room;
    if (!built) {
      return;
    }
    built.update(dt);
    for (const portal of portals) {
      portal.update(dt);
    }
    if (invulnerable > 0) {
      invulnerable = Math.max(0, invulnerable - dt);
    }
    for (let index = 0; index < cooldowns.length; index += 1) {
      cooldowns[index] = Math.max(0, (cooldowns[index] ?? 0) - dt);
    }

    const hero = { x: player.position.x, z: player.position.z };
    let incoming = 0;
    let aliveCount = 0;
    for (const warden of wardens) {
      if (warden.gone) {
        if (warden.object.parent) {
          host.scene.remove(warden.object);
        }
        continue;
      }
      incoming += warden.update(dt, hero, camera, built.grid);
      if (warden.alive) {
        aliveCount += 1;
      }
    }

    // Auto fight: the run presses the skill buttons instead of the player. The
    // handicap is paid on every hit, so all damage runs through the factors.
    if (autoFighting && !busy && health > 0) {
      const living = wardens.filter((warden) => warden.alive);
      if (living.length > 0) {
        const pick = pickAutoFightSkill(
          loadout,
          cooldowns,
          hero,
          living.map((warden) => ({ x: warden.x, z: warden.z })),
          health / maxHealth,
        );
        if (pick >= 0) {
          castSkill(pick);
        }
      }
    }

    if (incoming > 0 && invulnerable <= 0) {
      health = clampHealth(health - mitigate(stats, autoFightIncoming(incoming, autoFighting)), maxHealth);
      host.setHealth(health, maxHealth);
      host.flashDamage();
      if (health <= 0) {
        die();
      }
    }

    const target = planRoom();
    if (target && target.wardenCount > 0 && !built.northDoorOpen && aliveCount === 0) {
      openGate();
    }
    if (aliveCount !== lastAliveCount) {
      lastAliveCount = aliveCount;
      updateStatus();
    }

    /* ------------------------ door and portal triggers ----------------------- */

    const northNow = northZone !== null && insideDoorZone(hero.x, hero.z, northZone);
    const southNow = southZone !== null && insideDoorZone(hero.x, hero.z, southZone);
    const northEdge = northNow && !insideNorth;
    const southEdge = southNow && !insideSouth;
    insideNorth = northNow;
    insideSouth = southNow;

    const enteredPortals: Portal[] = [];
    for (const portal of portals) {
      const inside = Math.hypot(hero.x - portal.x, hero.z - portal.z) < portal.radius;
      const wasInside = portalLatches.get(portal.kind) ?? false;
      portalLatches.set(portal.kind, inside);
      if (inside && !wasInside) {
        enteredPortals.push(portal);
      }
    }

    if (busy || health <= 0) {
      return;
    }

    if (northEdge) {
      void travel(address, roomIndex + 1);
      return;
    }
    if (southEdge) {
      void travel(address, roomIndex - 1);
      return;
    }

    for (const portal of enteredPortals) {
      if (portal.kind === 'town') {
        host.showBanner(
          'Town portal',
          'The town is not built yet - this gate stays dark for now.',
        );
        continue;
      }
      if (!portal.enabled) {
        host.showBanner(
          portal.kind === 'previous-floor' ? 'No floor below' : 'Portal sealed',
          portal.kind === 'previous-floor'
            ? 'This is the first floor: there is nothing to go back to.'
            : 'Defeat the guardian to wake the portal.',
        );
        continue;
      }
      if (portal.kind === 'next-floor') {
        void travel(nextFloor(address.biome, address.floor), 0);
        return;
      }
      const back = previousFloor(address.biome, address.floor);
      if (back) {
        void travel(back, 0);
        return;
      }
    }
  };

  const castSkill = (index: number): boolean => {
    const built = room;
    const skill = loadout[index];
    if (!built || !skill || busy || health <= 0) {
      return false;
    }
    if ((cooldowns[index] ?? 0) > 0) {
      return false;
    }
    cooldowns[index] = effectiveCooldown(stats, skill.cooldown);

    const startX = player.position.x;
    const startZ = player.position.z;
    const facing = player.facing;

    /* The heal comes first: it moves the health bar, not the hero. */
    if (skill.heal > 0) {
      health = clampHealth(health + healAmount(stats, skill.heal), maxHealth);
      host.setHealth(health, maxHealth);
      // A heal skill carries its own picture (light climbing up); every other
      // skill gets the green light as a second layer on top of its cast.
      if (skill.fx !== 'heal') {
        host.showCastEffect({
          fx: 'heal',
          color: skill.fxColor,
          x: startX,
          z: startZ,
          facing,
          size: 2.2,
          targets: [],
        });
      }
    }

    /* A dash moves the hero, so the after images stay on the way. */
    if (skill.dash > 0) {
      const moved = moveWithSliding(
        built.grid,
        startX,
        startZ,
        Math.sin(facing) * skill.dash,
        Math.cos(facing) * skill.dash,
        PLAYER_RADIUS,
      );
      player.teleport(moved.x, moved.z);
      const trail: Point2[] = [];
      const steps = 5;
      for (let step = 1; step <= steps; step += 1) {
        const part = step / steps;
        trail.push({
          x: startX + (moved.x - startX) * part,
          z: startZ + (moved.z - startZ) * part,
        });
      }
      host.showCastEffect({
        fx: 'dash',
        color: skill.fxColor,
        extra: skill.extra,
        x: startX,
        z: startZ,
        facing,
        size: skill.dash,
        targets: trail,
      });
    }

    // The dash may have moved the hero: the swing happens where he stands now.
    const heroX = player.position.x;
    const heroZ = player.position.z;

    if (skill.damage > 0) {
      const living = wardens.filter((warden) => warden.alive);
      const targets = selectTargets(
        { x: heroX, z: heroZ },
        living.map((warden) => ({ x: warden.x, z: warden.z })),
        skill.range,
        skill.maxTargets,
      );
      const hits = targets
        .map((targetIndex) => living[targetIndex])
        .filter((warden): warden is Warden => warden !== undefined);
      // The cast itself: shape and colour of this very skill, aimed at the spots
      // it lands on (bolts fly there, rays connect, rays hit the last six).
      host.showCastEffect({
        fx: skill.fx,
        color: skill.fxColor,
        extra: skill.extra,
        x: heroX,
        z: heroZ,
        facing,
        size: Math.min(6.4, Math.max(1.6, skill.range)),
        targets: hits.map((warden) => ({ x: warden.x, z: warden.z })),
      });
      // One roll per cast: every target of this swing takes the same hit.
      const hit = rollDamage(stats, autoFightDamage(skill.damage, autoFighting), Math.random());
      for (const warden of hits) {
        const killed = warden.hit(hit.damage);
        host.showHitEffect(warden.x, warden.z, killed);
      }
      return true;
    }

    /* A skill without damage (heal, shield, dash) still needs its picture. */
    if (skill.fx === 'heal' || skill.fx === 'shield') {
      host.showCastEffect({
        fx: skill.fx,
        color: skill.fxColor,
        extra: skill.extra,
        x: heroX,
        z: heroZ,
        facing,
        size: 2.2,
        targets: [],
      });
    }

    return true;
  };

  /**
   * Nearest living warden of the room - auto fight walks into reach with it.
   * Null when the room holds no warden any more.
   */
  const nearestWarden = (): Point2 | null => {
    let nearest: Point2 | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const warden of wardens) {
      if (!warden.alive) {
        continue;
      }
      const distance = Math.hypot(warden.x - player.position.x, warden.z - player.position.z);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = { x: warden.x, z: warden.z };
      }
    }
    return nearest;
  };

  /** z just inside the north doorway, so the trigger really fires. */
  const NORTH_DOOR_WALK_Z = 0.35;

  /**
   * Where auto fight walks when no warden is left: north through the open gate,
   * otherwise into the portal that leads on. Null when there is nowhere to go.
   */
  const autoFightExit = (): Point2 | null => {
    const built = room;
    if (!built) {
      return null;
    }
    if (built.northDoorway && built.northDoorOpen) {
      return { x: built.northDoorway.centerX, z: NORTH_DOOR_WALK_Z };
    }
    const onward = portals.find((portal) => portal.enabled && portal.kind !== 'town');
    return onward ? { x: onward.x, z: onward.z } : null;
  };

  await enterRoom(0);

  return {
    get status() {
      return status;
    },
    get roomIndex() {
      return roomIndex;
    },
    get autoFight() {
      return autoFighting;
    },
    setAutoFight: (enabled: boolean) => {
      autoFighting = enabled;
    },
    setStats: (next: CharacterStats, options?: { readonly keepHealth?: boolean }) => {
      const previousMax = maxHealth;
      stats = next;
      maxHealth = next.maxHealth;
      if (options?.keepHealth && previousMax > 0) {
        // A talent bought mid-run is not a free heal: the same share of the bar
        // simply gets bigger (or smaller).
        health = clampHealth((health / previousMax) * maxHealth, maxHealth);
      } else {
        health = maxHealth;
        for (let index = 0; index < cooldowns.length; index += 1) {
          cooldowns[index] = 0;
        }
      }
      host.setHealth(health, maxHealth);
      console.info(
        `[DungeonStarter] stats applied: ${maxHealth} hp, ` +
          `${Math.round(next.damageMultiplier * 100)} % damage, ` +
          `${Math.round(next.critChance * 100)} % crit, ` +
          `${Math.round(next.cooldownSpeed * 100)} % cooldown speed, ` +
          `${Math.round(next.damageTakenMultiplier * 100)} % damage taken`,
      );
    },
    setLoadout: (skills: readonly SkillDefinition[]) => {
      loadout = skills.length === 6 ? skills : STARTER_SKILLS;
      cooldowns = loadout.map(() => 0);
      console.info(
        `[DungeonStarter] loadout applied: ${loadout.map((skill) => skill.name).join(', ')}`,
      );
    },
    nearestWarden,
    autoFightExit,
    update,
    castSkill,
    setCeilingVisible: (visible: boolean) => {
      if (room) {
        room.ceiling.visible = visible;
      }
    },
  };
}
