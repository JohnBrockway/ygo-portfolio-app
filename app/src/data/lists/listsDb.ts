import { DEFAULT_CONDITION, makeEmptyConditionCounts, sumConditionCounts } from "../definitions/conditions";
import type { Condition, ConditionCounts } from "../definitions/conditions";
import { createConnectionGetter, putAll, requestToPromise } from "../storage/indexedDb";
import type { IndexedDbConnection } from "../storage/indexedDb";
import {
  applyRemoteRecords,
  changedRecord,
  compareByOrder,
  countDirtyRecords,
  createTrackedStore,
  findNameProblem,
  getDirtyRecords,
  getLiveRecordOrThrow,
  getNextOrder,
  makeRecordId,
  markRecordsSynced,
} from "../storage/recordConventions";
import type { RecordSaveResult, RemoteRecord } from "../storage/recordConventions";
import type { Edition } from "../definitions/types";

// The database layer for lists. Only lists.ts may call the functions that change data (changeEntryQuantityInDatabase,
// removeEntriesInDatabase, setEntriesGroupsInDatabase, createListInDatabase, renameListInDatabase,
// setListMinimumConditionInDatabase, deleteListInDatabase, clearListsInDatabase): it keeps memory and the other tabs in
// step with the database, and a direct call would skip that. Reading with loadListsFromDatabase is fine anywhere (e.g.
// the dev panel). bindersDb.ts is the same layer for binders and is laid out the same way; what both do alike lives in
// indexedDb.ts and recordConventions.ts.
//
// The sync-only functions (markListsDataSyncedInDatabase, applyRemoteListsDataToDatabase) are the exception to the
// above: only the sync layer calls them, and it brings memory and the other tabs up to date itself afterwards.
// loadDirtyListsDataFromDatabase and countDirtyListsDataFromDatabase only read, so like loadListsFromDatabase they are
// fine anywhere.

const DB_NAME = "ygo-lists";
const DB_VERSION = 3;

const LISTS_STORE = "lists";
const ENTRIES_STORE = "entries";

export const OWNED_LIST_ID = "owned";
export const WISHLIST_LIST_ID = "wishlist";

const BUILT_IN_LISTS = [
  { id: OWNED_LIST_ID, name: "Owned", order: 0, minimumCondition: null },
  { id: WISHLIST_LIST_ID, name: "Wishlist", order: 1, minimumCondition: DEFAULT_CONDITION },
];

export interface ListRecord {
  id: string;
  name: string;
  order: number;
  builtIn: boolean;
  // The worst condition a copy can be in and still count toward this list. null on Owned, which has no standard.
  minimumCondition: Condition | null;
  deleted: boolean;
  createdAt: number;
  updatedAt: number;
  // Not a boolean because IndexedDB can't index booleans
  dirty: number;
}

// cardId is currently passed for future proofing; when we want to support marking generic cards instead of specific
// printings (ex. I want *any* copy of Dark Magician, as opposed to I want LOB-005 1st Ed.), we can key the IDB entry
// with printingId & edition being "" (IDB doesn't allow null keys, but will allow the empty string)
export interface ListEntryRecord {
  listId: string;
  // Always the card of printingId: the database can't check that, so callers have to pass the right one.
  cardId: string;
  printingId: string;
  edition: Edition;
  // Total copies. Owned list: the sum of copiesByCondition. Every other list: always 1.
  // 0 means removed; the record is kept until the removal has been synced.
  quantity: number;
  // Owned list: the copies in each condition. Every other list: null.
  copiesByCondition: ConditionCounts | null;
  // The group the entry belongs to on its list, or null (see entryGroups.ts for what makes a group). Only lists other
  // than Owned have groups. Set to null in the same write that removes the entry, so a removed entry never carries one.
  groupId: string | null;
  updatedAt: number;
  dirty: number;
}

// Puts entries in one group, or takes them out of their group (groupId null). Only the key of each entry is used (its
// list, card, printing and edition): the database is read for the rest. An entry can only be in one assignment of a
// call: it can't be given two groups at once.
export interface GroupAssignment {
  entries: readonly ListEntryRecord[];
  groupId: string | null;
}

