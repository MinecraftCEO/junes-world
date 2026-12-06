/**
 * Dungeon Starter 3D - title screen, character creation and the save slot list.
 *
 * The whole out-of-game flow lives here:
 * 1. Title: "Create New Game" / "Load Game",
 * 2. Creation: gender, one of eight races (with its real stat bonuses), one of
 *    eight classes and the full talent trees of that class, then a name,
 * 3. Load list: one card per saved character (100 slots, one character each),
 * 4. Character sheet: the running character, read only (opened with P).
 *
 * Every number shown here comes from `src/core/character.ts` and
 * `src/core/stats.ts` - the screen never invents a bonus that the fight does not
 * grant. The menu only talks to the rest of the game through `onStart`.
 */
import {
  CLASSES,
  GENDERS,
  RACES,
  defaultTreeId,
  findClass,
  findRace,
  findTree,
  genderLabel,
  identityLabel,
  raceBonusLabel,
  rankLabel,
  specializationLabel,
  statBonusLabel,
  treeTalents,
} from '../core/character';
import type {
  CharacterIdentity,
  ClassId,
  Gender,
  RaceBonus,
  RaceDefinition,
  RaceId,
  Talent,
  TalentTree,
} from '../core/character';
import { loadoutFor } from '../core/kits';
import {
  MAX_NAME_LENGTH,
  MAX_SLOTS,
  awardTalentPoints as storeTalentPoints,
  createCharacterSave,
  isNameValid,
  nextFreeSlot,
  replaceSave,
  sortSaves,
  withTalents,
} from '../core/saves';
import type { CharacterSave } from '../core/saves';
import { loadSaves, writeSaves } from '../core/saveStorage';
import { statsWithBonuses, statsSummary } from '../core/stats';
import {
  allocationBonuses,
  allocationPoints,
  canSpendPoint,
  spendTalentPoint,
  talentBonusLabel,
  talentMaxPoints,
  talentPoints,
  talentProgressLabel,
} from '../core/talents';
import type { TalentAllocation } from '../core/talents';

export interface MainMenuOptions {
  /** The player pressed "Enter Dungeon" on a character. */
  readonly onStart: (save: CharacterSave) => void;
  /** A talent point was spent: the run should pick up the new values at once. */
  readonly onTalentChange?: (save: CharacterSave) => void;
}

export interface MainMenu {
  readonly element: HTMLElement;
  readonly isOpen: boolean;
  /** Character that is in the run right now (null before the first start). */
  readonly active: CharacterSave | null;
  /** Title screen with Create New Game / Load Game. */
  openTitle(): void;
  /** Sheet of the running character, with the talent points (falls back to the title). */
  openSheet(): void;
  /** The hero earned talent points (a gate opened); null when nobody is in the run. */
  awardTalentPoints(points: number): CharacterSave | null;
  close(): void;
}

function node<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = className;
  element.textContent = label;
  element.addEventListener('click', (event) => {
    event.preventDefault();
    onClick();
  });
  return element;
}

/** A titled block of the creation screen. */
function section(title: string, note: string, body: HTMLElement): HTMLElement {
  const wrapper = node('section', 'menu__section');
  const head = node('div', 'menu__section-head');
  head.append(node('h3', 'menu__section-title', title));
  if (note.length > 0) {
    head.append(node('p', 'menu__section-note', note));
  }
  wrapper.append(head, body);
  return wrapper;
}

/** One talent line: name plus what it does. */
function talentItem(talent: Talent): HTMLElement {
  const item = node('li', talent.rank === 1 ? 'talent talent--ultimate' : 'talent');
  item.append(node('span', 'talent__name', talent.name), node('span', 'talent__effect', talent.effect));
  return item;
}

function rankBlock(title: string, talents: readonly Talent[]): HTMLElement {
  const block = node('div', 'rank');
  block.append(node('h5', 'rank__title', title));
  const list = node('ul', 'rank__list');
  list.append(...talents.map(talentItem));
  block.append(list);
  return block;
}

