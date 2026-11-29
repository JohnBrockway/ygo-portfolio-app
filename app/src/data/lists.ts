import { makeEmptyConditionCounts } from "./conditions";
import type { Condition, ConditionCounts } from "./conditions";
import { findLiveGroups } from "./entryGroups";
import type { EntryGroup } from "./entryGroups";
import { getGroup, groupBy } from "./recordGroupingHelpers";
import {
  changeEntryQuantityInDatabase,
  clearListsInDatabase,
  countDirtyListsDataFromDatabase,
  createListInDatabase,
  deleteListInDatabase,
  getEntryKey,
  getOwnedCopiesOrThrow,
  loadListsFromDatabase,
  moveEntryCopyInDatabase,
  OWNED_LIST_ID,
  removeEntryInDatabase,
  renameListInDatabase,
  setEntriesGroupsInDatabase,
} from "./listsDb";
import type { GroupAssignment, ListEntryRecord, ListRecord, SaveResult } from "./listsDb";
import { canChangeState, createMemoryStore, replaceActiveRecords } from "./memoryStore";
import type { MemoryStoreState } from "./memoryStore";
import { compareByOrder, SAVED_WITHOUT_RECORD } from "./recordConventions";
import type { Edition } from "./types";

// The memory layer for lists. binders.ts is the same layer for binders and is laid out the same way; what both do alike
// lives in memoryStore.ts.

export interface ListsState extends MemoryStoreState {
  // Only the lists the user has (not deleted). Deleted lists stay in the database until they have been synced, but
  // are left out here.
  activeLists: readonly ListRecord[];
  // Only the entries that are on a list (quantity above 0). Removed entries stay in the database until they have
  // been synced, but are left out here.
  activeEntries: readonly ListEntryRecord[];
  // The active entries, grouped for lookups.
  byPrinting: ReadonlyMap<string, readonly ListEntryRecord[]>;
  byList: ReadonlyMap<string, readonly ListEntryRecord[]>;
  // The live groups of the active entries (see entryGroups.ts), by list. Derived from activeEntries, never stored, and
  // only groups of two or more: an entry left alone in its group is not in here.
  liveGroupsByList: ReadonlyMap<string, readonly EntryGroup[]>;
}

// One edition of one printing, as held by the Owned list and by every other list. 
export interface EntryOwnership {
  // The quantity on the Owned list.
  ownedQuantity: number;
  // How many lists other than Owned hold the edition. Each of them holds at most 1 of it, so this is also how many
  // copies those lists hold between them.
  nonOwnedListCount: number;
}

function makeState(
  status: ListsState["status"],
  error: string | null,
  activeLists: readonly ListRecord[],
  activeEntries: readonly ListEntryRecord[],
): ListsState {
  return {
    status,
    error,
    activeLists,
    activeEntries,
    byPrinting: groupBy(activeEntries, (entry) => entry.printingId),
    byList: groupBy(activeEntries, (entry) => entry.listId),
    liveGroupsByList: groupBy(findLiveGroups(activeEntries), (group) => group.listId),
  };
}

// Reads every list and entry from the database, for memory.
async function loadListsState(): Promise<ListsState> {
  const data = await loadListsFromDatabase();
  const activeLists = data.lists.filter((list) => !list.deleted);
  const activeEntries = data.entries.filter((entry) => entry.quantity > 0);
  return makeState("ready", null, activeLists, activeEntries);
}

// Components should only ever read through useLiveLists (and useLiveListsDirtyCount, for how many records still have to
// be synced), change entries through changeEntryQuantity, removeEntry, moveEntryCopy and setEntriesGroups, and change
// lists through createList, renameList, and deleteList.
const listsStore = createMemoryStore<ListsState>({
  name: "lists",
  initialState: makeState("loading", null, [], []),
  loadState: loadListsState,
  clearDatabase: clearListsInDatabase,
  countDirtyRecords: countDirtyListsDataFromDatabase,
});

export const getLists = listsStore.getState;

// Whether lists can be changed (see canChangeState).
export const canChangeLists = canChangeState;

export const subscribeToLists = listsStore.subscribe;

// The current lists, re-rendering the component whenever they change.
export const useLiveLists = listsStore.useLiveState;

// How many lists and entries have changed here and not yet been synced, deleted ones included (see
// MemoryStore.getDirtyCount).
export const getListsDirtyCount = listsStore.getDirtyCount;

// The number of unsynced lists and entries, re-rendering the component whenever it changes.
export const useLiveListsDirtyCount = listsStore.useLiveDirtyCount;

