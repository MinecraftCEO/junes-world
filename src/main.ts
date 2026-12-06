/**
 * Dungeon Starter 3D - entry point.
 *
 * Wiring only: the stage renders, the player walks, the dungeon run owns the
 * rooms, wardens, gates and portals, and the HUD shows what is going on. The
 * frame loop glues those four pieces together and nothing else.
 */
import './style.css';
import { Vector3 } from 'three';
import { createAutoFullscreen, isFullscreenSupported } from './core/fullscreen';
import type { AutoFullscreen } from './core/fullscreen';
import {
  CAMERA_TURN_KEYS,
  cameraTurnRate,
  detectInitialInputMode,
  isUltimaKey,
  keyboardMoveVector,
  mergeMoveVectors,
  MOVEMENT_KEYS,
  rotateMoveVector,
  skillIndexFor,
} from './core/input';
import type { InputMode, MoveVector } from './core/input';
import {
  advancePath,
  createPathTracker,
  needsRepath,
  repath,
  resetPath,
  stepPath,
} from './core/pathfinding';
import type { DungeonGrid } from './core/grid';
import { findClass, findRace, findTree, specializationLabel } from './core/character';
import { classWeapons } from './core/gear';
import { loadoutFor } from './core/kits';
import { STARTER_SKILLS } from './core/skills';
import type { CharacterSave } from './core/saves';
import { statsWithBonuses } from './core/stats';
import type { CharacterStats } from './core/stats';
import { allocationBonuses, talentPointsForClear } from './core/talents';
import { createDungeonRun } from './game3d/dungeonRun';
import type { DungeonRun } from './game3d/dungeonRun';
import { createEffects } from './game3d/effects';
import { loadPropModels, loadRoomModels } from './game3d/kaykit';
import { createPlayer, PLAYER_RADIUS } from './game3d/player';
import { NOMINAL_ROOM_CENTER, WALL_HEIGHT } from './game3d/room';
import { createStage } from './game3d/stage';
import { createFade } from './ui/fade';
import { createHud } from './ui/hud';
import { createMainMenu } from './ui/mainMenu';

const ULTIMA_INDEX = STARTER_SKILLS.length - 1;

/** Movement while the character sheet is open: the hero stands still. */
const NO_MOVE: MoveVector = { x: 0, z: 0 };
/**
 * Auto fight plans its path with a little more room than the body needs: a path
 * that only fits by two centimetres is a path the hero will miss.
 */
const AUTO_PATH_RADIUS = PLAYER_RADIUS + 0.18;

/** Orbit radians per pixel of pointer travel (mouse = slower, finger = faster). */
const MOUSE_LOOK_SPEED = 0.006;
const TOUCH_LOOK_SPEED = 0.0095;
/** Orbit radians per second while Q / E is held. */
const KEY_LOOK_SPEED = 2.1;

function showBootMessage(text: string): void {
  const bootText = document.querySelector<HTMLElement>('.boot__text');
  if (bootText) {
    bootText.textContent = text;
  }
}

