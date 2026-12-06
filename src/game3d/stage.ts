/**
 * Dungeon Starter 3D - renderer, camera, lights.
 *
 * Two camera modes: a fixed isometric overview and a World of Warcraft style
 * third person view that can be orbited around the hero.
 *
 * Both modes follow the player. A grid based pull-in (see camera.ts) moves the
 * camera in front of walls, so the character is never hidden behind stone, and
 * the 3D view is capped by an invisible ceiling just under the wall crown so it
 * cannot leave the dungeon and look into the void.
 */
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { DungeonGrid, Point2 } from '../core/grid';
import { cameraHeightRange, clampCameraHeight, pullInCamera } from './camera';

/** Camera direction of the isometric overview (relative to the focus point). */
const ISO_DIRECTION = new Vector3(0, 0.74, 0.67).normalize();
/** Camera direction of the World of Warcraft style view: almost horizontal. */
const WOW_DIRECTION = new Vector3(0, 0.18, 0.983).normalize();

/**
 * Pitch (angle above the horizon) of the neutral 3D view. The orbit tilts
 * around this angle, so a freshly recentred camera looks like before.
 */
const WOW_BASE_PITCH = Math.asin(WOW_DIRECTION.y);
/** Lowest orbit angle of the 3D view: a little below the shoulders. */
export const WOW_MIN_PITCH = -0.16;
/** Highest orbit angle of the 3D view: almost straight down. */
export const WOW_MAX_PITCH = 1.1;

const CAMERA_FOV = 46;
const CAMERA_FOLLOW_SPEED = 8;
const CAMERA_PULL_SPEED = 9;
/** Eye height the isometric view looks at. */
const ISO_FOCUS_HEIGHT = 0.9;
/** Shoulder height the third person view looks at. */
const WOW_FOCUS_HEIGHT = 1.45;

/** Zoom range of the 3D view: first person (ego) up to far third person. */
export const WOW_MIN_DISTANCE = 0.55;
export const WOW_MAX_DISTANCE = 12;
const WOW_DEFAULT_DISTANCE = 4.2;
/** Iso framing: 0.55 = close and big, 1.7 = the whole hall. */
export const ISO_MIN_ZOOM = 0.55;
export const ISO_MAX_ZOOM = 1.7;
/** Seconds the 3D camera stays where the player put it before it follows again. */
const MANUAL_ORBIT_HOLD = 1.6;
/** How quickly the 3D camera swings behind a walking hero (per second). */
const CAMERA_YAW_FOLLOW = 2.2;
/** Dead zone: small direction changes do not drag the camera around. */
const CAMERA_YAW_DEADZONE = 0.28;
/** The 3D camera never dips into the floor, however far it is zoomed out. */
const MIN_CAMERA_HEIGHT = 0.42;
/** Colour of the void behind the dungeon - fog fades into it. */
const VOID_COLOR = 0x070a10;
/** Far plane: a big hall needs room for the whole floor, plus a little air. */
const CAMERA_FAR = 400;

export type CameraView = 'iso' | 'wow';

