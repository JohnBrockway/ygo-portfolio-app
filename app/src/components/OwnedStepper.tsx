import { useState } from "react";
import type { ReactNode } from "react";
import {
  CONDITION_LABELS,
  CONDITIONS,
  DEFAULT_CONDITION,
  formatConditionCounts,
  hasCopiesBesidesDefaultCondition,
} from "../data/definitions/conditions";
import { getEntryCopies, getEntryQuantity, useLiveLists } from "../data/lists/lists";
import { OWNED_LIST_ID } from "../data/indexedDb/listsDb";
import type { Edition } from "../data/definitions/types";
import { ConditionStepper } from "./ConditionStepper";
import { OwnedCopiesDialog } from "./OwnedCopiesDialog";

// What the chip says when no copy is in a condition other than NM: "Add LP/HP", from the conditions that copies are not
// added in. It is short because the cells it goes in are narrow.
const ADD_OTHER_CONDITION_TEXT = `Add ${CONDITIONS.filter((condition) => condition !== DEFAULT_CONDITION)
  .map((condition) => CONDITION_LABELS[condition])
  .join("/")}`;

// How many copies of this printing's edition are owned, with a -/+ to change it. Both buttons work on the copies in the
// condition that copies are added in (NM): the - is off when there are none, even if copies in other conditions are
// owned. The number is the total of all conditions, and a button that opens the copies dialog (OwnedCopiesDialog). A
// chip under the stepper opens the same dialog: it shows the copies by condition when any copy is not NM, and
// otherwise invites adding one, because it is the way into the other conditions on a card with no such copy yet.
export function OwnedStepper({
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
  const [dialogOpen, setDialogOpen] = useState(false);
  const owned = getEntryQuantity(lists, OWNED_LIST_ID, printingId, edition);
  const copies = getEntryCopies(lists, printingId, edition);

  let chipText: string;
  let chipClassName: string;
  if (hasCopiesBesidesDefaultCondition(copies)) {
    chipText = formatConditionCounts(copies);
    chipClassName = "tag copies-chip";
  } else {
    chipText = ADD_OTHER_CONDITION_TEXT;
    chipClassName = "tag copies-chip copies-chip-add";
  }

  let dialog: ReactNode = null;
  if (dialogOpen) {
    dialog = (
      <OwnedCopiesDialog
        cardId={cardId}
        printingId={printingId}
        edition={edition}
        label={label}
        onClosed={() => setDialogOpen(false)}
      />
    );
  }

  return (
    <>
      <ConditionStepper
        cardId={cardId}
        printingId={printingId}
        edition={edition}
        condition={DEFAULT_CONDITION}
        groupLabel={`Owned, ${label}`}
        copyLabel={label}
      >
        <button
          type="button"
          className="stepper-value stepper-value-button"
          aria-label={`${owned} owned, ${label}. Show copies by condition`}
          aria-haspopup="dialog"
          onClick={() => setDialogOpen(true)}
        >
          {owned}
        </button>
      </ConditionStepper>
      <button
        type="button"
        className={chipClassName}
        aria-label={`${chipText}, ${label}`}
        aria-haspopup="dialog"
        title="Copies by condition"
        onClick={() => setDialogOpen(true)}
      >
        {chipText}
      </button>
      {dialog}
    </>
  );
}