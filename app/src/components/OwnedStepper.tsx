import { DEFAULT_CONDITION } from "../data/conditions";
import { canChangeLists, changeEntryQuantity, getEntryCopies, getEntryQuantity, useLiveLists } from "../data/lists";
import { OWNED_LIST_ID } from "../data/listsDb";
import type { Edition } from "../data/types";

// How many copies of this printing's edition are owned, with a -/+ to change it. Both buttons work on the copies in the
// condition that copies are added in (NM): the - is off when there are none, even if copies in other conditions are
// owned. The number is the total of all conditions.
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
  const canChange = canChangeLists(lists);
  const owned = getEntryQuantity(lists, OWNED_LIST_ID, printingId, edition);
  const ownedInStepperCondition = getEntryCopies(lists, printingId, edition)[DEFAULT_CONDITION];

  return (
    <div className="stepper" role="group" aria-label={`Owned, ${label}`}>
      <button
        type="button"
        className="action-button"
        aria-label={`Remove one ${label} copy`}
        disabled={!canChange || ownedInStepperCondition === 0}
        onClick={() =>
          void changeEntryQuantity(
            OWNED_LIST_ID,
            cardId,
            printingId,
            edition,
            DEFAULT_CONDITION,
            (current) => current - 1,
          )
        }
      >
        −
      </button>
      <span className="stepper-value">{owned}</span>
      <button
        type="button"
        className="action-button"
        aria-label={`Add one ${label} copy`}
        disabled={!canChange}
        onClick={() =>
          void changeEntryQuantity(
            OWNED_LIST_ID,
            cardId,
            printingId,
            edition,
            DEFAULT_CONDITION,
            (current) => current + 1,
          )
        }
      >
        +
      </button>
    </div>
  );
}