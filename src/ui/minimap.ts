/**
 * Dungeon Starter 3D - floor minimap.
 *
 * The map is a real plan of the floor, not a grid of boxes: every room is drawn
 * tile by tile from the very blueprint the 3D room is built from, so its real
 * outline (cut corners, pillars, irregular walls) shows up. The corridors that
 * connect the doorways are drawn underneath.
 *
 * Colours: rooms the hero has already been in are soft green, rooms he has not
 * seen yet are soft yellow, the current room gets a bright border and the player
 * arrow. Doorways show green when the gate is open and orange while it is
 * locked.
 *
 * The plan is painted once into an offscreen canvas; a frame only blits it and
 * draws the arrow. The enlarged view (tap / M) repaints at a much higher
 * resolution, where the tiles become clearly visible.
 */
import type { FloorMapRoom, MapCorridor, RoomBlueprint } from '../core/roomLayout';

/** Longest side of the backing canvas, normal and enlarged. */
const COLLAPSED_LIMIT = 480;
const EXPANDED_LIMIT = 1500;
/** Empty pixels around the map. */
const MARGIN = 8;

const COLOR_BACKGROUND = 'rgba(6, 10, 16, 0.94)';
const COLOR_WALL = 'rgba(10, 15, 22, 0.92)';
const COLOR_VISITED_FLOOR = 'rgba(112, 232, 152, 0.62)';
const COLOR_VISITED_FLOOR_CURRENT = 'rgba(150, 250, 185, 0.78)';
const COLOR_NEW_FLOOR = 'rgba(242, 210, 92, 0.42)';
const COLOR_GATE_OPEN = '#6ee7a0';
const COLOR_GATE_LOCKED = '#ffb454';
const COLOR_CORRIDOR_VISITED = 'rgba(112, 232, 152, 0.34)';
const COLOR_CORRIDOR_NEW = 'rgba(242, 210, 92, 0.22)';
const COLOR_CURRENT_EDGE = '#f4f8ff';
const COLOR_START = '#cfe6ff';
const COLOR_BOSS = '#ff5f52';
const COLOR_PLAYER = '#ffd8a3';
const COLOR_PLAYER_EDGE = '#141008';
const COLOR_CONE = 'rgba(255, 214, 140, 0.18)';

/** Half of the camera field of view, used for the view cone. */
const CONE_HALF_ANGLE = (46 / 2) * (Math.PI / 180);
/** Reach of the view cone in map tiles. */
const CONE_RADIUS = 4.2;

export interface MinimapRoom extends FloorMapRoom {
  /** True once the hero has been in this room. */
  readonly visited: boolean;
  /** True for the room the hero is standing in. */
  readonly current: boolean;
  /** True when the gate / portal of this room is already open. */
  readonly gateOpen: boolean;
  /** The tile layout of this room (the same one the 3D room uses). */
  readonly blueprint: RoomBlueprint;
}

export interface MinimapFloor {
  readonly width: number;
  readonly height: number;
  readonly rooms: readonly MinimapRoom[];
  readonly corridors: readonly MapCorridor[];
  /** Map position of the south-west corner of the current room. */
  readonly currentX: number;
  readonly currentY: number;
  readonly currentRows: number;
}

export interface MinimapState {
  /** Player position in world units (one tile = one unit). */
  readonly x: number;
  readonly z: number;
  /** Character yaw in radians (the KayKit character looks towards +Z at 0). */
  readonly facing: number;
  /** Orbit angle of the 3D camera (0 = directly behind the hero). */
  readonly cameraYaw: number;
  /** True in the 3D view, where the camera direction is drawn as a cone. */
  readonly showCone: boolean;
}

export interface Minimap {
  readonly element: HTMLElement;
  readonly expanded: boolean;
  /** Hands the whole floor to the map (after a room change or a gate). */
  setFloor(floor: MinimapFloor): void;
  /** Paints the live player marker. */
  update(state: MinimapState): void;
  setExpanded(expanded: boolean): void;
  toggle(): void;
}

/** Scale so the longest map side fills the wanted pixel budget. */
function scaleFor(floor: MinimapFloor, limit: number): number {
  const longest = Math.max(floor.width, floor.height, 1);
  return Math.max(1, (limit - MARGIN * 2) / longest);
}