/** A collapsible talent tree: the head is a button, the body only exists open. */
function treeBlock(tree: TalentTree, expanded: boolean, onToggle: () => void): HTMLElement {
  const wrapper = node('div', expanded ? 'tree tree--open' : 'tree');
  const head = document.createElement('button');
  head.type = 'button';
  head.className = 'tree__head';
  head.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  head.append(
    node('span', 'tree__name', tree.name),
    node('span', 'tree__theme', tree.theme),
    node('span', 'tree__count', talentCount(tree)),
  );
  head.addEventListener('click', (event) => {
    event.preventDefault();
    onToggle();
  });
  wrapper.append(head);
  if (expanded) {
    const body = node('div', 'tree__body');
    body.append(
      ...tree.groups.map((group) => rankBlock(rankLabel(group.rank), group.talents)),
      rankBlock(rankLabel(1), [tree.ultimate]),
    );
    wrapper.append(body);
  }
  return wrapper;
}

/**
 * One talent row of the running hero: what it does, how many points it holds and
 * a + button that spends the next point.
 */
function talentSpendItem(
  talent: Talent,
  allocation: TalentAllocation,
  availablePoints: number,
  onSpend: (talentId: string) => void,
): HTMLElement {
  const spent = talentPoints(talent, allocation);
  const max = talentMaxPoints(talent);
  const item = node('li', talent.rank === 1 ? 'talent talent--ultimate' : 'talent');
  if (spent > 0) {
    item.classList.add('talent--learned');
  }
  if (spent >= max) {
    item.classList.add('talent--maxed');
  }
  item.append(
    node('span', 'talent__name', talent.name),
    node('span', 'talent__effect', talent.effect),
  );

  const meta = node('span', 'talent__meta');
  meta.append(
    node('span', 'talent__points', `${spent} / ${max}`),
    node('span', 'talent__bonus', `${talentBonusLabel(talent)} per point`),
  );
  item.append(meta);

  const open = canSpendPoint(talent, allocation, availablePoints);
  const spend = button('+', 'talent__spend', () => onSpend(talent.id));
  spend.disabled = !open;
  spend.title = open
    ? `Spend 1 point on ${talent.name}`
    : spent >= max
      ? `${talent.name} is at its full rank`
      : 'No talent point left - clear a room first';
  spend.setAttribute('aria-label', spend.title);
  item.append(spend);
  return item;
}

/** The talent tree of the running hero: every row carries its own + button. */
function talentSpendBlock(
  tree: TalentTree,
  allocation: TalentAllocation,
  availablePoints: number,
  onSpend: (talentId: string) => void,
): HTMLElement {
  const wrapper = node('div', 'tree tree--open tree--spend');
  const head = node('div', 'tree__head');
  head.append(
    node('span', 'tree__name', tree.name),
    node('span', 'tree__theme', tree.theme),
    node('span', 'tree__count', talentProgressLabel(tree, allocation)),
  );
  wrapper.append(head);

  const body = node('div', 'tree__body');
  const rows = (title: string, talents: readonly Talent[]): HTMLElement => {
    const block = node('div', 'rank');
    block.append(node('h5', 'rank__title', title));
    const list = node('ul', 'rank__list');
    list.append(
      ...talents.map((talent) =>
        talentSpendItem(talent, allocation, availablePoints, onSpend),
      ),
    );
    block.append(list);
    return block;
  };
  body.append(
    ...tree.groups.map((group) => rows(rankLabel(group.rank), group.talents)),
    rows(rankLabel(1), [tree.ultimate]),
  );
  wrapper.append(body);
  return wrapper;
}

/** The derived combat values (race plus spent talents) as chips. */
function statLine(raceId: string, extra: readonly RaceBonus[] = []): HTMLElement {
  const line = node('div', 'statline');
  for (const entry of statsSummary(statsWithBonuses(raceId, extra))) {
    const item = node('span', 'statline__item');
    item.append(node('span', 'statline__label', entry.label), node('span', 'statline__value', entry.value));
    line.append(item);
  }
  return line;
}

