/**
 * Dungeon Starter 3D - HUD overlay.
 *
 * Dungeon Hunter style layout: a virtual stick in the bottom left, a compact
 * cluster of six round skill buttons in the bottom right. On top of that the HUD
 * shows where the hero is (biome / floor / room), how the room's gate stands,
 * the hero health bar, a short banner for room changes and a red flash whenever
 * a warden lands a hit.
 *
 * The HUD also detects whether the player uses touch or keyboard/mouse and shows
 * or hides the key badges accordingly.
 */
import type { InputMode, MoveVector } from '../core/input';
import { skillKeyHint, STARTER_SKILLS } from '../core/skills';
import type { SkillDefinition } from '../core/skills';
import { createMinimap } from './minimap';
import type { MinimapFloor, MinimapState } from './minimap';

/** Floor / room / gate line. Structurally identical to the run status. */
export interface HudStatus {
  readonly floorLabel: string;
  readonly roomLabel: string;
  readonly gateLabel: string;
  readonly gateState: 'none' | 'locked' | 'open';
}

export interface HudConfig {
  readonly title: string;
  readonly floorLabel: string;
  readonly roomLabel: string;
  readonly gateLabel: string;
  /** Shows the fullscreen button (hidden when the browser cannot do it). */
  readonly fullscreenAvailable?: boolean;
  readonly onToggleFullscreen?: () => void;
  /** Shows the camera view button (Iso / 3D). */
  readonly onToggleView?: () => void;
  /** Fires on a skill press; false means "still cooling down, do nothing". */
  readonly onSkill?: (index: number) => boolean;
  /**
   * Auto fight switch. Returns the new state, so the button can light up:
   * the run plays the skills by itself and the hero pays for it.
   */
  readonly onToggleAutoFight?: () => boolean;
  /** Opens the character sheet of the running hero (the main menu handles it). */
  readonly onOpenCharacter?: () => void;
  /** Opens the character sheet at the talent block (the talent chip does that). */
  readonly onOpenTalents?: () => void;
}

export interface Hud {
  /** Live stick vector, x = right, z = forward (already normalised). */
  readonly movement: MoveVector;
  setMode(mode: InputMode): void;
  /** Press feedback plus the cooldown sweep (only when the skill fired). */
  pressSkill(index: number): void;
  /** Swaps the whole skill cluster to the kit of a class + talent tree. */
  setSkills(skills: readonly SkillDefinition[]): void;
  /** Shows the auto fight state (button + the red rim around the screen). */
  setAutoFight(active: boolean): void;
  /** Swaps the fullscreen button icon. */
  setFullscreenState(active: boolean): void;
  /** Shows the active camera view on the view button ("ISO" / "3D"). */
  setViewLabel(view: 'iso' | 'wow'): void;
  /** Top left line: the name of the character that is in the run. */
  setTitle(name: string): void;
  /**
   * Cooldowns of the skill cluster follow the character (Haste / Cooldown
   * Reduction): 0.92 = the ring drains in 92 % of the base time.
   */
  setCooldownScale(scale: number): void;
  /** Hands the whole floor to the minimap (call it after a room change). */
  setFloorMap(floor: MinimapFloor): void;
  /** Feeds the live player state into the minimap. */
  updateMinimap(state: MinimapState): void;
  /** Enlarges / shrinks the minimap (also bound to the M key). */
  toggleMinimap(): void;
  /** Floor, room and gate labels. */
  setStatus(status: HudStatus): void;
  /** Hero health bar. */
  setHealth(health: number, maxHealth: number): void;
  /** Talent points the hero has not spent yet (0 hides the chip). */
  setTalentPoints(points: number): void;
  /** Big centered message that fades out by itself. */
  showBanner(title: string, subtitle: string): void;
  /** Short red vignette when a warden hits the hero. */
  flashDamage(): void;
  update(dt: number): void;
  hideBoot(): void;
}

const PRESS_FEEDBACK_MS = 120;
const BANNER_MS = 2600;
const DAMAGE_FLASH_MS = 220;
/** Below this share of health the bar turns red and pulses. */
const LOW_HEALTH = 0.3;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