// Everything on disk, for loading into memory. Includes deleted lists, kept
// until deletion has been synced to permanent storage.
export interface ListsData {
  lists: ListRecord[];
  entries: ListEntryRecord[];
}

// The cloud's copy of what a ListsData holds, as downloaded: records without `dirty` (see RemoteRecord).
export interface RemoteListsData {
  lists: RemoteRecord<ListRecord>[];
  entries: RemoteRecord<ListEntryRecord>[];
}

// What every change to the lists reports, in both layers (see RecordSaveResult). `record` is the list as saved when
// one was created or renamed.
export type SaveResult = RecordSaveResult<ListRecord>;

// --- Opening the database ---

function upgradeSchema(db: IDBDatabase, oldVersion: number, tx: IDBTransaction): void {
  // Each future schema change adds another "if (oldVersion < N)" block here.
  if (oldVersion < 1) {
    createTrackedStore(db, LISTS_STORE, "id");
    createTrackedStore(db, ENTRIES_STORE, ["listId", "cardId", "printingId", "edition"]);
  }
  if (oldVersion < 3) {
    upgradeEntries(tx);
    addMinimumConditionToLists(tx);
  }
}

// Versions 2 and 3 gave every entry a groupId and a copiesByCondition. Entries from before version 2 get no group
// (null), and a groupId an entry already has is kept. copiesByCondition is null, except on the Owned list, which holds
// copies per condition: Owned was empty when this was written, so an Owned entry that still has copies (quantity above
// 0) can't be converted without guessing a condition, and the upgrade throws instead. A removed Owned entry (quantity
// 0) has no copies in any condition, so it gets zero counts. Every entry is marked dirty so the next sync uploads the
// new fields and the cloud's documents have them too. updatedAt stays as it was: nothing the user did changed, so this
// must not win a merge against a real edit made on another device. Does nothing on a new database, which has no
// entries yet.
function upgradeEntries(tx: IDBTransaction): void {
  const request = tx.objectStore(ENTRIES_STORE).openCursor();
  request.onsuccess = () => {
    const cursor = request.result;
    if (cursor !== null) {
      const entry = cursor.value as ListEntryRecord;
      const isOwned = entry.listId === OWNED_LIST_ID;
      if (isOwned && entry.quantity > 0) {
        throw new Error(
          `Can't upgrade the Owned entry ${getEntryKey(entry)}: its ${entry.quantity} copies have no known condition`,
        );
      }
      const copiesByCondition = isOwned ? makeEmptyConditionCounts() : null;
      cursor.update({ ...entry, groupId: entry.groupId ?? null, copiesByCondition, dirty: 1 });
      cursor.continue();
    }
  };
}

// Version 3 gave every list a minimumCondition: null on Owned, which has no standard, and "nm" on every other list
// (written out, not DEFAULT_CONDITION, because a migration has to keep doing what it did when it was written).
// User-made lists are marked dirty like the entries, so the cloud's documents get the field too. Built-in lists are
// not: they are never synced, every device seeds its own. updatedAt stays as it was, as in upgradeEntries.
function addMinimumConditionToLists(tx: IDBTransaction): void {
  const request = tx.objectStore(LISTS_STORE).openCursor();
  request.onsuccess = () => {
    const cursor = request.result;
    if (cursor !== null) {
      const list = cursor.value as ListRecord;
      const minimumCondition = list.id === OWNED_LIST_ID ? null : "nm";
      cursor.update({ ...list, minimumCondition, dirty: list.builtIn ? list.dirty : 1 });
      cursor.continue();
    }
  };
}

