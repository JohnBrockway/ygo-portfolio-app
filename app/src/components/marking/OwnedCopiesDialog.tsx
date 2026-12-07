import { CONDITION_LABELS, CONDITIONS } from "../../data/definitions/conditions";
import { getEntryCopies, useLiveLists } from "../../data/lists/lists";
import type { Edition } from "../../data/definitions/types";
import { ConditionStepper } from "./ConditionStepper";
import { useModalDialog } from "../common/useModalDialog";

// A modal with one row per condition for the owned copies of this printing's edition, opened by OwnedStepper and
// CopiesChip, each with a -/+ to change the copies in that condition.
export function OwnedCopiesDialog({
  cardId,
  printingId,
  edition,
  label,
  onClosed,
}: {
  cardId: string;
  printingId: string;
  edition: Edition;
  label: string;
  onClosed: () => void;
}) {
  const lists = useLiveLists();
  const copies = getEntryCopies(lists, printingId, edition);
  const { dialogProps, titleId, closeDialog } = useModalDialog(onClosed);

  return (
    <dialog {...dialogProps}>
      <div className="dialog-body">
        <h2 id={titleId} className="dialog-title">
          Owned copies <span className="muted">· {label}</span>
        </h2>
        <ul className="copies-rows">
          {CONDITIONS.map((condition) => {
            const conditionLabel = CONDITION_LABELS[condition];
            return (
              <li key={condition} className="copies-row">
                <span className="copies-row-label">{conditionLabel}</span>
                <ConditionStepper
                  cardId={cardId}
                  printingId={printingId}
                  edition={edition}
                  condition={condition}
                  groupLabel={`${conditionLabel}, ${label}`}
                  copyLabel={`${conditionLabel} ${label}`}
                >
                  <span className="stepper-value">{copies[condition]}</span>
                </ConditionStepper>
              </li>
            );
          })}
        </ul>
        <button type="button" className="action-button" onClick={closeDialog}>
          Close
        </button>
      </div>
    </dialog>
  );
}
