/**
 * Dungeon Starter 3D - save slots (pure rules).
 *
 * One character per slot, 100 slots. Everything here is a pure function: the
 * browser storage lives in `src/core/saveStorage.ts`, so the rules (name check,
 * free slot, validation, JSON round trip) can be checked headlessly.
 */
import { defaultTreeId, findClass, findRace, findTree } from './character';
import type { CharacterIdentity, ClassId, Gender, RaceId } from './character';
import { EMPTY_ALLOCATION, sanitizeAllocation } from './talents';
import type { TalentAllocation } from './talents';

/** One character per slot. */
export const MAX_SLOTS = 100;
/** Bumped whenever the stored shape changes; older files are read tolerantly. */
export const SAVE_VERSION = 2;
export const SAVE_STORAGE_KEY = 'dungeonstarter.saves.v1';
export const MIN_NAME_LENGTH = 2;
export const MAX_NAME_LENGTH = 18;

export interface CharacterSave extends CharacterIdentity {
  /** Unique id of this character (not the slot - deleting frees the slot). */
  readonly id: string;
  /** 0 .. MAX_SLOTS - 1. */
  readonly slot: number;
  /**
   * Talent points the hero has earned but not spent yet. Every gate that opens
   * and every guardian that falls pays (see `src/core/talents.ts`).
   */
  readonly talentPoints: number;
  /** Spent points per talent id of the saved tree. */
  readonly talents: TalentAllocation;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface SaveFile {
  readonly version: number;
  readonly saves: readonly CharacterSave[];
}

/** Trims a typed name and cuts it to the allowed length. */
export function normalizeName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
}

/** True when the name can be saved (2..18 characters after trimming). */
export function isNameValid(raw: string): boolean {
  const name = normalizeName(raw);
  return name.length >= MIN_NAME_LENGTH && name.length <= MAX_NAME_LENGTH;
}

/** The save in this slot, or null when the slot is free. */
export function findSaveBySlot(
  saves: readonly CharacterSave[],
  slot: number,
): CharacterSave | null {
  return saves.find((save) => save.slot === slot) ?? null;
}

/** Lowest free slot, or null when all 100 slots are taken. */
export function nextFreeSlot(saves: readonly CharacterSave[]): number | null {
  const used = new Set(saves.map((save) => save.slot));
  for (let slot = 0; slot < MAX_SLOTS; slot += 1) {
    if (!used.has(slot)) {
      return slot;
    }
  }
  return null;
}

/** Oldest first, so the list always keeps the same order. */
export function sortSaves(saves: readonly CharacterSave[]): readonly CharacterSave[] {
  return [...saves].sort((a, b) => a.createdAt - b.createdAt || a.slot - b.slot);
}

export interface CreateSaveOptions {
  /** Timestamp in milliseconds (passed in, so this stays a pure function). */
  readonly now: number;
  /** Unique id from the caller (`crypto.randomUUID()` or similar). */
  readonly id: string;
}

/**
 * Builds a new save in the lowest free slot.
 * Null when the name is invalid or all 100 slots are taken.
 */
export function createCharacterSave(
  identity: CharacterIdentity,
  saves: readonly CharacterSave[],
  options: CreateSaveOptions,
): CharacterSave | null {
  const name = normalizeName(identity.name);
  if (!isNameValid(name)) {
    return null;
  }
  if (!findRace(identity.raceId) || !findClass(identity.classId)) {
    return null;
  }
  const slot = nextFreeSlot(saves);
  if (slot === null) {
    return null;
  }
  return {
    id: options.id,
    slot,
    name,
    gender: identity.gender,
    raceId: identity.raceId,
    classId: identity.classId,
    treeId: findTree(identity.classId, identity.treeId)
      ? identity.treeId
      : defaultTreeId(identity.classId),
    talentPoints: 0,
    talents: EMPTY_ALLOCATION,
    createdAt: options.now,
    updatedAt: options.now,
  };
}