// Reads every list and entry from the database into memory.
export const refreshLists = listsStore.refresh;

// Dev tool: wipes the lists in the database, then reloads memory from it.
export const clearLists = listsStore.clear;

// Tells the other tabs to reload the lists from the database. For the sync layer, which changes the database without
// going through the functions below (see MemoryStore.notifyOtherTabs).
export const notifyOtherTabsOfLists = listsStore.notifyOtherTabs;

// The entry of this edition of this printing on the list, or undefined if it isn't on it.
function findEntry(
  listsState: ListsState,
  listId: string,
  printingId: string,
  edition: Edition,
): ListEntryRecord | undefined {
  const entries = getGroup(listsState.byPrinting, printingId);
  return entries.find((candidate) => candidate.listId === listId && candidate.edition === edition);
}

// How many copies of this edition of this printing are on the list, in total: on Owned, the copies in every condition
// together (see getEntryCopies for the split).
export function getEntryQuantity(
  listsState: ListsState,
  listId: string,
  printingId: string,
  edition: Edition,
): number {
  const entry = findEntry(listsState, listId, printingId, edition);
  return entry === undefined ? 0 : entry.quantity;
}

// How many copies of this edition of this printing are Owned in each condition (all zero if none are owned).
export function getEntryCopies(listsState: ListsState, printingId: string, edition: Edition): ConditionCounts {
  const entry = findEntry(listsState, OWNED_LIST_ID, printingId, edition);
  return entry === undefined ? makeEmptyConditionCounts() : getOwnedCopiesOrThrow(entry);
}

// How many lists other than Owned hold this edition of this printing. There is at most one entry per list, printing and
// edition, so counting the entries counts the lists.
export function getNonOwnedListCount(listsState: ListsState, printingId: string, edition: Edition): number {
  const entries = getGroup(listsState.byPrinting, printingId);
  return entries.filter((entry) => entry.edition === edition && entry.listId !== OWNED_LIST_ID).length;
}

// What the Owned list and the other lists each hold of this edition of this printing, side by side.
export function getEntryOwnership(listsState: ListsState, printingId: string, edition: Edition): EntryOwnership {
  return {
    ownedQuantity: getEntryQuantity(listsState, OWNED_LIST_ID, printingId, edition),
    nonOwnedListCount: getNonOwnedListCount(listsState, printingId, edition),
  };
}

// Every entry on the list (none removed), in no particular order.
export function getListEntries(listsState: ListsState, listId: string): readonly ListEntryRecord[] {
  return getGroup(listsState.byList, listId);
}

// Every live group on the list (two or more members each, see findLiveGroups), in the order of their first member. An
// entry whose group has no other member left is not in any of them; it is still in getListEntries.
export function getListGroups(listsState: ListsState, listId: string): readonly EntryGroup[] {
  return getGroup(listsState.liveGroupsByList, listId);
}

// Puts committed entries into memory, in place of memory's copy of each of them if it has one. Nothing is written to
// the database here.
function applyEntries(entries: readonly ListEntryRecord[]): void {
  const state = listsStore.getState();
  const activeEntries = replaceActiveRecords(
    state.activeEntries,
    entries,
    getEntryKey,
    (committed) => committed.quantity > 0,
  );
  listsStore.setState(makeState(state.status, state.error, state.activeLists, activeEntries));
}

// Puts a committed list into memory, in place of memory's copy of the same list if it has one. A deleted list is
// ignored (like a removed entry in applyEntry), and its entries leave memory with it. Nothing is written to the
// database here.
function applyList(list: ListRecord): void {
  const state = listsStore.getState();
  const activeLists = replaceActiveRecords(
    state.activeLists,
    [list],
    (other) => other.id,
    (committed) => !committed.deleted,
  ).sort(compareByOrder);
  const activeEntries = list.deleted
    ? state.activeEntries.filter((entry) => entry.listId !== list.id)
    : state.activeEntries;
  listsStore.setState(makeState(state.status, state.error, activeLists, activeEntries));
}

// Changes how many of this printing's edition are on the list (0 removes it, but see removeEntry for taking an Owned
// entry off in every condition at once). `cardId` is the card the printing belongs to (it has to be the right one, see
// ListEntryRecord). `condition` is the condition whose copies change: required on Owned, and null on every other list
// (the wrong one throws). `change` gets the quantity the database has right now (of that condition, on Owned) and
// returns the new one: (current) => current + 1, or () => 1 to put it on a list.
// The database keeps the result between 0 and the list's maximum (1 on every list except Owned, where it is per
// condition).
// The new quantity shows up once it has been saved. "saved" also covers the database already holding the quantity
// that was asked for, in which case nothing is written.
export function changeEntryQuantity(
  listId: string,
  cardId: string,
  printingId: string,
  edition: Edition,
  condition: Condition | null,
  change: (current: number) => number,
): Promise<SaveResult> {
  return listsStore.enqueueChange("Couldn't save list entry", async () => {
    const entry = await changeEntryQuantityInDatabase(listId, cardId, printingId, edition, condition, change);
    if (entry !== null) {
      applyEntries([entry]);
      listsStore.notifyOtherTabs();
    }
    return SAVED_WITHOUT_RECORD;
  });
}

