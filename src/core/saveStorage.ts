/**
 * Dungeon Starter 3D - browser storage for the save slots.
 *
 * Only the browser I/O lives here (localStorage, JSON, errors). The rules are in
 * `src/core/saves.ts`, so a broken or blocked storage can never crash the game -
 * it simply hands back an empty list.
 */
import { SAVE_STORAGE_KEY, parseSaves, serializeSaves } from './saves';
import type { CharacterSave } from './saves';

export function loadSaves(): readonly CharacterSave[] {
  try {
    return parseSaves(window.localStorage.getItem(SAVE_STORAGE_KEY));
  } catch (error) {
    console.warn('[DungeonStarter] save storage is not readable.', error);
    return [];
  }
}

/** Writes the whole list; false when the browser refused (private mode, full). */
export function writeSaves(saves: readonly CharacterSave[]): boolean {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, serializeSaves(saves));
    return true;
  } catch (error) {
    console.warn('[DungeonStarter] save storage is not writable.', error);
    return false;
  }
}