interface StickHandle {
  readonly element: HTMLElement;
  readonly value: MoveVector;
  reset(): void;
}

function createStick(onTouchInput: () => void): StickHandle {
  const element_ = element('div', 'stick');
  const base = element('div', 'stick__base');
  const knob = element('div', 'stick__knob');
  element_.append(base, knob);

  const value: MoveVector = { x: 0, z: 0 };
  let activePointer: number | null = null;

  const updateFromPointer = (event: PointerEvent): void => {
    const rect = element_.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.34;

    let dx = event.clientX - centerX;
    let dy = event.clientY - centerY;
    const length = Math.hypot(dx, dy);
    if (length > maxRadius && length > 0) {
      const scale = maxRadius / length;
      dx *= scale;
      dy *= scale;
    }
    knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    value.x = dx / maxRadius;
    // Screen up must walk away from the camera, and north in world space is -Z,
    // so a negative pointer offset (up) has to produce a negative Z value.
    value.z = dy / maxRadius;
  };

  const release = (): void => {
    activePointer = null;
    value.x = 0;
    value.z = 0;
    knob.style.transform = '';
    element_.classList.remove('stick--active');
  };

  element_.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch') {
      onTouchInput();
    }
    if (activePointer !== null) {
      return;
    }
    event.preventDefault();
    activePointer = event.pointerId;
    element_.setPointerCapture(event.pointerId);
    element_.classList.add('stick--active');
    updateFromPointer(event);
  });

  element_.addEventListener('pointermove', (event) => {
    if (event.pointerId !== activePointer) {
      return;
    }
    event.preventDefault();
    updateFromPointer(event);
  });

  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    element_.addEventListener(type, (event) => {
      if (activePointer !== null && event.pointerId !== activePointer && type !== 'lostpointercapture') {
        return;
      }
      release();
    });
  }

  return { element: element_, value, reset: release };
}