/** All bonuses of a race as badges. */
function bonusRow(race: RaceDefinition): HTMLElement {
  const row = node('div', 'badge-row');
  for (const bonus of race.bonuses) {
    row.append(node('span', 'badge', statBonusLabel(bonus)));
  }
  return row;
}

/** Counts the talents of a tree (used in the tree head line). */
function talentCount(tree: TalentTree): string {
  return `${treeTalents(tree).length} talents`;
}

/** "3 talent points to spend - 7 spent" for a save card. */
function talentPointsText(save: CharacterSave): string {
  const tree = findTree(save.classId, save.treeId);
  const spent = allocationPoints(tree, save.talents);
  return `${save.talentPoints} talent point(s) to spend - ${spent} spent`;
}

/** A selectable card: name, optional role line, detail text. */
function pickCard(
  active: boolean,
  name: string,
  role: string,
  detail: string,
  onPick: () => void,
): HTMLButtonElement {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = active ? 'card card--active' : 'card';
  card.setAttribute('aria-pressed', active ? 'true' : 'false');
  card.append(node('span', 'card__name', name));
  if (role.length > 0) {
    card.append(node('span', 'card__role', role));
  }
  if (detail.length > 0) {
    card.append(node('span', 'card__detail', detail));
  }
  card.addEventListener('click', (event) => {
    event.preventDefault();
    onPick();
  });
  return card;
}