async function main(): Promise<void> {
  const canvas = document.getElementById('game-canvas');
  const hudRoot = document.getElementById('hud');
  if (!(canvas instanceof HTMLCanvasElement) || !hudRoot) {
    throw new Error('index.html must contain #game-canvas and #hud');
  }

  let fullscreen: AutoFullscreen | null = null;
  let run: DungeonRun | null = null;
  /** Grid of the room the hero stands in (the run hands it over on every change). */
  let roomGrid: DungeonGrid | null = null;
  /** Auto fight follows a real path instead of running straight into walls. */
  const autoPath = createPathTracker();
  /** Character that is in the run (null until one is picked). */
  let activeSave: CharacterSave | null = null;
  /** True once stage, player and run exist - before that a start waits. */
  let worldReady = false;
  /** Character picked in the menu while the world was still loading. */
  let pendingStart: CharacterSave | null = null;

  // Every room / floor change is wrapped in this black layer.
  const fade = createFade();

  /**
   * Title screen, character creation, the 100 save slots and the read-only
   * character sheet. The menu sits above the HUD; the world keeps loading
   * behind it and only starts once a character is picked.
   */
  const menu = createMainMenu({
    onStart: (save) => startRun(save),
    // A talent point was spent in the sheet: the running hero takes the new value
    // over at once (same share of the health bar, no free heal).
    onTalentChange: (save) => refreshStats(save),
  });
  (document.getElementById('app') ?? document.body).append(menu.element);

  /** The world stands still while the menu is open or no hero was picked. */
  const paused = (): boolean => activeSave === null || menu.isOpen;

  /**
   * A character was picked in the menu: its race values are applied to the hero.
   * Picked before the world finished loading, it simply waits.
   */
  function startRun(save: CharacterSave): void {
    if (!worldReady) {
      pendingStart = save;
      return;
    }
    applyCharacter(save);
  }

  const hud = createHud(hudRoot, {
    title: 'Dungeon Starter 3D',
    floorLabel: 'Biome 1 - Floor 1 / 25',
    roomLabel: 'Start Hall',
    gateLabel: 'Loading',
    fullscreenAvailable: isFullscreenSupported(),
    onToggleFullscreen: () => fullscreen?.toggle(),
    onToggleView: () => toggleView(),
    onSkill: (index) => run?.castSkill(index) ?? false,
    onToggleAutoFight: () => toggleAutoFight(),
    onOpenCharacter: () => menu.openSheet(),
    onOpenTalents: () => menu.openSheet(),
  });

  /**
   * Auto fight: the run fires the skills by itself, the hero pays for it with
   * half damage dealt and double damage taken. The HUD shows it with a red rim.
   */
  const toggleAutoFight = (): boolean => {
    if (!run) {
      return false;
    }
    const next = !run.autoFight;
    run.setAutoFight(next);
    hud.setAutoFight(next);
    // Switching on starts a fresh search, switching off forgets the old path.
    resetPath(autoPath);
    hud.showBanner(
      next ? 'Auto fight on' : 'Auto fight off',
      next
        ? 'Skills fire by themselves: damage dealt is halved, damage taken is doubled.'
        : 'Back in control: full damage and normal damage taken.',
    );
    return next;
  };

  let mode: InputMode = detectInitialInputMode();
  hud.setMode(mode);

  // Landscape = fullscreen, portrait = normal window (needs one user gesture).
  fullscreen = createAutoFullscreen((active) => hud.setFullscreenState(active));

  /* --------------------------------- world --------------------------------- */

  // Every room of a floor is built in the same world area, so sun and shadows
  // are aimed at the centre of the biggest possible room.
  const roomCenter = NOMINAL_ROOM_CENTER;

  const [models, propModels] = await Promise.all([loadRoomModels(), loadPropModels()]);

  let stage: ReturnType<typeof createStage>;
  try {
    stage = createStage(canvas, roomCenter, WALL_HEIGHT);
  } catch (error) {
    console.error('[DungeonStarter] WebGL is unavailable.', error);
    showBootMessage('WebGL is not available in this browser');
    return;
  }

  const player = await createPlayer();
  stage.scene.add(player.object);

  // Skill effects, hit flashes and the auto fight aura (pooled, no assets).
  const effects = createEffects(stage.scene);

  run = await createDungeonRun(
    {
      scene: stage.scene,
      fade,
      setRoomGrid: (grid) => {
        roomGrid = grid;
        // A fresh room means a fresh path.
        resetPath(autoPath);
        stage.setGrid(grid);
        // Sun, shadows, fog and the iso distance follow the current room.
        stage.setRoomExtent(Math.max(grid.cols, grid.rows), {
          x: grid.cols / 2,
          z: grid.rows / 2,
        });
      },
      setFloorMap: (floor) => hud.setFloorMap(floor),
      setStatus: (status) => hud.setStatus(status),
      setHealth: (health, maxHealth) => hud.setHealth(health, maxHealth),
      showBanner: (title, subtitle) => hud.showBanner(title, subtitle),
      flashDamage: () => hud.flashDamage(),
      showCastEffect: (cast) => {
        effects.cast(cast);
        // Heals and shields raise a hand, every other cast swings the weapon.
        const conjuring = cast.fx === 'heal' || cast.fx === 'shield';
        player.playAttack(conjuring ? 'magic' : undefined);
      },
      showSkillEffect: (color, x, z, size) => effects.ring(color, x, z, size),
      showHitEffect: (x, z, killed) => effects.spark(x, z, killed),
      // Every gate that opens pays a talent point, the floor guardian pays three.
      onRoomCleared: (boss) => grantTalentPoints(boss),
    },
    player,
    models,
    propModels,
  );

  console.info(
    `[DungeonStarter] run ready - floor ${run.status.floorLabel}, first room ${run.status.roomLabel}, ` +
      `${models.fallbackCount} room fallback(s), ${propModels.fallbackCount} prop fallback(s), ` +
      `player fallback: ${player.usedFallbackModel}, clips: ${player.clipNames.join(', ') || 'none'}`,
  );

  /** Race plus talent points: the only way this file reads a hero's values. */
  function statsOf(save: CharacterSave): CharacterStats {
    const tree = findTree(save.classId, save.treeId);
    return statsWithBonuses(save.raceId, allocationBonuses(tree, save.talents));
  }

  /**
   * Applies a finished character to the world: race and talent bonuses on
   * walking speed, health, damage, healing and cooldowns, plus the name in the HUD.
   */
  function applyCharacter(save: CharacterSave): void {
    const stats = statsOf(save);
    const loadout = loadoutFor(save.classId, save.treeId);
    const race = findRace(save.raceId)?.name ?? save.raceId;
    const entry = findClass(save.classId)?.name ?? save.classId;
    const spec = specializationLabel(save);
    activeSave = save;
    player.setSpeedMultiplier(stats.moveSpeed);
    void player.setWeapon(classWeapons(save.classId));
    hud.setCooldownScale(1 / stats.cooldownSpeed);
    hud.setSkills(loadout);
    run?.setStats(stats);
    run?.setLoadout(loadout);
    hud.setTitle(save.name);
    hud.setHealth(stats.maxHealth, stats.maxHealth);
    hud.setTalentPoints(save.talentPoints);
    hud.showBanner(save.name, `${race} ${entry} - ${spec}`);
    console.info(
      `[DungeonStarter] run started: ${save.name} (${race} ${entry}, ${spec}), ` +
        `${stats.maxHealth} hp, ${Math.round(stats.moveSpeed * 100)} % movement, ` +
        `${save.talentPoints} talent point(s) to spend, ` +
        `weapons: ${classWeapons(save.classId)
          .map((hold) => `${hold.weapon} (${hold.hand})`)
          .join(', ')}, ` +
        `buttons: ${loadout.map((skill) => skill.name).join(', ')}`,
    );
  }

  /**
   * The hero's talent points changed (spent in the sheet or earned in the room):
   * the values follow at once, the health keeps its share of the bar and the
   * cooldowns keep running.
   */
  function refreshStats(save: CharacterSave): void {
    activeSave = save;
    const stats = statsOf(save);
    player.setSpeedMultiplier(stats.moveSpeed);
    hud.setCooldownScale(1 / stats.cooldownSpeed);
    run?.setStats(stats, { keepHealth: true });
    hud.setTalentPoints(save.talentPoints);
  }

  /** A room was cleared: the menu stores the point, the HUD shows the new total. */
  function grantTalentPoints(boss: boolean): void {
    const gained = talentPointsForClear(boss);
    const updated = menu.awardTalentPoints(gained);
    if (!updated) {
      return;
    }
    hud.setTalentPoints(updated.talentPoints);
    console.info(
      `[DungeonStarter] +${gained} talent point(s) (${boss ? 'guardian' : 'gate'}), ` +
        `${updated.talentPoints} unspent - P opens the sheet`,
    );
  }

  worldReady = true;
  if (pendingStart) {
    const queued = pendingStart;
    pendingStart = null;
    applyCharacter(queued);
  }

  /* --------------------------------- input --------------------------------- */

  const pressedKeys = new Set<string>();
  /** Q / E while held: orbit the 3D camera with the keyboard. */
  const cameraKeys = new Set<string>();
  const setMode = (next: InputMode): void => {
    if (next === mode) {
      return;
    }
    mode = next;
    hud.setMode(next);
  };

  /* --------------------------- camera view & zoom --------------------------- */

  const setViewLabel = (): void => hud.setViewLabel(stage.view);

  const toggleView = (): void => {
    stage.setView(stage.view === 'iso' ? 'wow' : 'iso');
    setViewLabel();
  };

  /** One zoom step: the 3D view moves its boom, the iso view its framing. */
  const zoomBy = (delta: number): void => {
    stage.zoomStep(delta);
  };

  setViewLabel();

  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    const key = event.key.toLowerCase();

    // The menu (title, creation, save list, character sheet) owns the keyboard
    // while it is open.
    if (menu.isOpen) {
      if (activeSave && (key === 'escape' || key === 'p')) {
        menu.close();
        event.preventDefault();
      }
      return;
    }
    if (key === 'p') {
      menu.openSheet();
      event.preventDefault();
      return;
    }
    if (key === 'f') {
      toggleAutoFight();
      event.preventDefault();
      return;
    }

    if (key === 'v') {
      toggleView();
      event.preventDefault();
      return;
    }
    if (key === '+' || key === '=') {
      zoomBy(0.45);
      event.preventDefault();
      return;
    }
    if (key === '-' || key === '_') {
      zoomBy(-0.45);
      event.preventDefault();
      return;
    }

    if (CAMERA_TURN_KEYS.includes(key)) {
      cameraKeys.add(key);
      setMode('keyboard');
      event.preventDefault();
      return;
    }
    if (key === 'm') {
      // M enlarges / shrinks the minimap (same as tapping it).
      hud.toggleMinimap();
      event.preventDefault();
      return;
    }
    if (key === 'c') {
      // C re-centres the 3D camera behind the hero (WoW style).
      stage.recenterCamera();
      event.preventDefault();
      return;
    }

    if (MOVEMENT_KEYS.includes(key)) {
      pressedKeys.add(key);
      setMode('keyboard');
      event.preventDefault();
      return;
    }

    const slot = skillIndexFor(key);
    if (slot !== null) {
      setMode('keyboard');
      hud.pressSkill(slot);
      event.preventDefault();
      return;
    }
    if (isUltimaKey(key)) {
      setMode('keyboard');
      hud.pressSkill(ULTIMA_INDEX);
      event.preventDefault();
    }
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    pressedKeys.delete(key);
    cameraKeys.delete(key);
  });

  window.addEventListener('blur', () => {
    pressedKeys.clear();
    cameraKeys.clear();
  });

  // Any real touch flips the HUD to touch mode, any mouse press back to keyboard.
  const handlePointerMode = (event: PointerEvent): void => {
    setMode(event.pointerType === 'touch' ? 'touch' : 'keyboard');
  };
  canvas.addEventListener('pointerdown', handlePointerMode);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  hudRoot.addEventListener('contextmenu', (event) => event.preventDefault());

  // Mouse wheel zooms: the 3D boom or the iso framing, whatever is active.
  window.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey) {
        return;
      }
      // While the menu is open the wheel scrolls the panel, it does not zoom.
      if (menu.isOpen) {
        return;
      }
      event.preventDefault();
      zoomBy(Math.sign(event.deltaY) * 0.45);
    },
    { passive: false },
  );

  /* -------------------- 3D camera orbit, pinch zoom ------------------- */

  // One pointer drags the camera (WoW mouse look: drag right = look right,
  // drag down = look down from above, drag up = look up from below).
  // Two pointers pinch to zoom instead.
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchSpread = 0;
  let pinchZoom = 0;
  let pinchIso = 1;
  let lookPointer: number | null = null;
  let lookX = 0;
  let lookY = 0;
  let lookSpeed = MOUSE_LOOK_SPEED;

  const spreadOfPointers = (): number => {
    const values = [...pointers.values()];
    const first = values[0];
    const second = values[1];
    if (!first || !second) {
      return 0;
    }
    return Math.hypot(first.x - second.x, first.y - second.y);
  };

  canvas.addEventListener('pointerdown', (event) => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size >= 2) {
      pinchSpread = spreadOfPointers();
      pinchZoom = stage.zoomDistance;
      pinchIso = stage.isoZoom;
      lookPointer = null;
      return;
    }
    if (stage.view !== 'wow') {
      return;
    }
    lookPointer = event.pointerId;
    lookX = event.clientX;
    lookY = event.clientY;
    lookSpeed = event.pointerType === 'mouse' ? MOUSE_LOOK_SPEED : TOUCH_LOOK_SPEED;
    // Keep the orbit running even when the drag leaves the canvas.
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Older browsers may refuse; the drag still works inside the canvas.
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) {
      return;
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.size >= 2 && pinchSpread > 8) {
      const spread = Math.max(8, spreadOfPointers());
      const factor = pinchSpread / spread;
      if (stage.view === 'wow') {
        stage.zoomTo(pinchZoom * factor);
      } else {
        stage.setIsoZoom(pinchIso * factor);
      }
      return;
    }

    if (event.pointerId !== lookPointer) {
      return;
    }
    const dx = event.clientX - lookX;
    const dy = event.clientY - lookY;
    lookX = event.clientX;
    lookY = event.clientY;
    if (dx === 0 && dy === 0) {
      return;
    }
    stage.orbitCamera(-dx * lookSpeed, dy * lookSpeed);
  });

  const releasePointer = (event: PointerEvent): void => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) {
      pinchSpread = 0;
    }
    if (event.pointerId === lookPointer) {
      lookPointer = null;
    }
  };
  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);
  canvas.addEventListener('lostpointercapture', releasePointer);

  // Fullscreen only starts after a gesture: remember the first one.
  const noteGesture = (): void => fullscreen?.noteUserGesture();
  window.addEventListener('pointerdown', noteGesture, { capture: true, passive: true });
  window.addEventListener('touchstart', noteGesture, { capture: true, passive: true });
  window.addEventListener('keydown', noteGesture, { capture: true });

  /* ------------------------- resize & orientation -------------------------- */

  const syncFullscreen = (): void => fullscreen?.sync();
  const handleResize = (): void => {
    stage.resize();
    syncFullscreen();
  };

  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);
  window.visualViewport?.addEventListener('resize', handleResize);
  window.screen.orientation?.addEventListener('change', syncFullscreen);
  window.matchMedia('(orientation: landscape)').addEventListener('change', syncFullscreen);

  // A first silent attempt: some browsers allow it, the rest waits for a tap.
  syncFullscreen();

  /* ---------------------------------- loop --------------------------------- */

  const focus = new Vector3();
  const cameraPoint = { x: 0, z: 0 };
  let lastFrame = performance.now();

  const frame = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;

    // Q / E orbit the 3D camera; the iso overview stays fixed.
    const turn = cameraTurnRate(cameraKeys);
    if (turn !== 0) {
      stage.orbitCamera(turn * KEY_LOOK_SPEED * dt);
    }

    const pausedNow = paused();
    const rawMove = pausedNow
      ? NO_MOVE
      : mergeMoveVectors(keyboardMoveVector(pressedKeys), hud.movement);
    // In the 3D view W always walks away from the camera, wherever it looks.
    const cameraRelative = stage.view === 'wow' ? rotateMoveVector(rawMove, stage.cameraYaw) : rawMove;

    // Auto fight also walks towards the nearest warden - but only while the
    // player is not steering, so the stick always wins.
    let move = cameraRelative;
    const steering = rawMove.x !== 0 || rawMove.z !== 0;
    if (run?.autoFight && !pausedNow && !steering) {
      const foe = run.nearestWarden();
      const goal = foe ?? run.autoFightExit();
      const px = player.position.x;
      const pz = player.position.z;
      if (goal) {
        const dx = goal.x - px;
        const dz = goal.z - pz;
        const distance = Math.hypot(dx, dz);
        advancePath(autoPath, dt);
        if (foe && distance <= 1.15) {
          // Close enough to hit: stand and let the skills work.
          move = NO_MOVE;
          resetPath(autoPath);
        } else if (distance <= 0.25) {
          move = NO_MOVE;
        } else if (roomGrid) {
          // Real pathfinding: around barrels, pillars and wall corners.
          if (needsRepath(autoPath, goal)) {
            repath(roomGrid, autoPath, { x: px, z: pz }, goal, { radius: AUTO_PATH_RADIUS });
          }
          const direction = stepPath(autoPath, px, pz, 0.2);
          move = direction ?? { x: dx / distance, z: dz / distance };
        } else {
          move = { x: dx / distance, z: dz / distance };
        }
      }
    }
    player.update(dt, move);

    // 3D view: the camera turns behind the hero while he walks.
    if (stage.view === 'wow' && (move.x !== 0 || move.z !== 0)) {
      stage.followYaw(player.facing + Math.PI, dt);
    }

    // Wardens, portals, the gate rule and the door / portal triggers. The run
    // stands still while the menu is open, so nobody dies in there.
    cameraPoint.x = stage.camera.position.x;
    cameraPoint.z = stage.camera.position.z;
    if (!pausedNow) {
      run?.update(dt, cameraPoint);
    }
    // The dark lid only exists for the 3D view: the iso overview looks in from above.
    run?.setCeilingVisible(stage.view === 'wow');

    focus.copy(player.position);
    stage.updateCamera(dt, focus);
    // In first person the camera sits inside the head: hide the figure.
    player.object.visible = !(stage.view === 'wow' && stage.cameraDistance < 1.15);
    // Skill effects, hit flashes and the red auto fight aura under the hero.
    effects.update(dt, player.position, run?.autoFight === true);
    hud.updateMinimap({
      x: player.position.x,
      z: player.position.z,
      facing: player.facing,
      cameraYaw: stage.cameraYaw,
      showCone: stage.view === 'wow',
    });
    hud.update(dt);
    stage.render();

    requestAnimationFrame(frame);
  };

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      lastFrame = performance.now();
    }
  });

  // The world is ready: show the title screen and drop the loading overlay.
  menu.openTitle();
  hud.hideBoot();
  requestAnimationFrame(frame);
}

void main();
