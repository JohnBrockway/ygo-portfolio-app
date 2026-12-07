import { formatCount } from "../../data/util/formatCount";
import type { EntryGroup } from "../../data/lists/entryGroups";
import { OWNED_LIST_ID } from "../../data/indexedDb/listsDb";
import type { ListEntryRecord, ListRecord } from "../../data/indexedDb/listsDb";

// How many entries the list's page shows: a live group is one, and so is every entry that is not in one (an entry left
// alone in its group included, see getListGroups).
function countShownEntries(entries: readonly ListEntryRecord[], groups: readonly EntryGroup[]): number {
  const groupedCount = groups.reduce((total, group) => total + group.members.length, 0);
  return entries.length - groupedCount + groups.length;
}

// What a list holds, in one line: how many entries it shows (and, for Owned, how many copies they come to).
export function ListMeta({
  list,
  entries,
  groups,
}: {
  list: ListRecord;
  entries: readonly ListEntryRecord[];
  groups: readonly EntryGroup[];
}) {
  const nonDedupedCount = entries.reduce((total, entry) => total + entry.quantity, 0);

  return (
    <div className="row-meta">
      <span>{formatCount(countShownEntries(entries, groups), "entry", "entries")}</span>
      {list.id === OWNED_LIST_ID ? <span>{`(${nonDedupedCount} including duplicates)`}</span> : null}
    </div>
  );
}