/** Canvas coordinate of a map tile. */
function pixelX(mapX: number, scale: number): number {
  return MARGIN + mapX * scale;
}

/** Canvas coordinate of a map tile (the map grows north, the canvas down). */
function pixelY(mapY: number, scale: number, canvasHeight: number): number {
  return canvasHeight - MARGIN - mapY * scale;
}

/** Corridors first, so the rooms sit on top of them. */
function paintCorridors(
  ctx: CanvasRenderingContext2D,
  floor: MinimapFloor,
  scale: number,
  canvasHeight: number,
): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, scale * 2);
  for (const corridor of floor.corridors) {
    const from = floor.rooms[corridor.from];
    ctx.strokeStyle = from?.visited ? COLOR_CORRIDOR_VISITED : COLOR_CORRIDOR_NEW;
    ctx.beginPath();
    corridor.points.forEach((point, index) => {
      const x = pixelX(point.x, scale);
      const y = pixelY(point.y, scale, canvasHeight);
      if (index === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();
  }
}

/** One room, tile by tile - so its real outline and its gates are visible. */
function paintRoom(
  ctx: CanvasRenderingContext2D,
  room: MinimapRoom,
  scale: number,
  canvasHeight: number,
): void {
  const blueprint = room.blueprint;
  const left = pixelX(room.x, scale);
  const top = pixelY(room.y + room.rows, scale, canvasHeight);
  const tile = Math.ceil(scale) + 0.2;

  // Stone first: everything outside the walkable mask stays dark.
  ctx.fillStyle = COLOR_WALL;
  ctx.fillRect(left, top, room.cols * scale, room.rows * scale);

  const walked = room.visited;
  ctx.fillStyle = walked
    ? room.current
      ? COLOR_VISITED_FLOOR_CURRENT
      : COLOR_VISITED_FLOOR
    : COLOR_NEW_FLOOR;
  for (let row = 0; row < blueprint.rows; row += 1) {
    const mapY = room.y + (blueprint.rows - 1 - row);
    for (let col = 0; col < blueprint.cols; col += 1) {
      if (blueprint.floor[row * blueprint.cols + col] !== 1) {
        continue;
      }
      ctx.fillRect(pixelX(room.x + col, scale), pixelY(mapY + 1, scale, canvasHeight), tile, tile);
    }
  }

  // Doorways: green when the gate stands open, orange while it is locked.
  ctx.fillStyle = room.gateOpen ? COLOR_GATE_OPEN : COLOR_GATE_LOCKED;
  const doorThickness = Math.max(1.2, scale * 0.9);
  for (const door of blueprint.doors) {
    const mapY = room.y + (blueprint.rows - 1 - door.row);
    ctx.fillRect(
      pixelX(room.x + door.col, scale),
      pixelY(mapY + 1, scale, canvasHeight),
      Math.max(2, 2 * scale),
      doorThickness,
    );
  }

  // Start and boss room get a small marker, so the floor stays readable.
  if (room.kind === 'start' || room.kind === 'end') {
    const size = Math.max(3, scale * 1.4);
    ctx.fillStyle = room.kind === 'start' ? COLOR_START : COLOR_BOSS;
    ctx.beginPath();
    ctx.arc(
      pixelX(room.x + room.cols / 2, scale),
      pixelY(room.y + room.rows / 2, scale, canvasHeight),
      size,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
}

/** Paints the whole plan: corridors, every room and the current room border. */
function paintLayout(
  ctx: CanvasRenderingContext2D,
  floor: MinimapFloor,
  scale: number,
  canvasHeight: number,
): void {
  ctx.fillStyle = COLOR_BACKGROUND;
  ctx.fillRect(0, 0, ctx.canvas.width, canvasHeight);

  paintCorridors(ctx, floor, scale, canvasHeight);
  for (const room of floor.rooms) {
    paintRoom(ctx, room, scale, canvasHeight);
  }

  const current = floor.rooms.find((room) => room.current);
  if (current) {
    ctx.strokeStyle = COLOR_CURRENT_EDGE;
    ctx.lineWidth = Math.max(1.6, scale * 0.5);
    ctx.strokeRect(
      pixelX(current.x, scale) - 1,
      pixelY(current.y + current.rows, scale, canvasHeight) - 1,
      current.cols * scale + 2,
      current.rows * scale + 2,
    );
  }
}

/** Builds the minimap element. It toggles itself when clicked or tapped. */
export function createMinimap(): Minimap {
  const element = document.createElement('div');
  element.className = 'minimap';
  element.title = 'Floor plan - tap or press M to enlarge';
  element.setAttribute('role', 'button');
  element.setAttribute('aria-label', 'Floor plan, tap or press M to enlarge');

  const canvas = document.createElement('canvas');
  canvas.className = 'minimap__canvas';
  const hint = document.createElement('span');
  hint.className = 'minimap__hint';
  hint.textContent = 'Green: visited - yellow: new - orange gate: locked - tap or M to close';
  const keyBadge = document.createElement('span');
  keyBadge.className = 'minimap__key';
  keyBadge.textContent = 'M';

  element.append(canvas, keyBadge, hint);

  let floor: MinimapFloor | null = null;
  let base: HTMLCanvasElement | null = null;
  let scale = 1;
  let expanded = false;

  const paint = (): void => {
    if (!floor) {
      return;
    }
    const limit = expanded ? EXPANDED_LIMIT : COLLAPSED_LIMIT;
    scale = scaleFor(floor, limit);
    canvas.width = Math.max(8, Math.round(floor.width * scale + MARGIN * 2));
    canvas.height = Math.max(8, Math.round(floor.height * scale + MARGIN * 2));

    base = document.createElement('canvas');
    base.width = canvas.width;
    base.height = canvas.height;
    const baseContext = base.getContext('2d');
    if (baseContext) {
      paintLayout(baseContext, floor, scale, canvas.height);
    }
  };

  const setExpanded = (next: boolean): void => {
    expanded = next;
    element.classList.toggle('minimap--expanded', next);
    paint();
  };

  const toggle = (): void => setExpanded(!expanded);

  element.addEventListener('click', (event) => {
    event.preventDefault();
    toggle();
  });

  const setFloor = (next: MinimapFloor): void => {
    floor = next;
    paint();
  };

  const update = (state: MinimapState): void => {
    if (!floor || !base) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0);

    // World tile to map tile: the map's origin is the south-west corner of the
    // current room, the world's row 0 is its north edge - so Z flips.
    const mapX = floor.currentX + state.x;
    const mapY = floor.currentY + (floor.currentRows - state.z);
    const px = pixelX(mapX, scale);
    const py = pixelY(mapY, scale, canvas.height);

    if (state.showCone) {
      // The camera sits at "cameraYaw" around the hero and looks back at it.
      const viewX = -Math.sin(state.cameraYaw);
      const viewZ = -Math.cos(state.cameraYaw);
      // The map keeps the world orientation (north is up), so the angle is the
      // world angle - canvas +y is world +z (south).
      const angle = Math.atan2(viewZ, viewX);
      ctx.fillStyle = COLOR_CONE;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, CONE_RADIUS * scale, angle - CONE_HALF_ANGLE, angle + CONE_HALF_ANGLE);
      ctx.closePath();
      ctx.fill();
    }

    // Player arrow: the character faces (sin, cos) in world space.
    const dirX = Math.sin(state.facing);
    const dirZ = Math.cos(state.facing);
    const sideX = -dirZ;
    const sideZ = dirX;
    const size = Math.max(4.5, Math.min(9, scale * 1.6));
    const tip = size * 1.7;
    const back = size;
    const half = size * 1.1;

    ctx.beginPath();
    ctx.moveTo(px + dirX * tip, py + dirZ * tip);
    ctx.lineTo(px - dirX * back + sideX * half, py - dirZ * back + sideZ * half);
    ctx.lineTo(px - dirX * back - sideX * half, py - dirZ * back - sideZ * half);
    ctx.closePath();
    ctx.fillStyle = COLOR_PLAYER;
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, size * 0.28);
    ctx.strokeStyle = COLOR_PLAYER_EDGE;
    ctx.stroke();
  };

  return {
    element,
    get expanded() {
      return expanded;
    },
    setFloor,
    update,
    setExpanded,
    toggle,
  };
}