export interface Stage {
  readonly renderer: WebGLRenderer;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  /** Current view mode. */
  readonly view: CameraView;
  /** Effective distance between camera and character (after wall pull-in). */
  readonly cameraDistance: number;
  /** Zoom distance of the 3D view, clamped to the ego .. third person range. */
  readonly zoomDistance: number;
  /** Framing factor of the iso view (1 = default, lower = closer). */
  readonly isoZoom: number;
  /** Horizontal orbit angle of the 3D camera in radians (0 = behind the hero). */
  readonly cameraYaw: number;
  /** Vertical orbit angle of the 3D camera in radians (0 = eye level). */
  readonly cameraPitch: number;
  setView(view: CameraView): void;
  /** Only the 3D view zooms; the isometric overview keeps its framing. */
  zoomTo(distance: number): void;
  /** One zoom step in both views (3D = metres of boom, iso = framing factor). */
  zoomStep(step: number): void;
  /** Iso framing: lower pulls the camera in, higher pushes it out. */
  setIsoZoom(factor: number): void;
  /**
   * Orbits the 3D camera around the character (World of Warcraft mouse look).
   * Angles in radians; the isometric overview ignores it because it is fixed.
   */
  orbitCamera(deltaYaw: number, deltaPitch?: number): void;
  /**
   * Swings the 3D camera behind a walking hero. Does nothing while the player
   * is orbiting by hand, and nothing in the iso view.
   */
  followYaw(targetYaw: number, dt: number): void;
  /** Puts the 3D camera back behind the hero. */
  recenterCamera(): void;
  /** The room layout the pull-in has to respect; swapped on every room change. */
  setGrid(grid: DungeonGrid): void;
  /** Longest room side in tiles: bigger rooms get a farther iso camera. */
  setRoomExtent(tiles: number, center?: Point2): void;
  /** Smoothly follows a world position (the player). */
  updateCamera(dt: number, focus: Vector3): void;
  resize(): void;
  render(): void;
}

/** True on phones/tablets, used to pick cheaper shadow settings. */
function isHandheld(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(pointer: coarse)').matches;
}

/** Keeps an angle inside -PI .. PI so it never grows without bound. */
function wrapAngle(angle: number): number {
  const twoPi = Math.PI * 2;
  return angle - twoPi * Math.floor((angle + Math.PI) / twoPi);
}