// Runs on every open and only adds what is missing, so new built-in lists never need a migration.
// Seeded lists are not dirty: every device creates them locally, so there is nothing to sync.
async function ensureBuiltInLists(connection: IndexedDbConnection): Promise<void> {
  await connection.runTransaction([LISTS_STORE], "readwrite", async (tx) => {
    const store = tx.objectStore(LISTS_STORE);
    for (const list of BUILT_IN_LISTS) {
      const existing = await requestToPromise(store.get(list.id));
      if (existing === undefined) {
        const now = Date.now();
        const record: ListRecord = {
          ...list,
          builtIn: true,
          deleted: false,
          createdAt: now,
          updatedAt: now,
          dirty: 0,
        };
        await requestToPromise(store.add(record));
      }
    }
  });
}

// One shared connection for the whole app. Opening it also makes sure the built-in lists exist.
const getListsConnection = createConnectionGetter(DB_NAME, DB_VERSION, upgradeSchema, ensureBuiltInLists);

// --- Reading ---

export async function loadListsFromDatabase(): Promise<ListsData> {
  const connection = await getListsConnection();
  return connection.runTransaction([LISTS_STORE, ENTRIES_STORE], "readonly", async (tx) => {
    const lists: ListRecord[] = await requestToPromise(tx.objectStore(LISTS_STORE).getAll());
    lists.sort(compareByOrder);

    const entries: ListEntryRecord[] = await requestToPromise(tx.objectStore(ENTRIES_STORE).getAll());

    return { lists, entries };
  });
}

// Reads a list that has not been deleted. Anything else is a mistake in the caller or a stale screen, so it throws.
function getLiveListOrThrow(listStore: IDBObjectStore, listId: string): Promise<ListRecord> {
  return getLiveRecordOrThrow<ListRecord>(listStore, listId, `List "${listId}"`);
}

// Reads a list the user may change (rename, delete, or set the standard of): it must exist, not be deleted, and not be
// built in. Anything else is a mistake in the caller (the UI doesn't offer these actions) or a stale screen, so it
// throws.
async function getMutableListOrThrow(listStore: IDBObjectStore, listId: string): Promise<ListRecord> {
  const list = await getLiveListOrThrow(listStore, listId);
  if (list.builtIn) {
    throw new Error(`The built-in list "${list.name}" can't be renamed, deleted or given another standard`);
  }
  return list;
}

// Every entry of the list, removed ones included.
function getEntriesOfList(entryStore: IDBObjectStore, listId: string): Promise<ListEntryRecord[]> {
  // Entry keys are arrays: [listId, cardId, printingId, edition]. IndexedDB sorts keys by comparing them element by
  // element (an array that is a prefix of another sorts first), and any array sorts after any string. So:
  // - [listId] is below every key of this list (same first element, but shorter), and
  // - [listId, []] is above every key of this list (same first element, then an array in the place where real keys
  //   have a string, arrays being sorted above strings as a rule).
  // A key of another list is decided by its first element alone, which differs from listId, so it falls outside.
  return requestToPromise(entryStore.getAll(IDBKeyRange.bound([listId], [listId, []])));
}

// Identifies an entry the same way the database does (its key: list, card, printing, edition), as a string that can go
// in a Set or Map.
export function getEntryKey(entry: ListEntryRecord): string {
  return JSON.stringify([entry.listId, entry.cardId, entry.printingId, entry.edition]);
}

// The copies an Owned entry holds in each condition, none if there is no entry.
export function getOwnedCopiesOrThrow(entry: ListEntryRecord | undefined): ConditionCounts {
  if (entry === undefined) {
    return makeEmptyConditionCounts();
  }
  if (entry.copiesByCondition === null) {
    throw new Error(`The Owned entry ${getEntryKey(entry)} has no copies by condition`);
  }
  return entry.copiesByCondition;
}

// --- Operations ---

// What a removed entry looks like, as the changes to write over it: no copies (zero counts on Owned, null on every other
// list) and out of its group (see ListEntryRecord.groupId).
function getRemovedEntryChanges(listId: string) {
  return {
    quantity: 0,
    copiesByCondition: listId === OWNED_LIST_ID ? makeEmptyConditionCounts() : null,
    groupId: null,
  };
}

