import {
  CONDITION_LABELS,
  CONDITIONS,
  DEFAULT_CONDITION,
  formatConditionCounts,
  hasCopiesBesidesDefaultCondition,
} from "../../data/definitions/conditions";
import { getEntryCopies, useLiveLists } from "../../data/lists/lists";
import type { Edition } from "../../data/definitions/types";
import { useOwnedCopiesDialog } from "./useOwnedCopiesDialog";

// What the chip says when no copy is in a condition other than NM: "Add LP/HP", from the conditions that copies are not
// added in.
const ADD_OTHER_CONDITION_TEXT = `Add ${CONDITIONS.filter((condition) => condition !== DEFAULT_CONDITION)
  .map((condition) => CONDITION_LABELS[condition])
  .join("/")}`;

// A chip that opens the owned copies dialog (OwnedCopiesDialog) for this printing's edition. It shows the copies by
// condition when any copy is not NM, and otherwise invites adding one, because it is the way into the other conditions
// on a card with no such copy yet.
export function CopiesChip({
  cardId,
  printingId,
  edition,
  label,
}: {
  cardId: string;
  printingId: string;
  edition: Edition;
  label: string;
}) {
  const lists = useLiveLists();
  const copies = getEntryCopies(lists, printingId, edition);
  const { openCopiesDialog, copiesDialog } = useOwnedCopiesDialog({ cardId, printingId, edition, label });

  let chipText: string;
  let chipClassName: string;
  if (hasCopiesBesidesDefaultCondition(copies)) {
    chipText = formatConditionCounts(copies);
    chipClassName = "tag copies-chip";
  } else {
    chipText = ADD_OTHER_CONDITION_TEXT;
    chipClassName = "tag copies-chip copies-chip-add";
  }

  return (
    <>
      <button
        type="button"
        className={chipClassName}
        aria-label={`${chipText}, ${label}`}
        aria-haspopup="dialog"
        title="Copies by condition"
        onClick={openCopiesDialog}
      >
        {chipText}
      </button>
      {copiesDialog}
    </>
  );
}