/** Builds the whole HUD into the given root element. */
export function createHud(root: HTMLElement, config: HudConfig): Hud {
  root.replaceChildren();

  /* ---------------------------------- top ---------------------------------- */

  const top = element('div', 'hud__top');
  const topline = element('div', 'hud__topline');
  const title = element('div', 'hud__title', config.title);
  topline.append(title);

  const actions = element('div', 'hud__actions');

  let fullscreenButton: HTMLButtonElement | null = null;
  if (config.fullscreenAvailable) {
    fullscreenButton = document.createElement('button');
    fullscreenButton.type = 'button';
    fullscreenButton.className = 'hud__fs';
    fullscreenButton.addEventListener('click', (event) => {
      event.preventDefault();
      config.onToggleFullscreen?.();
    });
    actions.append(fullscreenButton);
  }

  let viewButton: HTMLButtonElement | null = null;
  if (config.onToggleView) {
    viewButton = document.createElement('button');
    viewButton.type = 'button';
    viewButton.className = 'hud__view';
    viewButton.textContent = 'ISO';
    viewButton.title = 'Switch camera view: Iso / 3D';
    viewButton.setAttribute('aria-label', 'Switch camera view between iso and 3D');
    viewButton.addEventListener('click', (event) => {
      event.preventDefault();
      config.onToggleView?.();
    });
    actions.append(viewButton);
  }

  if (actions.childElementCount > 0) {
    topline.append(actions);
  }

  const chips = element('div', 'hud__chips');
  const floorChip = element('span', 'chip', config.floorLabel);
  const roomChip = element('span', 'chip chip--room', config.roomLabel);
  const gateChip = element('span', 'chip chip--gate chip--gate-locked', config.gateLabel);
  // Earned talent points sit right next to the gate state: the chip is a button,
  // so a phone player can jump straight into the talent block.
  const talentChip = document.createElement('button');
  talentChip.type = 'button';
  talentChip.className = 'chip chip--talent';
  talentChip.hidden = true;
  talentChip.title = 'Open the character sheet (P) and spend the points';
  talentChip.addEventListener('click', (event) => {
    event.preventDefault();
    config.onOpenTalents?.();
  });
  chips.append(floorChip, roomChip, gateChip, talentChip);

  // Auto fight and the character sheet sit in one row under the chips, so they
  // never collide with the camera buttons in the top right corner.
  const toggles = element('div', 'hud__toggles');
  let autoButton: HTMLButtonElement | null = null;
  let autoLabel: HTMLElement | null = null;

  /** A button with a stroke icon and a label - reads as a button, not a chip. */
  const toggleButton = (
    className: string,
    iconPath: string,
    label: string,
  ): { button: HTMLButtonElement; label: HTMLElement } => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `hud__toggle ${className}`.trim();
    const icon = element('span', 'hud__toggle-icon');
    icon.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${iconPath}" /></svg>`;
    const text = element('span', 'hud__toggle-label', label);
    button.append(icon, text);
    return { button, label: text };
  };

  if (config.onToggleAutoFight) {
    const built = toggleButton(
      'hud__toggle--auto',
      'M13 2 L5 14 h5 l-1 8 8-12 h-5 z',
      'AUTO FIGHT',
    );
    autoButton = built.button;
    autoLabel = built.label;
    autoButton.title = 'Let the skills fire by themselves (F)';
    autoButton.setAttribute('aria-pressed', 'false');
    autoButton.addEventListener('click', (event) => {
      event.preventDefault();
      const next = config.onToggleAutoFight?.();
      if (typeof next === 'boolean') {
        setAutoFight(next);
      }
    });
    toggles.append(autoButton);
  }

  if (config.onOpenCharacter) {
    const built = toggleButton(
      'hud__toggle--hero',
      'M12 8 m-3.6 0 a3.6 3.6 0 1 0 7.2 0 a3.6 3.6 0 1 0 -7.2 0 M4.5 20.5 c0-3.6 3.4-5.5 7.5-5.5 s7.5 1.9 7.5 5.5',
      'CHARACTER',
    );
    built.button.title = 'Character sheet - P';
    built.button.setAttribute('aria-label', 'Open the character sheet');
    built.button.addEventListener('click', (event) => {
      event.preventDefault();
      config.onOpenCharacter?.();
    });
    toggles.append(built.button);
  }

  const healthBar = element('div', 'hud__health');
  const healthFill = element('span', 'hud__health-fill');
  const healthText = element('span', 'hud__health-text', '100 / 100');
  healthBar.append(healthFill, healthText);

  const hint = element('p', 'hud__hint');
  const hintKeyboard = element(
    'span',
    'hint-keyboard',
    `WASD: move. ${skillKeyHint()}: skills. F: auto fight. P: character sheet. ` +
      'Wheel / + -: zoom. Map: M. View: V.',
  );
  const hintTouch = element(
    'span',
    'hint-touch',
    'Stick: move. Tap a skill. Walk into a doorway or portal to change room.',
  );
  hint.append(hintKeyboard, hintTouch);

  const zoomHint = element(
    'p',
    'hud__zoomhint',
    'Wheel / pinch / + -: zoom in both views. 3D: drag to look around, Q / E to turn, C re-centres.',
  );
  top.append(topline, chips);
  if (toggles.childElementCount > 0) {
    top.append(toggles);
  }
  top.append(healthBar, hint, zoomHint);

  /* -------------------------------- controls ------------------------------- */

  const minimap = createMinimap();
  const stick = createStick(() => setMode('touch'));

  const skills = element('div', 'hud__skills');
  /** The six buttons of the character that is in the run right now. */
  let currentSkills: readonly SkillDefinition[] = STARTER_SKILLS;
  let cooldowns = new Array<number>(currentSkills.length).fill(0);
  const cooldownNodes: HTMLElement[] = [];
  const buttons: HTMLButtonElement[] = [];
  /** Cooldowns follow the character (Haste / Cooldown Reduction). */
  let cooldownScale = 1;

  /** (Re)builds the whole skill cluster - every class + tree has its own kit. */
  function buildSkills(next: readonly SkillDefinition[]): void {
    currentSkills = next;
    skills.replaceChildren();
    buttons.length = 0;
    cooldownNodes.length = 0;
    cooldowns = new Array<number>(next.length).fill(0);

    next.forEach((skill, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `skill skill--${skill.kind}`;
      button.dataset.slot = String(index);
      button.setAttribute('aria-label', `${skill.name} (${skill.kind} skill)`);
      button.title = `${skill.name} - ${skill.keyBadge}${
        skill.altKeys.length > 0 ? ` or ${skill.altKeys.join(' / ')}` : ''
      }`;

      const icon = element('span', 'skill__icon');
      icon.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${skill.iconPath}" /></svg>`;
      const label = element('span', 'skill__label', skill.name);
      const badge = element('span', 'skill__key', skill.keyBadge);
      const cooldownNode = element('span', 'skill__cd');

      button.append(icon, label, badge, cooldownNode);
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        setMode(event.pointerType === 'touch' ? 'touch' : 'keyboard');
        pressSkill(index);
      });
      button.addEventListener('click', (event) => {
        // A pointer press already fired the skill; no synthetic click needed.
        event.preventDefault();
      });

      skills.append(button);
      buttons.push(button);
      cooldownNodes.push(cooldownNode);
    });
  }

  buildSkills(STARTER_SKILLS);

  // Banner (room changes, gate unlocked, death) and the damage vignette.
  const banner = element('div', 'banner');
  const bannerTitle = element('p', 'banner__title');
  const bannerText = element('p', 'banner__text');
  banner.append(bannerTitle, bannerText);

  const hurt = element('div', 'hurt');

  // The damage vignette is painted first, so the HUD stays readable on top of it.
  root.append(hurt, top, minimap.element, stick.element, skills, banner);

  /* --------------------------------- state --------------------------------- */

  let bannerTimer = 0;
  let damageTimer = 0;

  function pressSkill(index: number): void {
    const button = buttons[index];
    const skill = currentSkills[index];
    if (!button || !skill) {
      return;
    }
    // The run decides: a skill that is still cooling down does nothing at all.
    const allowed = config.onSkill ? config.onSkill(index) : true;
    if (!allowed) {
      button.classList.add('skill--blocked');
      window.setTimeout(() => button.classList.remove('skill--blocked'), 160);
      return;
    }
    button.classList.add('skill--pressed');
    window.setTimeout(() => button.classList.remove('skill--pressed'), PRESS_FEEDBACK_MS);
    cooldowns[index] = skill.cooldown * cooldownScale;
  }

  function setMode(mode: InputMode): void {
    document.body.classList.toggle('mode-touch', mode === 'touch');
    document.body.classList.toggle('mode-keyboard', mode === 'keyboard');
  }

  /** Two stroke icons: expand (enter) and shrink (leave) the screen. */
  const FULLSCREEN_ICONS = {
    enter: 'M4 9 V4 h5 M20 15 v5 h-5 M15 4 h5 v5 M9 20 H4 v-5',
    leave: 'M9 4 v5 H4 M20 9 h-5 V4 M15 20 v-5 h5 M4 15 h5 v5',
  } as const;

  function setFullscreenState(active: boolean): void {
    if (!fullscreenButton) {
      return;
    }
    const path = active ? FULLSCREEN_ICONS.leave : FULLSCREEN_ICONS.enter;
    fullscreenButton.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" /></svg>`;
    fullscreenButton.title = active ? 'Leave fullscreen' : 'Fullscreen';
    fullscreenButton.setAttribute(
      'aria-label',
      active ? 'Leave fullscreen' : 'Enter fullscreen',
    );
  }

  setFullscreenState(false);

  function setViewLabel(view: 'iso' | 'wow'): void {
    const isWow = view === 'wow';
    document.body.classList.toggle('view-wow', isWow);
    if (!viewButton) {
      return;
    }
    viewButton.textContent = isWow ? '3D' : 'ISO';
    viewButton.title = isWow ? 'Switch back to the iso overview' : 'Switch to the 3D camera';
  }

  /** Auto fight: the button lights up and the whole screen gets a red rim. */
  function setAutoFight(active: boolean): void {
    document.body.classList.toggle('auto-fight', active);
    if (!autoButton) {
      return;
    }
    autoButton.classList.toggle('hud__toggle--on', active);
    if (autoLabel) {
      autoLabel.textContent = active ? 'AUTO FIGHT: ON' : 'AUTO FIGHT';
    }
    autoButton.setAttribute('aria-pressed', active ? 'true' : 'false');
    autoButton.title = active
      ? 'Auto fight is on: half damage dealt, double damage taken (F)'
      : 'Let the skills fire by themselves (F)';
  }

  /** Top left line: the character that is currently in the run. */
  function setTitle(name: string): void {
    title.textContent = name;
  }

  /** Skill cooldowns follow the hero (Haste / Cooldown Reduction). */
  function setCooldownScale(scale: number): void {
    cooldownScale = Math.min(2, Math.max(0.4, scale));
  }

  /** Swaps the buttons to the kit of the character (class + talent tree). */
  function setSkills(next: readonly SkillDefinition[]): void {
    buildSkills(next);
  }

  function setStatus(status: HudStatus): void {
    floorChip.textContent = status.floorLabel;
    roomChip.textContent = status.roomLabel;
    gateChip.textContent = status.gateLabel;
    gateChip.classList.toggle('chip--gate-open', status.gateState === 'open');
    gateChip.classList.toggle('chip--gate-locked', status.gateState === 'locked');
  }

  function setHealth(current: number, maxHealth: number): void {
    const max = Math.max(1, maxHealth);
    const ratio = Math.min(1, Math.max(0, current / max));
    healthFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    healthText.textContent = `${Math.round(current)} / ${Math.round(max)}`;
    healthBar.classList.toggle('hud__health--low', ratio <= LOW_HEALTH);
  }

  /** Unspent talent points: the chip only exists while there is something to spend. */
  function setTalentPoints(points: number): void {
    const count = Math.max(0, Math.trunc(points));
    talentChip.hidden = count === 0;
    talentChip.textContent = count === 1 ? '1 talent point' : `${count} talent points`;
    talentChip.setAttribute(
      'aria-label',
      count === 1 ? '1 talent point unspent' : `${count} talent points unspent`,
    );
  }

  function showBanner(nextTitle: string, text: string): void {
    bannerTitle.textContent = nextTitle;
    bannerText.textContent = text;
    banner.classList.add('banner--show');
    window.clearTimeout(bannerTimer);
    bannerTimer = window.setTimeout(() => banner.classList.remove('banner--show'), BANNER_MS);
  }

  function flashDamage(): void {
    hurt.classList.add('hurt--active');
    window.clearTimeout(damageTimer);
    damageTimer = window.setTimeout(() => hurt.classList.remove('hurt--active'), DAMAGE_FLASH_MS);
  }

  function update(dt: number): void {
    for (let index = 0; index < cooldowns.length; index += 1) {
      const remaining = cooldowns[index] ?? 0;
      if (remaining <= 0) {
        continue;
      }
      const next = Math.max(0, remaining - dt);
      cooldowns[index] = next;
      const total = (currentSkills[index]?.cooldown ?? 1) * cooldownScale;
      cooldownNodes[index]?.style.setProperty('--cd', (next / total).toFixed(3));
    }
  }

  function hideBoot(): void {
    const boot = document.getElementById('boot');
    if (!boot) {
      return;
    }
    boot.classList.add('boot--hidden');
    window.setTimeout(() => boot.remove(), 340);
  }

  setHealth(100, 100);
  setTalentPoints(0);

  return {
    movement: stick.value,
    setMode,
    pressSkill,
    setSkills,
    setAutoFight,
    setFullscreenState,
    setViewLabel,
    setTitle,
    setCooldownScale,
    setFloorMap: (floor: MinimapFloor) => minimap.setFloor(floor),
    updateMinimap: (state) => minimap.update(state),
    toggleMinimap: () => minimap.toggle(),
    setStatus,
    setHealth,
    setTalentPoints,
    showBanner,
    flashDamage,
    update,
    hideBoot,
  };
}
