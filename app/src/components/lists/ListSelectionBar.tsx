import { useState } from "react";
import type { ReactNode } from "react";
import { pickGroupIdForEntries } from "../../data/lists/entryGroups";
import type { EntryGroup } from "../../data/lists/entryGroups";
import type { RecordWithFoundPrinting } from "../../data/masterData/foundPrintings";
import { formatCount } from "../../data/util/formatCount";
import { setEntriesGroups } from "../../data/lists/lists";
import { getEntryKey, OWNED_LIST_ID } from "../../data/lists/listsDb";
import type { GroupAssignment, ListEntryRecord } from "../../data/lists/listsDb";
import { RemoveEntriesDialog } from "./RemoveEntriesDialog";

export interface ListSelection {
  // Selected entries that are not in a live group.
  plainEntries: ListEntryRecord[];
  // Selected entries that are in a live group (picked inside its container).
  memberEntries: ListEntryRecord[];
  // Selected live groups, as a whole.
  groups: EntryGroup[];
}

// The one change the selection allows, with the button's label. assignments is what to save, and is null while the
// selection allows no change; hint then says what to select, and is null otherwise.
interface GroupAction {
  label: string;
  assignments: GroupAssignment[] | null;
  hint: string | null;
}

function getGroupAction({ plainEntries, memberEntries, groups }: ListSelection): GroupAction {
  const [onlyGroup] = groups;

  // Entries and a group: the entries join it. A group alone: it is dissolved.
  if (onlyGroup !== undefined && groups.length === 1 && memberEntries.length === 0) {
    if (plainEntries.length === 0) {
      return { label: "Ungroup", assignments: [{ entries: [...onlyGroup.members], groupId: null }], hint: null };
    }
    return {
      label: "Add to group",
      assignments: [{ entries: plainEntries, groupId: onlyGroup.groupId }],
      hint: null,
    };
  }
  // Two or more entries that are in no group: they become one.
  if (groups.length === 0 && memberEntries.length === 0 && plainEntries.length >= 2) {
    return {
      label: "Group",
      assignments: [{ entries: plainEntries, groupId: pickGroupIdForEntries(plainEntries) }],
      hint: null,
    };
  }
  // Members of a group on their own: they leave it.
  if (groups.length === 0 && plainEntries.length === 0 && memberEntries.length >= 1) {
    return {
      label: "Remove from group",
      assignments: [{ entries: memberEntries, groupId: null }],
      hint: null,
    };
  }

  let hint: string;
  if (groups.length > 1) {
    hint = "Select one group at a time.";
  } else if (memberEntries.length > 0) {
    hint = "Entries inside a group can only be taken out of it one by one.";
  } else if (plainEntries.length === 0 && groups.length === 0) {
    hint = "Select entries to group or remove them, or a group to change it.";
  } else {
    hint = "Select another entry to group it with, or a group to add it to.";
  }
  return { label: "Group", assignments: null, hint };
}

function describeSelection({ plainEntries, memberEntries, groups }: ListSelection): string {
  const parts: string[] = [];
  const entryCount = plainEntries.length + memberEntries.length;
  if (entryCount > 0) {
    parts.push(formatCount(entryCount, "entry", "entries"));
  }
  if (groups.length > 0) {
    parts.push(formatCount(groups.length, "group", "groups"));
  }
  return parts.length === 0 ? "Nothing selected" : `${parts.join(" and ")} selected`;
}

// Every entry the selection removes, each once: the selected entries, and all members of the selected groups (a group
// is removed by removing its members). A member can be selected on its own as well as through its group.
function getEntriesToRemove({ plainEntries, memberEntries, groups }: ListSelection): ListEntryRecord[] {
  const entriesByKey = new Map<string, ListEntryRecord>();
  for (const entry of [...plainEntries, ...memberEntries, ...groups.flatMap((group) => group.members)]) {
    entriesByKey.set(getEntryKey(entry), entry);
  }
  return [...entriesByKey.values()];
}

