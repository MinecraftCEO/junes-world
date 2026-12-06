/**
 * Headless smoke test of the main menu.
 *
 * `npm run check` bundles `src/ui/mainMenu.ts` into tmp/mainMenu.mjs; this file
 * runs the real menu against a tiny fake DOM, so the whole flow is proven
 * without a browser: title -> step by step creation (gender, race, class,
 * specialization, name) -> save -> character list -> start, plus the read-only
 * sheet and deleting a character.
 *
 * Only the handful of DOM calls the menu really uses are faked.
 */

class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.className = '';
    this._text = '';
    this.listeners = new Map();
    this.dataset = {};
    this.attributes = {};
    this.style = { setProperty() {} };
    this.value = '';
    this.disabled = false;
    this.scrollTop = 0;
    const self = this;
    this.classList = {
      add: (...names) => {
        self.className = [...new Set([...self.classNames(), ...names])].join(' ');
      },
      remove: (...names) => {
        self.className = self
          .classNames()
          .filter((name) => !names.includes(name))
          .join(' ');
      },
      toggle: (name, force) => {
        const on = force ?? !self.classNames().includes(name);
        if (on) {
          self.classList.add(name);
        } else {
          self.classList.remove(name);
        }
        return on;
      },
      contains: (name) => self.classNames().includes(name),
    };
  }

  classNames() {
    return this.className.split(/\s+/).filter(Boolean);
  }

  set textContent(value) {
    this._text = String(value);
    this.children = [];
  }

  get textContent() {
    return this._text + this.children.map((child) => child.textContent).join('');
  }

  append(...nodes) {
    for (const entry of nodes) {
      this.children.push(entry);
    }
  }

  replaceChildren(...nodes) {
    this.children = [...nodes];
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  getAttribute(name) {
    return this.attributes[name] ?? null;
  }

  addEventListener(type, handler) {
    const list = this.listeners.get(type) ?? [];
    list.push(handler);
    this.listeners.set(type, list);
  }

  dispatch(type, event = {}) {
    for (const handler of this.listeners.get(type) ?? []) {
      handler({ preventDefault() {}, stopPropagation() {}, ...event });
    }
  }

  remove() {}
}

/** Every descendant of an element, in document order. */
function all(root) {
  const found = [];
  const walk = (element) => {
    for (const child of element.children) {
      found.push(child);
      walk(child);
    }
  };
  walk(root);
  return found;
}

function byClass(root, name) {
  return all(root).filter((element) => element.classList.contains(name));
}

function buttons(root, text) {
  return all(root).filter(
    (element) => element.tagName === 'BUTTON' && element.textContent.trim() === text,
  );
}

function cardNamed(root, name) {
  return all(root).filter(
    (element) =>
      element.tagName === 'BUTTON' &&
      element.classList.contains('card') &&
      element.textContent.startsWith(name),
  );
}

/* --------------------------------- fake DOM -------------------------------- */

const storage = new Map();
globalThis.window = {
  localStorage: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  },
  confirm: () => true,
};
globalThis.document = {
  createElement: (tag) => new FakeElement(tag),
  getElementById: () => null,
  body: new FakeElement('body'),
  addEventListener() {},
};

const results = [];
const check = (name, passed, info) => results.push({ name, passed, info });

/* ---------------------------------- flow ---------------------------------- */

const { createMainMenu } = await import('../tmp/mainMenu.mjs');
const started = [];
const menu = createMainMenu({ onStart: (save) => started.push(save) });

const click = (text) => {
  const found = buttons(menu.element, text);
  if (found.length === 0) {
    throw new Error(`button "${text}" not found`);
  }
  found[0].dispatch('click');
};
const stepText = () => byClass(menu.element, 'menu__step')[0]?.textContent ?? '';

menu.openTitle();
check(
  'the title screen offers Create New Game and Load Game',
  buttons(menu.element, 'Create New Game').length === 1 &&
    buttons(menu.element, 'Load Game').length === 1,
  'two buttons',
);

click('Create New Game');
check(
  'step 1 asks for the gender',
  stepText().includes('Step 1 of 5') && cardNamed(menu.element, 'Male').length === 1,
  stepText(),
);

click('Next');
check(
  'step 2 shows the eight races with their two bonuses',
  stepText().includes('Step 2 of 5') &&
    cardNamed(menu.element, 'Otherworlder').length === 1 &&
    cardNamed(menu.element, 'Dragonkin').length === 1 &&
    byClass(menu.element, 'card').every((card) => byClass(card, 'badge').length === 2),
  stepText(),
);

cardNamed(menu.element, 'Dragonkin')[0].dispatch('click');
check(
  'picking a race shows what it does to the hero',
  menu.element.textContent.includes('112'),
  '112 health',
);

click('Next');
check(
  'step 3 shows the eight classes',
  stepText().includes('Step 3 of 5') &&
    cardNamed(menu.element, 'Wayfarer').length === 1 &&
    cardNamed(menu.element, 'Hexweaver').length === 1,
  stepText(),
);