// The most copies a list holds in one place: of one condition on Owned, of one entry on every other list.
function getMaxQuantity(listId: string): number {
  return listId === OWNED_LIST_ID ? Infinity : 1;
}

// Changes how many copies of one entry are held, inside a single transaction, so the current count is read and the new
// one written with nothing able to write in between, even from another tab (IndexedDB runs transactions that write to
// the same store one at a time, across every tab). `cardId` must be the card that `printingId` belongs to (see
// ListEntryRecord).
// `condition` says which count changes: the Owned list holds copies per condition, so it needs one, and every other
// list has none, so it needs null. The wrong one for the list is a mistake in the caller and throws.
// `change` gets the current count (0 if the entry isn't on the list): of that condition on Owned, of the entry on every
// other list. It returns the new one, which is kept between 0 and the list's maximum. Below 0 is clamped quietly,
// because a stale screen can ask for it (another tab already removed the copy). Above the maximum is a mistake in the
// caller, so it is clamped too but logged, should be impossible. On Owned the entry's quantity is written as the sum of
// its counts. An entry that ends up with none is removed, and leaves its group in the same write.
// Resolves with the entry as saved, or null if nothing needed saving.
export async function changeEntryQuantityInDatabase(
  listId: string,
  cardId: string,
  printingId: string,
  edition: Edition,
  condition: Condition | null,
  change: (current: number) => number,
): Promise<ListEntryRecord | null> {
  const isOwned = listId === OWNED_LIST_ID;
  if (isOwned && condition === null) {
    throw new Error("Changing copies on the Owned list needs a condition");
  }
  if (!isOwned && condition !== null) {
    throw new Error(`The list "${listId}" has no conditions, but "${condition}" was given`);
  }

  const connection = await getListsConnection();
  return connection.runTransaction([LISTS_STORE, ENTRIES_STORE], "readwrite", async (tx) => {
    await getLiveListOrThrow(tx.objectStore(LISTS_STORE), listId);

    const store = tx.objectStore(ENTRIES_STORE);
    const existing: ListEntryRecord | undefined = await requestToPromise(
      store.get([listId, cardId, printingId, edition]),
    );
    let current;
    if (condition === null) {
      current = existing === undefined ? 0 : existing.quantity;
    } else {
      current = getOwnedCopiesOrThrow(existing)[condition];
    }

    const wanted = change(current);
    const maxQuantity = getMaxQuantity(listId);
    if (wanted > maxQuantity) {
      console.warn(`Asked for ${wanted} of one edition on list "${listId}", which holds at most ${maxQuantity}`);
    }
    const count = Math.min(Math.max(wanted, 0), maxQuantity);
    if (count === current) {
      return null;
    }

    // An entry that isn't in the database yet starts out as a removed one that was never synced, so that every entry
    // gets its updatedAt and dirty from changedRecord.
    const baseEntry: ListEntryRecord = existing ?? {
      listId,
      cardId,
      printingId,
      edition,
      quantity: 0,
      copiesByCondition: null,
      groupId: null,
      updatedAt: 0,
      dirty: 0,
    };
    let copiesByCondition: ConditionCounts | null = null;
    let quantity = count;
    if (condition !== null) {
      copiesByCondition = { ...getOwnedCopiesOrThrow(existing), [condition]: count };
      quantity = sumConditionCounts(copiesByCondition);
    }
    const changes = quantity === 0 ? getRemovedEntryChanges(listId) : { quantity, copiesByCondition };
    const entry = changedRecord(baseEntry, changes, Date.now());
    await requestToPromise(store.put(entry));
    return entry;
  });
}