/** Replaces one save of the list (by id) and keeps the list sorted. */
export function replaceSave(
  saves: readonly CharacterSave[],
  updated: CharacterSave,
): readonly CharacterSave[] {
  return sortSaves(saves.map((save) => (save.id === updated.id ? updated : save)));
}

/** The character earned talent points: a gate opened or a guardian fell. */
export function awardTalentPoints(save: CharacterSave, points: number, now: number): CharacterSave {
  const gained = Math.max(0, Math.trunc(points));
  if (gained === 0) {
    return save;
  }
  return { ...save, talentPoints: save.talentPoints + gained, updatedAt: now };
}

/**
 * Stores a new talent allocation. The allocation is cleaned against the tree of
 * the character, so a save can never carry points for a talent it does not have.
 */
export function withTalents(
  save: CharacterSave,
  talents: TalentAllocation,
  talentPoints: number,
  now: number,
): CharacterSave {
  return {
    ...save,
    talents: sanitizeAllocation(findTree(save.classId, save.treeId), talents),
    talentPoints: Math.max(0, Math.trunc(talentPoints)),
    updatedAt: now,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Reads one stored entry and repairs what can be repaired.
 * Null for anything that cannot be trusted (unknown race / class, bad slot).
 */
export function validateSave(value: unknown): CharacterSave | null {
  if (!isRecord(value)) {
    return null;
  }
  const name = typeof value.name === 'string' ? normalizeName(value.name) : '';
  if (!isNameValid(name)) {
    return null;
  }
  const gender: Gender | null =
    value.gender === 'male' || value.gender === 'female' ? value.gender : null;
  if (!gender) {
    return null;
  }
  const raceId = typeof value.raceId === 'string' ? value.raceId : '';
  const classId = typeof value.classId === 'string' ? value.classId : '';
  if (!findRace(raceId) || !findClass(classId)) {
    return null;
  }
  const slot = typeof value.slot === 'number' ? Math.trunc(value.slot) : -1;
  if (slot < 0 || slot >= MAX_SLOTS) {
    return null;
  }
  const createdAt = typeof value.createdAt === 'number' ? value.createdAt : 0;
  const updatedAt = typeof value.updatedAt === 'number' ? value.updatedAt : createdAt;
  const id =
    typeof value.id === 'string' && value.id.length > 0
      ? value.id
      : `${slot}-${createdAt}`;
  // Older saves have no specialization: they get the first tree of the class.
  const requestedTree = typeof value.treeId === 'string' ? value.treeId : '';
  const treeId = findTree(classId, requestedTree) ? requestedTree : defaultTreeId(classId);
  // Talent points arrived with version 2 - older saves simply start at zero and
  // keep only the points that still fit into their tree.
  const talentPoints =
    typeof value.talentPoints === 'number' && Number.isFinite(value.talentPoints)
      ? Math.max(0, Math.trunc(value.talentPoints))
      : 0;
  const talents = sanitizeAllocation(findTree(classId, treeId), value.talents);
  return {
    id,
    slot,
    name,
    gender,
    raceId: raceId as RaceId,
    classId: classId as ClassId,
    treeId,
    talentPoints,
    talents,
    createdAt,
    updatedAt,
  };
}

/**
 * Parses the stored JSON. Anything broken is dropped instead of crashing the
 * game, and a slot is never handed out twice.
 */
export function parseSaves(raw: string | null): readonly CharacterSave[] {
  if (!raw) {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  const list: readonly unknown[] =
    isRecord(parsed) && Array.isArray(parsed.saves)
      ? parsed.saves
      : Array.isArray(parsed)
        ? parsed
        : [];
  const usedSlots = new Set<number>();
  const saves: CharacterSave[] = [];
  for (const entry of list) {
    const save = validateSave(entry);
    if (!save || usedSlots.has(save.slot)) {
      continue;
    }
    usedSlots.add(save.slot);
    saves.push(save);
  }
  return sortSaves(saves);
}

/** The JSON written to the browser storage. */
export function serializeSaves(saves: readonly CharacterSave[]): string {
  const file: SaveFile = { version: SAVE_VERSION, saves: sortSaves(saves) };
  return JSON.stringify(file);
}
