import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { formatConditionCounts } from "../../data/definitions/conditions";
import { editionLabel } from "../../data/definitions/editions";
import type { RecordWithFoundPrinting } from "../../data/masterData/foundPrintings";
import { getRecordName } from "../../data/masterData/foundPrintings";
import { formatCount } from "../../data/util/formatCount";
import { removeEntries } from "../../data/lists/lists";
import { getEntryKey, getOwnedCopiesOrThrow, OWNED_LIST_ID } from "../../data/lists/listsDb";
import type { ListEntryRecord } from "../../data/lists/listsDb";

// One line of the list for an entry: its card, then set number (where it is shown), edition and rarity. On Owned the
// copies are there too, like "×3 (2 NM · 1 LP)", since removing takes all of them off. Where the master data doesn't
// have the printing, the name is its printing id already, so there is no rarity to add.
function describeEntry(listEntry: RecordWithFoundPrinting<ListEntryRecord>): { name: string; details: string } {
  const { record, found } = listEntry;
  const details: string[] = [];
  if (found !== null && !found.setcode.set_number_synthetic) {
    details.push(found.setcode.set_number);
  }
  details.push(editionLabel(record.edition));
  if (found !== null) {
    details.push(found.printing.rarity);
  }
  if (record.listId === OWNED_LIST_ID) {
    details.push(`×${record.quantity} (${formatConditionCounts(getOwnedCopiesOrThrow(record))})`);
  }
  return { name: getRecordName(listEntry), details: details.join(" · ") };
}

// What will happen, in a sentence or three: how many entries come off the list, how many copies that is where it is
// more (only on Owned, where an entry holds every copy in every condition), and that a group goes with all its members.
function describeRemoval(entries: readonly RecordWithFoundPrinting<ListEntryRecord>[], groupCount: number): string {
  const copyCount = entries.reduce((total, { record }) => total + record.quantity, 0);
  let message = `${formatCount(entries.length, "entry", "entries")} will be removed from this list.`;
  if (copyCount > entries.length) {
    message += ` That takes off ${formatCount(copyCount, "copy", "copies")} in total, in every condition.`;
  }
  if (groupCount > 0) {
    message += " Removing a group removes every entry in it.";
  }
  return message;
}

// A modal that lists the entries about to come off a list and removes them only once "Remove" is pressed.
// The two ways out: "Cancel" closes it with nothing removed, and "Remove" saves the removal of every entry shown, then
// calls onRemoved (for the caller to let go of what was selected) and closes the dialog. After a failed removal the
// dialog stays open and the banner explains. entries is what was selected when the dialog was opened, in the order of
// the list, with a group's members among them and groupCount saying how many groups were selected.
export function RemoveEntriesDialog({
  listId,
  entries,
  groupCount,
  changesDisabled,
  onRemoved,
  onClosed,
}: {
  listId: string;
  entries: readonly RecordWithFoundPrinting<ListEntryRecord>[];
  groupCount: number;
  changesDisabled: boolean;
  onRemoved: () => void;
  onClosed: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [removing, setRemoving] = useState(false);

  // Opened here, not with the `open` attribute, because only showModal makes it modal. The check is for React's
  // StrictMode, which runs effects twice in development.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  function closeDialog(): void {
    dialogRef.current?.close();
  }

  async function handleRemove() {
    setRemoving(true);
    const result = await removeEntries(
      listId,
      entries.map(({ record }) => record),
    );
    setRemoving(false);
    if (result.status === "saved") {
      onRemoved();
      closeDialog();
    }
  }

  const content: ReactNode = (
    <>
      <h2 id={titleId} className="dialog-title">
        Remove from list?
      </h2>
      <p className="dialog-hint">{describeRemoval(entries, groupCount)}</p>
      <ul className="list-choices removal-report">
        {entries.map((listEntry) => {
          const { name, details } = describeEntry(listEntry);
          return (
            <li key={getEntryKey(listEntry.record)}>
              <div>{name}</div>
              <div className="muted dialog-hint">{details}</div>
            </li>
          );
        })}
      </ul>
      <button type="button" className="action-button" disabled={changesDisabled || removing} onClick={handleRemove}>
        Remove
      </button>
      <button type="button" className="action-button" onClick={closeDialog}>
        Cancel
      </button>
    </>
  );

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby={titleId}
      onClose={onClosed}
      // A click on the backdrop lands on the dialog element itself; a click inside lands on something within it.
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          closeDialog();
        }
      }}
    >
      <div className="dialog-body">{content}</div>
    </dialog>
  );
}