// Removes entries from one list (on Owned, every copy in every condition), inside a single transaction, so removing
// several entries (such as all the members of a group) is all or nothing. The counts go to zero (Owned) or null (every
// other list), and each entry leaves its group in the same write. Only the key of each entry is used (its list, card,
// printing and edition): the database is read for the rest. An entry of another list or one that appears more than once
// is a mistake in the caller and throws, as do lists that don't exist or are deleted. An entry that isn't on the list
// any more is skipped quietly, because a stale screen can ask for it (another tab already removed it). Resolves with
// the entries as saved, empty if nothing needed saving.
export async function removeEntriesInDatabase(
  listId: string,
  entries: readonly ListEntryRecord[],
): Promise<ListEntryRecord[]> {
  const requestedKeys = new Set<string>();
  for (const entry of entries) {
    const key = getEntryKey(entry);
    if (entry.listId !== listId) {
      throw new Error(`Entry ${key} is not on list "${listId}"`);
    }
    if (requestedKeys.has(key)) {
      throw new Error(`Entry ${key} was given to be removed more than once`);
    }
    requestedKeys.add(key);
  }

  const connection = await getListsConnection();
  return connection.runTransaction([LISTS_STORE, ENTRIES_STORE], "readwrite", async (tx) => {
    await getLiveListOrThrow(tx.objectStore(LISTS_STORE), listId);

    const store = tx.objectStore(ENTRIES_STORE);
    const existingEntries: (ListEntryRecord | undefined)[] = await Promise.all(
      entries.map((entry) => requestToPromise(store.get([listId, entry.cardId, entry.printingId, entry.edition]))),
    );

    const now = Date.now();
    const removedEntries: ListEntryRecord[] = [];
    for (const existing of existingEntries) {
      if (existing === undefined || existing.quantity <= 0) {
        continue;
      }
      removedEntries.push(changedRecord(existing, getRemovedEntryChanges(listId), now));
    }

    await putAll(store, removedEntries);
    return removedEntries;
  });
}

// Changes which group entries of one list are in, for every assignment, inside a single transaction, so a change that
// spans several groups (such as collapsing rarities) is all or nothing. Lists other than Owned only: Owned holds real
// copies, so "any of these" makes no sense there. Owned, and lists that don't exist or are deleted, throw, as does an
// entry of another list or one that appears more than once across the assignments (all of those are mistakes in the
// caller). An entry that is not on the list any more is skipped quietly, because a stale screen can ask for it (another
// tab already removed it). Only entries whose group actually changes are written. Resolves with those entries as saved,
// empty if nothing needed saving.
export async function setEntriesGroupsInDatabase(
  listId: string,
  assignments: readonly GroupAssignment[],
): Promise<ListEntryRecord[]> {
  if (listId === OWNED_LIST_ID) {
    throw new Error("Entries on the Owned list can't be grouped");
  }
  const requests: { entry: ListEntryRecord; groupId: string | null }[] = [];
  const requestedKeys = new Set<string>();
  for (const assignment of assignments) {
    for (const entry of assignment.entries) {
      const key = getEntryKey(entry);
      if (entry.listId !== listId) {
        throw new Error(`Entry ${key} is not on list "${listId}"`);
      }
      if (requestedKeys.has(key)) {
        throw new Error(`Entry ${key} is in more than one group assignment`);
      }
      requestedKeys.add(key);
      requests.push({ entry, groupId: assignment.groupId });
    }
  }

  const connection = await getListsConnection();
  return connection.runTransaction([LISTS_STORE, ENTRIES_STORE], "readwrite", async (tx) => {
    await getLiveListOrThrow(tx.objectStore(LISTS_STORE), listId);

    const store = tx.objectStore(ENTRIES_STORE);
    const existingEntries: (ListEntryRecord | undefined)[] = await Promise.all(
      requests.map(({ entry }) => requestToPromise(store.get([listId, entry.cardId, entry.printingId, entry.edition]))),
    );

    const now = Date.now();
    const changedEntries: ListEntryRecord[] = [];
    requests.forEach(({ groupId }, index) => {
      const existing = existingEntries[index];
      if (existing === undefined || existing.quantity <= 0 || existing.groupId === groupId) {
        return;
      }
      changedEntries.push(changedRecord(existing, { groupId }, now));
    });

    await putAll(store, changedEntries);
    return changedEntries;
  });
}