cardNamed(menu.element, 'Hexweaver')[0].dispatch('click');
click('Next');
check(
  'step 4 offers the three talent trees of the class',
  stepText().includes('Step 4 of 5') &&
    cardNamed(menu.element, 'Affliction').length === 1 &&
    cardNamed(menu.element, 'Soulrend').length === 1 &&
    cardNamed(menu.element, 'Dreadhex').length === 1,
  stepText(),
);
check(
  'the first tree is unfolded with its ranks and the ultimate',
  menu.element.textContent.includes('Rank 5') &&
    menu.element.textContent.includes('Rank 1 (Ultimate)') &&
    menu.element.textContent.includes('Abyssal Pandemic'),
  'affliction unfolded',
);

cardNamed(menu.element, 'Soulrend')[0].dispatch('click');
check(
  'the preview shows the six buttons of the picked tree',
  byClass(menu.element, 'skillchip').length === 6 &&
    menu.element.textContent.includes('Rift of Souls') &&
    menu.element.textContent.includes('Soul Siphon'),
  `${byClass(menu.element, 'skillchip').length} chips`,
);

click('Next');
check(
  'step 5 asks for the name and repeats the choice',
  stepText().includes('Step 5 of 5') &&
    menu.element.textContent.includes('Dragonkin Hexweaver - Soulrend'),
  stepText(),
);

const nameInput = all(menu.element).find((element) => element.tagName === 'INPUT');
const saveButton = buttons(menu.element, 'Save character')[0];
check('the save button waits for a name', saveButton.disabled === true, 'disabled');

nameInput.value = ' Thor ';
nameInput.dispatch('input');
check('a short name unlocks the save button', saveButton.disabled === false, 'enabled');

saveButton.dispatch('click');
check(
  'saving lands in the character list with its specialization',
  byClass(menu.element, 'savecard').length === 1 &&
    menu.element.textContent.includes('Thor') &&
    menu.element.textContent.includes('Slot 1') &&
    menu.element.textContent.includes('(Soulrend)'),
  `${byClass(menu.element, 'savecard').length} card`,
);
check(
  'the stored list keeps the specialization',
  `${storage.values().next().value ?? ''}`.includes('"treeId":"hexweaver-soulrend"'),
  [...storage.keys()].join(', '),
);

click('Enter Dungeon');
check(
  'Enter Dungeon starts the game with race, class and tree',
  started.length === 1 &&
    started[0].name === 'Thor' &&
    started[0].raceId === 'dragonkin' &&
    started[0].classId === 'hexweaver' &&
    started[0].treeId === 'hexweaver-soulrend' &&
    menu.isOpen === false,
  started[0] ? `${started[0].name} / ${started[0].treeId}` : 'nothing started',
);

menu.openSheet();
check(
  'the character sheet shows hero, specialization and the six buttons',
  menu.isOpen &&
    menu.element.textContent.includes('Thor') &&
    menu.element.textContent.includes('Dragonkin') &&
    menu.element.textContent.includes('Soulrend') &&
    byClass(menu.element, 'skillchip').length === 6 &&
    buttons(menu.element, 'Back to game').length === 1,
  'sheet open',
);
click('Back to game');
check('Back to game closes the sheet', menu.isOpen === false, 'closed');

/* ---------------------------- talent points ----------------------------- */

menu.awardTalentPoints(3);
menu.openSheet();
check(
  'the sheet shows the talent points and one + per talent row',
  menu.element.textContent.includes('3 point(s) to spend') &&
    byClass(menu.element, 'talent__spend').length === 14,
  `${byClass(menu.element, 'talent__spend').length} talent rows`,
);
check(
  'a negative reward pays no talent point',
  menu.awardTalentPoints(-1) === null,
  'nothing happens',
);
const plus = byClass(menu.element, 'talent__spend')[0];
plus.dispatch('click');
check(
  'a spent point lands on the talent, is stored and leaves the pool',
  byClass(menu.element, 'talent__points')[0].textContent.includes('1 / 5') &&
    menu.active.talentPoints === 2 &&
    `${storage.values().next().value ?? ''}`.includes('"talentPoints":2'),
  `${byClass(menu.element, 'talent__points')[0].textContent}, ${menu.active.talentPoints} left`,
);
click('Back to game');

menu.openTitle();
click('Load Game (1)');
click('Delete');
check(
  'deleting a character empties the list and the storage',
  byClass(menu.element, 'savecard').length === 0 &&
    !`${storage.values().next().value ?? ''}`.includes('Thor'),
  'deleted',
);

const failed = results.filter((entry) => !entry.passed);
for (const entry of results) {
  console.log(`${entry.passed ? 'OK  ' : 'FAIL'} ${entry.name} | ${entry.info}`);
}
console.log(`\n${results.length - failed.length}/${results.length} menu checks passed`);
if (failed.length > 0) {
  process.exitCode = 1;
}
