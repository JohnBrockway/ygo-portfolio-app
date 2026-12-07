import { setNumberCollator, titleCollator } from "../util/collators";
import { indexBy } from "../util/groupingHelpers";
import type { Card, CardSet, Edition, MasterData, Printing, SetCode } from "../definitions/types";

// A printing from the master data, together with the records it belongs to.
export interface FoundPrinting {
  printing: Printing;
  setcode: SetCode;
  card: Card;
  set: CardSet;
}

// What a record needs to be shown as a printing: a list entry and a binder card both point at one specific printing +
// edition.
export interface PrintingEditionKey {
  printingId: string;
  edition: Edition;
}

// A record as a page shows it (a list entry on a list, a card in a binder's pool). `found` is null when the master data
// has no such printing (for example after the data was rebuilt without it), so the record can still be shown, and
// removed.
export interface RecordWithFoundPrinting<R extends PrintingEditionKey> {
  record: R;
  found: FoundPrinting | null;
}

export function getRecordName<R extends PrintingEditionKey>(row: RecordWithFoundPrinting<R>): string {
  return row.found === null ? row.record.printingId : row.found.card.title;
}

// The found printings of one setcode, in the setcode's own printing order, given its card and set. The one place a
// { printing, setcode, card, set } object is written.
export function buildFoundPrintingsOfSetcode(setcode: SetCode, card: Card, set: CardSet): FoundPrinting[] {
  return setcode.printings.map((printing) => ({ printing, setcode, card, set }));
}

// Logs that a setcode points at a card or set that isn't in the master data. Whatever builds found printings from the
// data leaves that setcode's printings out, so they show up as not found.
export function warnSetcodeMissingCardOrSet(setcode: SetCode): void {
  console.warn(
    `Setcode "${setcode.setcode_id}" points at a card or set that isn't in the data; its printings can't be shown`,
  );
}

// Every printing in the master data by printing id, with its setcode, card and set. Built once per data load.
// A setcode whose card or set is missing from the data is left out (and logged), so its printings show up as not found.
export function buildFoundPrintingsById(data: MasterData): Map<string, FoundPrinting> {
  const cardsById = indexBy(data.cards, (card) => card.card_id);
  const setsById = indexBy(data.sets, (set) => set.set_id);

  const foundPrintingsById = new Map<string, FoundPrinting>();
  for (const setcode of data.setcodes) {
    const card = cardsById.get(setcode.card_id);
    const set = setsById.get(setcode.set_id);
    if (card === undefined || set === undefined) {
      warnSetcodeMissingCardOrSet(setcode);
      continue;
    }
    for (const found of buildFoundPrintingsOfSetcode(setcode, card, set)) {
      foundPrintingsById.set(found.printing.printing_id, found);
    }
  }
  return foundPrintingsById;
}

function compareKeys(a: PrintingEditionKey, b: PrintingEditionKey): number {
  return titleCollator.compare(a.printingId, b.printingId) || titleCollator.compare(a.edition, b.edition);
}

// Params are ISO strings.
export function compareReleaseDates(a: string | null, b: string | null): number {
  if (a === null || b === null) {
    if (a !== null) {
      return -1;
    }
    if (b !== null) {
      return 1;
    }
    return 0;
  }
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

// By the release date of the set, then the set itself (so sets released on the same day stay together), then set number.
function compareFoundByReleaseOrder(a: FoundPrinting, b: FoundPrinting): number {
  return (
    compareReleaseDates(a.set.release_date?.iso ?? null, b.set.release_date?.iso ?? null) ||
    titleCollator.compare(a.set.set_id, b.set.set_id) ||
    setNumberCollator.compare(a.setcode.set_number, b.setcode.set_number)
  );
}

// By card title, then release order, so the printings of one card come out oldest first.
function compareFoundByName(a: FoundPrinting, b: FoundPrinting): number {
  return titleCollator.compare(a.card.title, b.card.title) || compareFoundByReleaseOrder(a, b);
}

// By set number, then card title, then release order (for the same set number in different sets).
function compareFoundBySetNumber(a: FoundPrinting, b: FoundPrinting): number {
  return (
    setNumberCollator.compare(a.setcode.set_number, b.setcode.set_number) ||
    titleCollator.compare(a.card.title, b.card.title) ||
    compareFoundByReleaseOrder(a, b)
  );
}

// Orders rows by what compareFound says about their printings, then by their keys, so the order is the same whatever
// order the rows come in. Records the master data doesn't know go last, by key.
function compareRows<R extends PrintingEditionKey>(
  a: RecordWithFoundPrinting<R>,
  b: RecordWithFoundPrinting<R>,
  compareFound: (a: FoundPrinting, b: FoundPrinting) => number,
): number {
  if (a.found === null || b.found === null) {
    if (a.found !== null) {
      return -1;
    }
    if (b.found !== null) {
      return 1;
    }
    return compareKeys(a.record, b.record);
  }
  return compareFound(a.found, b.found) || compareKeys(a.record, b.record);
}

// By card title, then release date of the set (then set, then set number). Records the master data doesn't know go last.
export function compareRowsByName<R extends PrintingEditionKey>(
  a: RecordWithFoundPrinting<R>,
  b: RecordWithFoundPrinting<R>,
): number {
  return compareRows(a, b, compareFoundByName);
}

// By release date of the set (then set, then set number). Records the master data doesn't know go last.
export function compareRowsByReleaseDate<R extends PrintingEditionKey>(
  a: RecordWithFoundPrinting<R>,
  b: RecordWithFoundPrinting<R>,
): number {
  return compareRows(a, b, compareFoundByReleaseOrder);
}

// By set number, then card title. Records the master data doesn't know go last.
export function compareRowsBySetNumber<R extends PrintingEditionKey>(
  a: RecordWithFoundPrinting<R>,
  b: RecordWithFoundPrinting<R>,
): number {
  return compareRows(a, b, compareFoundBySetNumber);
}

// Joins records to the master data (by printing id) and sorts them by name (see compareRowsByName). Returns a new
// array. Records that compare equal (copies of the same printing + edition) keep the order they were given in.
export function joinRecordsWithMasterData<R extends PrintingEditionKey>(
  records: readonly R[],
  foundPrintingsById: ReadonlyMap<string, FoundPrinting>,
): RecordWithFoundPrinting<R>[] {
  return records
    .map((record): RecordWithFoundPrinting<R> => ({ record, found: foundPrintingsById.get(record.printingId) ?? null }))
    .sort(compareRowsByName);
}