// Adds a user-made list after the existing ones. The name is checked against the lists that are in the database right
// now, inside the same transaction, so two tabs can't both create the same name. A refused name is not a failure of the
// database: it resolves with "invalid-name" and the reason, and nothing is saved.
export async function createListInDatabase(name: string): Promise<SaveResult> {
  const connection = await getListsConnection();
  return connection.runTransaction([LISTS_STORE], "readwrite", async (tx): Promise<SaveResult> => {
    const store = tx.objectStore(LISTS_STORE);
    const existingLists: ListRecord[] = await requestToPromise(store.getAll());

    const trimmedName = name.trim();
    // A deleted list no longer holds its name.
    const nameProblem = findNameProblem(
      trimmedName,
      existingLists.filter((existing) => !existing.deleted),
    );
    if (nameProblem !== null) {
      return { status: "invalid-name", record: null, nameProblem };
    }

    const now = Date.now();
    const list: ListRecord = {
      id: makeRecordId(),
      name: trimmedName,
      order: getNextOrder(existingLists),
      builtIn: false,
      minimumCondition: DEFAULT_CONDITION,
      deleted: false,
      createdAt: now,
      updatedAt: now,
      // Unlike the seeded built-in lists, this exists on this device only, so it still has to be synced.
      dirty: 1,
    };
    await requestToPromise(store.add(list));
    return { status: "saved", record: list, nameProblem: null };
  });
}

// Renames a user-made list. Checked like createListInDatabase, against the other lists that are in the database right
// now. Built-in lists, and lists that don't exist or are deleted, throw (see getMutableListOrThrow). Giving the list the
// name it already has resolves as saved without writing.
export async function renameListInDatabase(listId: string, name: string): Promise<SaveResult> {
  const connection = await getListsConnection();
  return connection.runTransaction([LISTS_STORE], "readwrite", async (tx): Promise<SaveResult> => {
    const store = tx.objectStore(LISTS_STORE);
    const list = await getMutableListOrThrow(store, listId);
    const existingLists: ListRecord[] = await requestToPromise(store.getAll());

    const trimmedName = name.trim();
    const nameProblem = findNameProblem(
      trimmedName,
      existingLists.filter((existing) => existing.id !== listId && !existing.deleted),
    );
    if (nameProblem !== null) {
      return { status: "invalid-name", record: null, nameProblem };
    }
    if (trimmedName === list.name) {
      return { status: "saved", record: list, nameProblem: null };
    }

    const renamedList = changedRecord(list, { name: trimmedName }, Date.now());
    await requestToPromise(store.put(renamedList));
    return { status: "saved", record: renamedList, nameProblem: null };
  });
}

// Sets the standard of a user-made list: the worst condition a copy can be in and still count toward it (see
// ListRecord.minimumCondition). Built-in lists, and lists that don't exist or are deleted, throw (see
// getMutableListOrThrow). A list that already has that standard is left alone, and nothing is written. Resolves with
// the list as saved, or null if nothing needed saving.
export async function setListMinimumConditionInDatabase(
  listId: string,
  condition: Condition,
): Promise<ListRecord | null> {
  const connection = await getListsConnection();
  return connection.runTransaction([LISTS_STORE], "readwrite", async (tx): Promise<ListRecord | null> => {
    const store = tx.objectStore(LISTS_STORE);
    const list = await getMutableListOrThrow(store, listId);
    if (list.minimumCondition === condition) {
      return null;
    }

    const changedList = changedRecord(list, { minimumCondition: condition }, Date.now());
    await requestToPromise(store.put(changedList));
    return changedList;
  });
}