// The bar that says what is selected on a list page and offers the changes that selection allows: the one group change
// (group, add to group, ungroup, or remove from group; not on Owned, which has no groups) and removing everything selected
// from the list (a selected group is removed with all its members, after RemoveEntriesDialog has listed them and the user
// has confirmed), and the button that leaves select mode. It is only there in select mode, and sticks to the top of the
// screen so it stays in reach in a long list. tiles is every entry of the list with its printing from the master data,
// for the dialog to name what it lists. onSaved is called after a change has been saved, for the caller to let go of
// what was selected.
export function ListSelectionBar({
  listId,
  tiles,
  selection,
  changesDisabled,
  onSaved,
  onExitSelectMode,
}: {
  listId: string;
  tiles: readonly RecordWithFoundPrinting<ListEntryRecord>[];
  selection: ListSelection;
  changesDisabled: boolean;
  onSaved: () => void;
  onExitSelectMode: () => void;
}) {
  const [saving, setSaving] = useState(false);
  // What the removal dialog is showing, or null while it is closed. Kept from the moment it opens, so that letting go of
  // the selection once the removal is saved doesn't change what the dialog shows while it closes.
  const [removal, setRemoval] = useState<{
    tiles: RecordWithFoundPrinting<ListEntryRecord>[];
    groupCount: number;
  } | null>(null);

  // Groups only exist on the other lists (see setEntriesGroupsInDatabase), so Owned has no group change to offer.
  const canGroup = listId !== OWNED_LIST_ID;
  const action = getGroupAction(selection);
  const { assignments } = action;
  const entriesToRemove = getEntriesToRemove(selection);

  async function handleGroupAction() {
    if (assignments === null) {
      return;
    }
    setSaving(true);
    const result = await setEntriesGroups(listId, assignments);
    setSaving(false);
    // Only a change that was saved lets go of the selection; after a failure it stays, and the banner explains.
    if (result.status === "saved") {
      onSaved();
    }
  }

  // Nothing is removed here: the dialog lists the entries (in the order of the list) and removes them when confirmed.
  function handleOpenRemoveDialog() {
    const keysToRemove = new Set(entriesToRemove.map(getEntryKey));
    const tilesToRemove = tiles.filter(({ record }) => keysToRemove.has(getEntryKey(record)));
    if (tilesToRemove.length !== keysToRemove.size) {
      throw new Error("Some of the selected entries are not among the entries of the list");
    }
    setRemoval({ tiles: tilesToRemove, groupCount: selection.groups.length });
  }

  // What to select next. On Owned only removing is on offer, so the hint is only there while nothing is selected.
  let hint: string | null = null;
  if (canGroup) {
    hint = action.hint;
  } else if (entriesToRemove.length === 0) {
    hint = "Select entries to remove them from the list.";
  }

  let groupButton: ReactNode = null;
  if (canGroup) {
    groupButton = (
      <button
        className="action-button"
        type="button"
        disabled={assignments === null || changesDisabled || saving}
        onClick={handleGroupAction}
      >
        {action.label}
      </button>
    );
  }

  let removeDialog: ReactNode = null;
  if (removal !== null) {
    removeDialog = (
      <RemoveEntriesDialog
        listId={listId}
        entries={removal.tiles}
        groupCount={removal.groupCount}
        changesDisabled={changesDisabled}
        onRemoved={onSaved}
        onClosed={() => setRemoval(null)}
      />
    );
  }

  return (
    <>
      <div className="selection-bar list-selection-bar">
        <div className="selection-info">
          <div className="selection-name">
            <span className="selection-summary">{describeSelection(selection)}</span>
          </div>
          {hint === null ? null : <div className="muted">{hint}</div>}
        </div>
        <div className="selection-actions">
          {groupButton}
          <button
            className="action-button"
            type="button"
            disabled={entriesToRemove.length === 0 || changesDisabled || saving}
            onClick={handleOpenRemoveDialog}
          >
            Remove from list
          </button>
          <button className="action-button" type="button" onClick={onExitSelectMode}>
            Done
          </button>
        </div>
      </div>
      {removeDialog}
    </>
  );
}