// Takes this printing's edition off the list entirely: on Owned, every copy in every condition at once. `cardId` is the
// card the printing belongs to (it has to be the right one, see ListEntryRecord). The entry leaves memory once the
// removal has been saved. "saved" also covers the entry already being off the list, in which case nothing is written.
export function removeEntry(listId: string, cardId: string, printingId: string, edition: Edition): Promise<SaveResult> {
  return listsStore.enqueueChange("Couldn't remove list entry", async () => {
    const entry = await removeEntryInDatabase(listId, cardId, printingId, edition);
    if (entry !== null) {
      applyEntries([entry]);
      listsStore.notifyOtherTabs();
    }
    return SAVED_WITHOUT_RECORD;
  });
}

// Moves one copy of this edition of this printing on the Owned list from one condition to another (`from` and `to` must
// differ, or it throws). The total number of copies stays the same. `cardId` is the card the printing belongs to (it has
// to be the right one, see ListEntryRecord). The move shows up once it has been saved. "saved" also covers the entry or
// its copy in `from` already being gone, in which case nothing is written.
export function moveEntryCopy(
  cardId: string,
  printingId: string,
  edition: Edition,
  from: Condition,
  to: Condition,
): Promise<SaveResult> {
  return listsStore.enqueueChange("Couldn't change copy condition", async () => {
    const entry = await moveEntryCopyInDatabase(cardId, printingId, edition, from, to);
    if (entry !== null) {
      applyEntries([entry]);
      listsStore.notifyOtherTabs();
    }
    return SAVED_WITHOUT_RECORD;
  });
}

// Changes which group entries of a list are in (never the Owned list). Each assignment puts its entries in one group,
// or takes them out of their group when its groupId is null. All assignments are saved together, so a change that spans
// several groups either happens completely or not at all. Group ids come from makeRecordId (recordConventions.ts); an
// entry can only be in one assignment. Entries that are no longer on the list are skipped, and so are entries already
// in the group asked for, which counts as "saved" with nothing written. The new groups show up once they have been
// saved.
export function setEntriesGroups(listId: string, assignments: readonly GroupAssignment[]): Promise<SaveResult> {
  return listsStore.enqueueChange("Couldn't save groups", async () => {
    const entries = await setEntriesGroupsInDatabase(listId, assignments);
    if (entries.length > 0) {
      applyEntries(entries);
      listsStore.notifyOtherTabs();
    }
    return SAVED_WITHOUT_RECORD;
  });
}

// Adds a new list of the user's own after the existing ones. The new list shows up once it has been saved.
// "invalid-name" (empty, or already used by another list) is the caller's to show, and is not an error state: nothing
// went wrong with the database. "failed" on the other hand is an error, so should be caught by the banner.
export function createList(name: string): Promise<SaveResult> {
  return listsStore.enqueueChange("Couldn't create list", async () => {
    const result = await createListInDatabase(name);
    if (result.status === "saved" && result.record !== null) {
      applyList(result.record);
      listsStore.notifyOtherTabs();
    }
    return result;
  });
}

// Renames a list of the user's own (never a built-in one). The new name shows up once it has been saved. Results are
// the same as for createList: "invalid-name" is the caller's to show, "failed" is already in the banner.
export function renameList(listId: string, name: string): Promise<SaveResult> {
  return listsStore.enqueueChange("Couldn't rename list", async () => {
    const result = await renameListInDatabase(listId, name);
    if (result.status === "saved" && result.record !== null) {
      applyList(result.record);
      listsStore.notifyOtherTabs();
    }
    return result;
  });
}

// Deletes a list of the user's own (never a built-in one), along with its entries. They leave memory once the
// deletion has been saved.
export function deleteList(listId: string): Promise<SaveResult> {
  return listsStore.enqueueChange("Couldn't delete list", async () => {
    const deletedList = await deleteListInDatabase(listId);
    applyList(deletedList);
    listsStore.notifyOtherTabs();
    return SAVED_WITHOUT_RECORD;
  });
}