// Deletes a user-made list: marks it deleted and removes every entry linking to it, all in one transaction so a list is never
// deleted with live entries left behind. Both are kept in the database until synced (soft delete). Built-in lists, and
// lists that don't exist or are already deleted, throw (see getMutableListOrThrow). Resolves with the list as saved.
export async function deleteListInDatabase(listId: string): Promise<ListRecord> {
  const connection = await getListsConnection();
  return connection.runTransaction([LISTS_STORE, ENTRIES_STORE], "readwrite", async (tx): Promise<ListRecord> => {
    const listStore = tx.objectStore(LISTS_STORE);
    const entryStore = tx.objectStore(ENTRIES_STORE);
    const list = await getMutableListOrThrow(listStore, listId);
    const listEntries = await getEntriesOfList(entryStore, listId);

    const now = Date.now();
    const deletedList = changedRecord(list, { deleted: true }, now);
    const removedEntries = listEntries
      .filter((entry) => entry.quantity > 0)
      .map((entry) => changedRecord(entry, getRemovedEntryChanges(listId), now));

    await Promise.all([requestToPromise(listStore.put(deletedList)), putAll(entryStore, removedEntries)]);
    return deletedList;
  });
}

// --- Syncing ---

// Every list and entry that has changed here and not yet been synced, deleted and removed ones included, in no
// particular order. The built-in lists are never in it: they are never changed, and every device makes its own.
export async function loadDirtyListsDataFromDatabase(): Promise<ListsData> {
  const connection = await getListsConnection();
  return connection.runTransaction([LISTS_STORE, ENTRIES_STORE], "readonly", async (tx) => {
    const lists = await getDirtyRecords<ListRecord>(tx.objectStore(LISTS_STORE));
    const entries = await getDirtyRecords<ListEntryRecord>(tx.objectStore(ENTRIES_STORE));
    return { lists, entries };
  });
}

// How many lists and entries have changed here and not yet been synced, deleted and removed ones included: the number
// the sync indicator shows.
export async function countDirtyListsDataFromDatabase(): Promise<number> {
  const connection = await getListsConnection();
  return connection.runTransaction([LISTS_STORE, ENTRIES_STORE], "readonly", async (tx) => {
    const listCount = await countDirtyRecords(tx.objectStore(LISTS_STORE));
    const entryCount = await countDirtyRecords(tx.objectStore(ENTRIES_STORE));
    return listCount + entryCount;
  });
}

// Marks lists and entries as synced once they have been uploaded. `uploaded` is what was uploaded. Each record is only
// marked if the database still holds that version of it, so one that was changed in the meantime stays dirty (see
// markRecordsSynced). Deleted lists and removed entries that were uploaded are dropped from the database: the cloud
// holds their removal now.
export async function markListsDataSyncedInDatabase(uploaded: ListsData): Promise<void> {
  const connection = await getListsConnection();
  await connection.runTransaction([LISTS_STORE, ENTRIES_STORE], "readwrite", async (tx) => {
    await Promise.all([
      markRecordsSynced(tx.objectStore(LISTS_STORE), uploaded.lists, (list) => list.deleted),
      markRecordsSynced(tx.objectStore(ENTRIES_STORE), uploaded.entries, (entry) => entry.quantity <= 0),
    ]);
  });
}

// Merges downloaded lists and entries into the database (see applyRemoteRecords: last write wins), all in one
// transaction. Resolves with the records that were applied, as saved (a deleted list or removed entry is returned but
// not stored, see applyRemoteRecords). Memory doesn't know about them yet.
export async function applyRemoteListsDataToDatabase(remote: RemoteListsData): Promise<ListsData> {
  const connection = await getListsConnection();
  return connection.runTransaction([LISTS_STORE, ENTRIES_STORE], "readwrite", async (tx): Promise<ListsData> => {
    const [lists, entries] = await Promise.all([
      applyRemoteRecords<ListRecord>(tx.objectStore(LISTS_STORE), remote.lists, (list) => list.deleted),
      applyRemoteRecords<ListEntryRecord>(
        tx.objectStore(ENTRIES_STORE),
        remote.entries,
        (entry) => entry.quantity <= 0,
      ),
    ]);
    return { lists, entries };
  });
}

// Dev tool: wipes every list and entry, then puts the built-in lists back.
export async function clearListsInDatabase(): Promise<void> {
  const connection = await getListsConnection();
  await connection.clearStores([LISTS_STORE, ENTRIES_STORE]);
  await ensureBuiltInLists(connection);
}
