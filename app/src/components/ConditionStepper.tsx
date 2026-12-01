import type { ReactNode } from "react";
import type { Condition } from "../data/definitions/conditions";
import { canChangeLists, changeEntryQuantity, getEntryCopies, useLiveLists } from "../data/lists/lists";
import { OWNED_LIST_ID } from "../data/indexedDb/listsDb";
import type { Edition } from "../data/definitions/types";

// A -/+ pair that changes how many copies of this printing's edition are owned in one condition, with `children` (the
// quantity) between them. The - is disabled when there are no copies in that condition. `groupLabel` names the pair,
// and `copyLabel` fills in "Remove one ... copy" and "Add one ... copy" on the buttons.
export function ConditionStepper({
  cardId,
  printingId,
  edition,
  condition,
  groupLabel,
  copyLabel,
  children,
}: {
  cardId: string;
  printingId: string;
  edition: Edition;
  condition: Condition;
  groupLabel: string;
  copyLabel: string;
  children: ReactNode;
}) {
  const lists = useLiveLists();
  const canChange = canChangeLists(lists);
  const ownedInCondition = getEntryCopies(lists, printingId, edition)[condition];

  return (
    <div className="stepper" role="group" aria-label={groupLabel}>
      <button
        type="button"
        className="action-button"
        aria-label={`Remove one ${copyLabel} copy`}
        disabled={!canChange || ownedInCondition === 0}
        onClick={() =>
          void changeEntryQuantity(OWNED_LIST_ID, cardId, printingId, edition, condition, (current) => current - 1)
        }
      >
        −
      </button>
      {children}
      <button
        type="button"
        className="action-button"
        aria-label={`Add one ${copyLabel} copy`}
        disabled={!canChange}
        onClick={() =>
          void changeEntryQuantity(OWNED_LIST_ID, cardId, printingId, edition, condition, (current) => current + 1)
        }
      >
        +
      </button>
    </div>
  );
}