export function createStage(
  canvas: HTMLCanvasElement,
  roomCenter: Point2,
  wallHeight: number,
): Stage {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  scene.background = new Color(VOID_COLOR);
  // Near / far are re-fitted to the current room size in fitLighting().
  const fog = new Fog(VOID_COLOR, 40, 100);
  scene.fog = fog;

  const camera = new PerspectiveCamera(CAMERA_FOV, 1, 0.1, CAMERA_FAR);

  /** Room layout for the camera pull-in; null until the first room is built. */
  let collisionGrid: DungeonGrid | null = null;
  /** Longest side of the current room in tiles (iso camera distance). */
  let roomExtent = 16;

  /**
   * Invisible ceiling of the 3D view. It sits just under the crown of the walls,
   * so the camera can never climb over the walls and look into the void outside
   * the dungeon. The iso overview ignores it - it has to look in from far above.
   */
  const cameraHeight = cameraHeightRange(wallHeight, MIN_CAMERA_HEIGHT);

  /* --------------------------------- lights -------------------------------- */

  scene.add(new HemisphereLight(0x9fb8d8, 0x2a2418, 0.95));

  const sun = new DirectionalLight(0xfff1d4, 2.3);
  sun.castShadow = true;
  // A big hall needs a wide shadow box. Desktop keeps it crisp, phones stay cheap.
  const shadowSize = isHandheld() ? 2048 : 4096;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.bias = -0.0007;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  scene.add(sun.target);

  // The rooms bring their own warm lights (torches and the doorway light), so
  // the stage itself only needs daylight and the hemisphere fill.

  /**
   * Aims sun, shadow box and fog at the room the hero is standing in. The rooms
   * are big (up to 65 tiles wide), so a fixed shadow box would only cover their
   * middle and the far half of the floor would stay flat and dark.
   */
  const fitLighting = (extent: number, center: Point2): void => {
    const radius = Math.max(18, extent / 2 + 6);
    const sunHeight = radius * 1.6;
    sun.position.set(center.x + radius * 0.5, sunHeight, center.z + radius * 0.35);
    sun.target.position.set(center.x, 0, center.z);
    sun.target.updateMatrixWorld();
    const shadowCamera = sun.shadow.camera;
    shadowCamera.left = -radius;
    shadowCamera.right = radius;
    shadowCamera.top = radius;
    shadowCamera.bottom = -radius;
    shadowCamera.near = 1;
    shadowCamera.far = sunHeight * 2.6;
    shadowCamera.updateProjectionMatrix();
    // Fog only softens the far end of the hall; nothing fades around the hero.
    fog.near = 16 + extent * 0.9;
    fog.far = 34 + extent * 2;
  };

  /* --------------------------------- camera -------------------------------- */

  const focus = new Vector3(roomCenter.x, ISO_FOCUS_HEIGHT, roomCenter.z);
  const smoothed = focus.clone();
  const wanted = new Vector3();
  const sample = { x: 0, y: 0, z: 0 };
  let isoDistance = 16;
  /** Player chosen framing of the iso view (1 = default). */
  let isoZoom = 1;
  let wowDistance = WOW_DEFAULT_DISTANCE;
  let pulledFactor = 1;
  let view: CameraView = 'iso';
  let cameraDistance = isoDistance;
  /** Seconds left in which the camera stays where the player orbited it. */
  let manualOrbit = 0;

  // Orbit angles of the 3D view. 0 yaw = camera sits behind the hero and looks
  // north, the pitch starts at the classic almost horizontal shoulder angle.
  let wowYaw = 0;
  let wowPitch = WOW_BASE_PITCH;

  /** Rebuilds the 3D camera direction from the two orbit angles. */
  const aimWowCamera = (direction: Vector3): Vector3 => {
    const horizontal = Math.cos(wowPitch);
    return direction.set(
      Math.sin(wowYaw) * horizontal,
      Math.sin(wowPitch),
      Math.cos(wowYaw) * horizontal,
    );
  };
  const wowDirection = aimWowCamera(WOW_DIRECTION.clone());

  const resize = (): void => {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Narrow screens need a little more distance so the room stays readable.
    const base = Math.min(32, Math.max(15, 28 / camera.aspect));
    // The iso camera backs off with the room, but only a third of the old amount:
    // a 65 tile hall stays readable and the hero is big enough to see. The player
    // can pull closer or further with the wheel / + - .
    const auto = base * (roomExtent / 30);
    isoDistance = Math.min(90, Math.max(9, auto * isoZoom));
    camera.updateProjectionMatrix();
  };
  resize();
  fitLighting(roomExtent, roomCenter);

  const updateCamera = (dt: number, target: Vector3): void => {
    const step = Math.max(0, dt);
    if (manualOrbit > 0) {
      manualOrbit = Math.max(0, manualOrbit - step);
    }
    const direction = view === 'wow' ? wowDirection : ISO_DIRECTION;
    const focusHeight = view === 'wow' ? WOW_FOCUS_HEIGHT : ISO_FOCUS_HEIGHT;
    const baseDistance = view === 'wow' ? wowDistance : isoDistance;

    focus.set(target.x, focusHeight, target.z);
    smoothed.lerp(focus, 1 - Math.exp(-CAMERA_FOLLOW_SPEED * step));

    wanted.copy(smoothed).addScaledVector(direction, baseDistance);
    if (view === 'wow') {
      // Invisible ceiling: the boom never rises over the wall crown, so the
      // pull-in below always sees stone between camera and character.
      wanted.y = clampCameraHeight(wanted.y, cameraHeight);
    }
    sample.x = smoothed.x;
    sample.y = focusHeight;
    sample.z = smoothed.z;
    const pull = collisionGrid
      ? pullInCamera(
          collisionGrid,
          sample,
          { x: wanted.x, y: wanted.y, z: wanted.z },
          wallHeight,
        )
      : { factor: 1, blocked: false };

    // Snap in immediately (never look through a wall), ease back out slowly.
    if (pull.factor < pulledFactor) {
      pulledFactor = pull.factor;
    } else {
      pulledFactor += (pull.factor - pulledFactor) * (1 - Math.exp(-CAMERA_PULL_SPEED * step));
    }

    cameraDistance = baseDistance * pulledFactor;
    camera.position.copy(smoothed).addScaledVector(direction, cameraDistance);
    if (view === 'wow') {
      // Hard stop at the invisible ceiling (and above the floor) - the camera
      // slides along it instead of leaving the dungeon.
      camera.position.y = clampCameraHeight(camera.position.y, cameraHeight);
    }
    camera.lookAt(smoothed);
  };

  const setView = (next: CameraView): void => {
    if (next === view) {
      return;
    }
    view = next;
    pulledFactor = 1;
    // Snap the new view at once, so switching feels direct instead of gliding.
    updateCamera(1, new Vector3(smoothed.x, 0, smoothed.z));
  };

  const zoomTo = (distance: number): void => {
    if (view !== 'wow') {
      return;
    }
    wowDistance = Math.min(WOW_MAX_DISTANCE, Math.max(WOW_MIN_DISTANCE, distance));
  };

  const setIsoZoom = (factor: number): void => {
    isoZoom = Math.min(ISO_MAX_ZOOM, Math.max(ISO_MIN_ZOOM, factor));
    resize();
  };

  /** Wheel, pinch and + / - all end up here; the view picks what a step means. */
  const zoomStep = (step: number): void => {
    if (view === 'wow') {
      zoomTo(wowDistance + step);
      return;
    }
    setIsoZoom(isoZoom + step * 0.2);
  };

  const orbitCamera = (deltaYaw: number, deltaPitch = 0): void => {
    if (view !== 'wow') {
      return;
    }
    wowYaw = wrapAngle(wowYaw + deltaYaw);
    wowPitch = Math.min(WOW_MAX_PITCH, Math.max(WOW_MIN_PITCH, wowPitch + deltaPitch));
    aimWowCamera(wowDirection);
    // Hands off for a moment: the player just decided where to look.
    manualOrbit = MANUAL_ORBIT_HOLD;
  };

  /**
   * Swings the 3D camera behind a walking hero. A dead zone and a gentle rate
   * keep it calm, and any manual orbit wins for a moment.
   */
  const followYaw = (targetYaw: number, dt: number): void => {
    if (view !== 'wow' || manualOrbit > 0) {
      return;
    }
    const delta = wrapAngle(targetYaw - wowYaw);
    if (Math.abs(delta) < CAMERA_YAW_DEADZONE) {
      return;
    }
    const blend = 1 - Math.exp(-CAMERA_YAW_FOLLOW * Math.max(0, Math.min(dt, 0.1)));
    wowYaw = wrapAngle(wowYaw + delta * blend);
    aimWowCamera(wowDirection);
  };

  const recenterCamera = (): void => {
    wowYaw = 0;
    wowPitch = WOW_BASE_PITCH;
    aimWowCamera(wowDirection);
  };

  const setGrid = (next: DungeonGrid): void => {
    collisionGrid = next;
  };

  const setRoomExtent = (tiles: number, center: Point2 = roomCenter): void => {
    roomExtent = Math.max(8, Math.min(80, tiles));
    fitLighting(roomExtent, center);
    resize();
  };

  // Place the camera once so the very first frame is already correct.
  updateCamera(1, new Vector3(roomCenter.x, 0, roomCenter.z));

  const render = (): void => {
    renderer.render(scene, camera);
  };

  return {
    renderer,
    scene,
    camera,
    get view() {
      return view;
    },
    get cameraDistance() {
      return cameraDistance;
    },
    get zoomDistance() {
      return wowDistance;
    },
    get isoZoom() {
      return isoZoom;
    },
    get cameraYaw() {
      return wowYaw;
    },
    get cameraPitch() {
      return wowPitch;
    },
    setView,
    zoomTo,
    zoomStep,
    setIsoZoom,
    orbitCamera,
    followYaw,
    recenterCamera,
    setGrid,
    setRoomExtent,
    updateCamera,
    resize,
    render,
  };
}