/** The six buttons of a class + tree, with the real icon of the kit. */
function skillChips(classId: ClassId, treeId: string): HTMLElement {
  const row = node('div', 'skillchips');
  loadoutFor(classId, treeId).forEach((skill, index) => {
    const chip = node('span', `skillchip skillchip--${skill.kind}`);
    const icon = node('span', 'skillchip__icon');
    icon.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${skill.iconPath}" /></svg>`;
    chip.append(icon, node('span', 'skillchip__name', `${index + 1}. ${skill.name}`));
    chip.title = `${skill.name} - ${skill.cooldown} s cooldown`;
    row.append(chip);
  });
  return row;
}
export function createMainMenu(options: MainMenuOptions): MainMenu {
  let saves: readonly CharacterSave[] = loadSaves();
  let active: CharacterSave | null = null;
  let isOpen = false;
  /** Set when the browser refused to store a character (private mode). */
  let storageWarning = false;

  const root = node('div', 'menu');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Main menu');
  const panel = node('div', 'menu__panel');
  root.append(panel);

  /** What the player has picked in the creation screen. */
  interface Draft {
    gender: Gender;
    raceId: RaceId;
    classId: ClassId;
    /** The specialization: one of the three trees of the class. */
    treeId: string;
    name: string;
  }

  const freshDraft = (): Draft => ({
    gender: 'female',
    raceId: RACES[0]!.id,
    classId: CLASSES[0]!.id,
    treeId: CLASSES[0]!.trees[0]!.id,
    name: '',
  });

  let draft: Draft = freshDraft();
  /** Expanded tree of the read-only character sheet. */
  let sheetTree = '';

  function show(view: HTMLElement): void {
    panel.replaceChildren(view);
    panel.scrollTop = 0;
    root.classList.add('menu--open');
    isOpen = true;
  }

  function close(): void {
    isOpen = false;
    root.classList.remove('menu--open');
  }

  function newId(): string {
    const random = globalThis.crypto?.randomUUID?.();
    return random ?? `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
  }

  /* ---------------------------------- title -------------------------------- */

  function buildTitle(): HTMLElement {
    const view = node('div', 'menu__view menu__view--title');
    view.append(
      node('h1', 'menu__logo', 'Dungeon 4 Ever'),
      node('p', 'menu__tagline', 'Pick a race, pick a class, and crawl.'),
    );
    const main = node('div', 'menu__main');
    main.append(
      button('Create New Game', 'menu__button menu__button--primary', openCreate),
      button(
        saves.length > 0 ? `Load Game (${saves.length})` : 'Load Game',
        'menu__button',
        () => openList(null),
      ),
    );
    view.append(main);
    view.append(
      node(
        'p',
        'menu__hint',
        saves.length > 0
          ? `${saves.length} of ${MAX_SLOTS} character slots used.`
          : `No characters yet - "Create New Game" makes your first hero. ${MAX_SLOTS} slots are waiting.`,
      ),
    );
    return view;
  }

  function openTitle(): void {
    show(buildTitle());
  }
  /* -------------------------------- creation ------------------------------- */

  /** WoW-style creation: one decision per step, Back and Next in between. */
  const STEPS = ['Gender', 'Race', 'Class', 'Specialization', 'Name'] as const;
  let step = 0;

  const stepLabel = (): string => STEPS[step] ?? STEPS[0];

  function stepBack(): void {
    if (step === 0) {
      openTitle();
      return;
    }
    step -= 1;
    show(buildCreate());
  }

  function stepNext(): void {
    if (step >= STEPS.length - 1) {
      return;
    }
    step += 1;
    show(buildCreate());
  }

  /** "Step 2 of 5 - Race" plus one dot per step. */
  function buildProgress(): HTMLElement {
    const wrap = node('div', 'menu__stack');
    const bar = node('div', 'steps');
    STEPS.forEach((label, index) => {
      const dot = node(
        'span',
        index === step ? 'step step--active' : index < step ? 'step step--done' : 'step',
        String(index + 1),
      );
      dot.title = label;
      bar.append(dot);
    });
    wrap.append(node('p', 'menu__step', `Step ${step + 1} of ${STEPS.length} - ${stepLabel()}`), bar);
    return wrap;
  }

  interface StepContent {
    readonly title: string;
    readonly note: string;
    readonly body: HTMLElement;
  }

  /** The body of the current step - only one step is ever on screen. */
  function buildStepContent(): StepContent {
    if (step === 0) {
      return genderStep();
    }
    if (step === 1) {
      return raceStep();
    }
    if (step === 2) {
      return classStep();
    }
    if (step === 3) {
      return treeStep();
    }
    return nameStep();
  }

  function buildCreate(): HTMLElement {
    const view = node('div', 'menu__view menu__view--create');
    const header = node('div', 'menu__header');
    header.append(
      button('Main menu', 'menu__link', openTitle),
      node('h2', 'menu__headline', 'Create New Game'),
    );
    const content = buildStepContent();
    view.append(header, buildProgress(), section(content.title, content.note, content.body));

    const footer = node('div', 'menu__footer');
    footer.append(button(step === 0 ? 'Cancel' : 'Back', 'menu__button', stepBack));
    if (step < STEPS.length - 1) {
      footer.append(button('Next', 'menu__button menu__button--primary', stepNext));
    }
    view.append(footer);
    return view;
  }

  /** Step 1: male or female (the model is the same for now). */
  function genderStep(): StepContent {
    const body = node('div', 'card-grid');
    for (const gender of GENDERS) {
      body.append(
        pickCard(gender.id === draft.gender, gender.name, '', '', () => {
          draft.gender = gender.id;
          show(buildCreate());
        }),
      );
    }
    return {
      title: 'Gender',
      note: 'Only the character sheet uses it for now - all heroes share the same knight model.',
      body,
    };
  }

  /** Step 2: one of eight races, with the bonuses it really grants. */
  function raceStep(): StepContent {
    const body = node('div', 'menu__stack');
    const grid = node('div', 'card-grid');
    for (const race of RACES) {
      const card = pickCard(race.id === draft.raceId, race.name, '', race.description, () => {
        draft.raceId = race.id;
        show(buildCreate());
      });
      card.append(bonusRow(race));
      grid.append(card);
    }
    const race = findRace(draft.raceId) ?? RACES[0]!;
    body.append(grid, node('h4', 'menu__subhead', 'Your values with this race'), statLine(race.id));
    return {
      title: 'Race',
      note: 'Every race grants two permanent bonuses - these are the real values the hero gets in the dungeon.',
      body,
    };
  }

  /** Step 3: how the hero fights. */
  function classStep(): StepContent {
    const body = node('div', 'menu__stack');
    const grid = node('div', 'card-grid');
    for (const entry of CLASSES) {
      const card = pickCard(entry.id === draft.classId, entry.name, entry.role, entry.description, () => {
        draft.classId = entry.id;
        draft.treeId = defaultTreeId(entry.id);
        show(buildCreate());
      });
      card.append(node('span', 'card__trees', entry.trees.map((tree) => tree.name).join(' - ')));
      grid.append(card);
    }
    const entry = findClass(draft.classId) ?? CLASSES[0]!;
    body.append(grid, node('p', 'menu__note', `${entry.role}: ${entry.description}`));
    return {
      title: 'Class',
      note: 'Each class has three talent trees. The next step picks the one your hero lives by.',
      body,
    };
  }

  /** Step 4: the specialization - it decides the six skill buttons. */
  function treeStep(): StepContent {
    const entry = findClass(draft.classId) ?? CLASSES[0]!;
    const body = node('div', 'menu__stack');
    const grid = node('div', 'card-grid');
    for (const tree of entry.trees) {
      const card = pickCard(tree.id === draft.treeId, tree.name, '', tree.theme, () => {
        draft.treeId = tree.id;
        show(buildCreate());
      });
      card.append(node('span', 'card__trees', talentCount(tree)));
      grid.append(card);
    }
    const tree = findTree(entry.id, draft.treeId) ?? entry.trees[0]!;
    const detail = node('div', 'tree-grid');
    detail.append(treeBlock(tree, true, () => undefined));
    body.append(
      grid,
      node('h4', 'menu__subhead', `${tree.name} - ${tree.theme}`),
      detail,
      node('h4', 'menu__subhead', 'Your six buttons'),
      skillChips(entry.id, tree.id),
    );
    return {
      title: 'Specialization',
      note: 'Pick one tree. Its six buttons are what you press in the dungeon.',
      body,
    };
  }

  /** Step 5: name, summary and save. */
  function nameStep(): StepContent {
    const race = findRace(draft.raceId) ?? RACES[0]!;
    const entry = findClass(draft.classId) ?? CLASSES[0]!;
    const tree = findTree(entry.id, draft.treeId) ?? entry.trees[0]!;
    const body = node('div', 'menu__stack');
    body.append(
      node(
        'p',
        'menu__note',
        `${genderLabel(draft.gender)} - ${race.name} ${entry.name} - ${tree.name}`,
      ),
      node('p', 'menu__note', raceBonusLabel(race)),
      statLine(race.id),
      node('h4', 'menu__subhead', 'Your six buttons'),
      skillChips(entry.id, tree.id),
    );

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'menu__input';
    nameInput.maxLength = MAX_NAME_LENGTH;
    nameInput.placeholder = 'Hero name';
    nameInput.autocomplete = 'off';
    nameInput.spellcheck = false;
    nameInput.value = draft.name;
    nameInput.setAttribute('aria-label', 'Hero name');

    const saveRow = node('div', 'menu__footer');
    const saveHint = node('span', 'menu__hint', '');
    const saveButton = button('Save character', 'menu__button menu__button--primary', commit);
    saveRow.append(saveButton, saveHint);

    const paintSaveState = (): void => {
      const free = nextFreeSlot(saves);
      const valid = isNameValid(draft.name);
      saveButton.disabled = !valid || free === null;
      saveHint.textContent =
        free === null
          ? `All ${MAX_SLOTS} slots are used - delete a character first.`
          : valid
            ? `Will be saved in slot ${free + 1} of ${MAX_SLOTS}.`
            : `A name with 2 to ${MAX_NAME_LENGTH} characters is required.`;
    };

    nameInput.addEventListener('input', () => {
      draft.name = nameInput.value;
      paintSaveState();
    });
    nameInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        commit();
      }
    });

    body.append(node('h4', 'menu__subhead', 'Name'), nameInput, saveRow);
    paintSaveState();
    return {
      title: 'Name & save',
      note: `One character per slot - ${MAX_SLOTS} slots in total.`,
      body,
    };
  }

  /** Writes the finished character into the next free slot and shows the list. */
  function commit(): void {
    const identity: CharacterIdentity = {
      name: draft.name,
      gender: draft.gender,
      raceId: draft.raceId,
      classId: draft.classId,
      treeId: draft.treeId,
    };
    const save = createCharacterSave(identity, saves, { now: Date.now(), id: newId() });
    if (!save) {
      console.warn('[DungeonStarter] character not saved: name or free slot missing.');
      return;
    }
    saves = sortSaves([...saves, save]);
    storageWarning = !writeSaves(saves);
    if (storageWarning) {
      console.warn('[DungeonStarter] character could not be stored - it lives until the tab closes.');
    }
    active = save;
    console.info(
      `[DungeonStarter] character saved: ${identityLabel(save)} ` +
        `(${specializationLabel(save)}, slot ${save.slot + 1})`,
    );
    openList(save.id);
  }

  function openCreate(): void {
    draft = freshDraft();
    step = 0;
    show(buildCreate());
  }
  /* ------------------------------- save list ------------------------------- */

  function saveCard(save: CharacterSave, highlighted: boolean): HTMLElement {
    const race = findRace(save.raceId);
    const entry = findClass(save.classId);
    const tree = findTree(save.classId, save.treeId);
    const stats = statsWithBonuses(save.raceId, allocationBonuses(tree, save.talents));
    const card = node('div', highlighted ? 'savecard savecard--active' : 'savecard');
    const head = node('div', 'savecard__head');
    head.append(
      node('span', 'savecard__name', save.name),
      node('span', 'savecard__slot', `Slot ${save.slot + 1}`),
    );
    card.append(
      head,
      node(
        'p',
        'savecard__meta',
        `${race?.name ?? save.raceId} ${entry?.name ?? save.classId} ` +
          `(${specializationLabel(save)}) - ${genderLabel(save.gender)}`,
      ),
      node(
        'p',
        'savecard__stats',
        `${stats.maxHealth} health - ${Math.round(stats.damageMultiplier * 100)} % damage - ` +
          `${Math.round(stats.cooldownSpeed * 100)} % cooldown speed`,
      ),
      node('p', 'savecard__talents', talentPointsText(save)),
    );
    if (race) {
      card.append(bonusRow(race));
    }
    const actions = node('div', 'savecard__actions');
    actions.append(
      button('Enter Dungeon', 'menu__button menu__button--primary', () => startSave(save)),
      button('Delete', 'menu__button menu__button--danger', () => removeSave(save)),
    );
    card.append(actions);
    return card;
  }

  function buildList(highlight: string | null): HTMLElement {
    const view = node('div', 'menu__view menu__view--list');
    const header = node('div', 'menu__header');
    header.append(button('Back', 'menu__link', openTitle), node('h2', 'menu__headline', 'Load Game'));
    view.append(header, node('p', 'menu__note', `${saves.length} of ${MAX_SLOTS} slots used.`));
    if (storageWarning) {
      view.append(
        node(
          'p',
          'menu__warn',
          'The browser refused to store the character list - everything here is gone after a reload.',
        ),
      );
    }
    if (saves.length === 0) {
      const empty = node('div', 'menu__empty');
      empty.append(
        node('p', 'menu__hint', 'No characters yet.'),
        button('Create New Game', 'menu__button menu__button--primary', openCreate),
      );
      view.append(empty);
      return view;
    }
    const list = node('div', 'savelist');
    for (const save of saves) {
      list.append(saveCard(save, save.id === highlight));
    }
    view.append(list, button('Create New Game', 'menu__button', openCreate));
    return view;
  }

  function openList(highlight: string | null): void {
    show(buildList(highlight));
  }

  function startSave(save: CharacterSave): void {
    active = save;
    close();
    console.info(`[DungeonStarter] entering the dungeon as ${identityLabel(save)}`);
    options.onStart(save);
  }

  function removeSave(save: CharacterSave): void {
    if (!window.confirm(`Delete ${save.name}? This cannot be undone.`)) {
      return;
    }
    saves = saves.filter((entry) => entry.id !== save.id);
    storageWarning = !writeSaves(saves);
    if (active?.id === save.id) {
      active = null;
    }
    console.info(`[DungeonStarter] character deleted: ${save.name} (slot ${save.slot + 1})`);
    openList(null);
  }
  /* ---------------------------- character sheet ---------------------------- */

  function buildSheet(): HTMLElement {
    const save = active;
    if (!save) {
      return buildTitle();
    }
    const race = findRace(save.raceId);
    const entry = findClass(save.classId);
    const view = node('div', 'menu__view menu__view--sheet');
    const header = node('div', 'menu__header');
    header.append(button('Back to game', 'menu__link', close), node('h2', 'menu__headline', save.name));
    view.append(header);
    view.append(
      node(
        'p',
        'menu__note',
        `${genderLabel(save.gender)} - ${race?.name ?? save.raceId} ${entry?.name ?? save.classId}` +
          (race ? ` - ${raceBonusLabel(race)}` : ''),
      ),
    );
    if (entry) {
      view.append(node('p', 'menu__note', `${entry.role}: ${entry.description}`));
      view.append(
        section(
          `Specialization: ${specializationLabel(save)}`,
          'The six buttons of this character.',
          skillChips(entry.id, save.treeId),
        ),
      );
    }
    const tree = findTree(save.classId, save.treeId);
    view.append(
      section(
        'Values',
        'Race bonuses plus every talent point you have spent.',
        statLine(save.raceId, allocationBonuses(tree, save.talents)),
      ),
    );
    if (entry) {
      const trees = node('div', 'tree-grid');
      if (tree) {
        trees.append(talentSpendBlock(tree, save.talents, save.talentPoints, spendPoint(tree)));
      }
      trees.append(
        ...entry.trees
          .filter((other) => other.id !== save.treeId)
          .map((other) =>
            treeBlock(other, other.id === sheetTree, () => {
              sheetTree = sheetTree === other.id ? '' : other.id;
              show(buildSheet());
            }),
          ),
      );
      view.append(
        section(
          'Talents',
          save.talentPoints > 0
            ? `${save.talentPoints} point(s) to spend - tap + next to a talent.` +
                ' Every gate that opens and every guardian that falls pays.'
            : 'No point left. Clear a room or the floor guardian to earn more.',
          trees,
        ),
      );
    }
    return view;
  }

  /** Spends one talent point of the running hero and stores it right away. */
  function spendPoint(tree: TalentTree): (talentId: string) => void {
    return (talentId: string): void => {
      const save = active;
      if (!save) {
        return;
      }
      const spend = spendTalentPoint(tree, save.talents, save.talentPoints, talentId);
      if (!spend) {
        return;
      }
      const updated = withTalents(save, spend.allocation, spend.availablePoints, Date.now());
      active = updated;
      saves = replaceSave(saves, updated);
      storageWarning = !writeSaves(saves);
      console.info(
        `[DungeonStarter] talent ${spend.talent.name} now at ${spend.points} point(s), ` +
          `${spend.availablePoints} talent point(s) left`,
      );
      options.onTalentChange?.(updated);
      show(buildSheet());
    };
  }

  /** The hero earned talent points (a gate opened / the guardian fell). */
  function awardTalentPoints(points: number): CharacterSave | null {
    const save = active;
    if (!save || points <= 0) {
      return null;
    }
    const updated = storeTalentPoints(save, points, Date.now());
    active = updated;
    saves = replaceSave(saves, updated);
    storageWarning = !writeSaves(saves);
    if (isOpen) {
      show(buildSheet());
    }
    return updated;
  }

  function openSheet(): void {
    if (!active) {
      openTitle();
      return;
    }
    show(buildSheet());
  }

  return {
    element: root,
    get isOpen() {
      return isOpen;
    },
    get active() {
      return active;
    },
    openTitle,
    openSheet,
    awardTalentPoints,
    close,
  };
}

