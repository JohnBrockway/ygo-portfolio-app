import { useState } from "react";
import type { ReactNode } from "react";
import type { Edition } from "../../data/definitions/types";
import { OwnedCopiesDialog } from "./OwnedCopiesDialog";

// What a button needs to open the owned copies dialog (OwnedCopiesDialog) of this printing's edition: call
// `openCopiesDialog` from its onClick, and put `copiesDialog` in what it renders. `copiesDialog` is null while the dialog
// is closed, because the dialog only mounts while open. Each button that uses this has its own open state, which is
// fine because the dialog is modal, so only one can be open at a time.
export function useOwnedCopiesDialog({
  cardId,
  printingId,
  edition,
  label,
}: {
  cardId: string;
  printingId: string;
  edition: Edition;
  label: string;
}): { openCopiesDialog: () => void; copiesDialog: ReactNode } {
  const [isOpen, setIsOpen] = useState(false);

  let copiesDialog: ReactNode = null;
  if (isOpen) {
    copiesDialog = (
      <OwnedCopiesDialog
        cardId={cardId}
        printingId={printingId}
        edition={edition}
        label={label}
        onClosed={() => setIsOpen(false)}
      />
    );
  }

  return { openCopiesDialog: () => setIsOpen(true), copiesDialog };
}
