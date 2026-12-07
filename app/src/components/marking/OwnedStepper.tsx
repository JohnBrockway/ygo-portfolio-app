import { DEFAULT_CONDITION } from "../../data/definitions/conditions";
import { getEntryQuantity, useLiveLists } from "../../data/lists/lists";
import { OWNED_LIST_ID } from "../../data/indexedDb/listsDb";
import type { Edition } from "../../data/definitions/types";
import { ConditionStepper } from "./ConditionStepper";
import { useOwnedCopiesDialog } from "./useOwnedCopiesDialog";

// How many copies of this printing's edition are owned, with a -/+ to change it. Both buttons work on the copies in the
// condition that copies are added in (NM): the - is off when there are none, even if copies in other conditions are
// owned. The number is the total of all conditions, and a button that opens the copies dialog (OwnedCopiesDialog).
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
  const owned = getEntryQuantity(lists, OWNED_LIST_ID, printingId, edition);
  const { openCopiesDialog, copiesDialog } = useOwnedCopiesDialog({ cardId, printingId, edition, label });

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
          className="action-button stepper-value stepper-value-button"
          aria-label={`${owned} owned, ${label}. Show copies by condition`}
          aria-haspopup="dialog"
          onClick={openCopiesDialog}
        >
          {owned}
        </button>
      </ConditionStepper>
      {copiesDialog}
    </>
  );
}
