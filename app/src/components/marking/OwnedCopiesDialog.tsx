import { useEffect, useId, useRef } from "react";
import { CONDITION_LABELS, CONDITIONS } from "../../data/definitions/conditions";
import { getEntryCopies, useLiveLists } from "../../data/lists/lists";
import type { Edition } from "../../data/definitions/types";
import { ConditionStepper } from "./ConditionStepper";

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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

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
