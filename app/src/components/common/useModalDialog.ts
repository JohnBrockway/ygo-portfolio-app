import { useCallback, useEffect, useId, useRef } from "react";
import type { ComponentProps } from "react";

// What every modal dialog of the app does the same way (the list picker, the owned copies dialog, the sign in dialog and
// so on):
// - It is opened with showModal(), not with the `open` attribute, because only showModal makes it modal. It opens when
//   the component mounts, so the owner puts the component on the page only while the dialog is wanted (and every time it
//   opens it starts over).
// - Everything that closes it goes through closeDialog (dialog.close()), so the browser handles Escape and returns focus
//   to the button that opened it; the dialog's onClose then calls onClosed, which tells the owner to unmount it.
// - A click on the backdrop closes it.
// The caller spreads dialogProps on its <dialog>, labels it with the heading that has the id titleId, and puts what is in
// it in a .dialog-body
export function useModalDialog(onClosed: () => void): {
  dialogProps: ComponentProps<"dialog">;
  titleId: string;
  closeDialog: () => void;
} {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // The check is for React's StrictMode, which runs effects twice in development.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  const closeDialog = useCallback((): void => {
    dialogRef.current?.close();
  }, []);

  const dialogProps: ComponentProps<"dialog"> = {
    ref: dialogRef,
    className: "dialog",
    "aria-labelledby": titleId,
    onClose: onClosed,
    // A click on the backdrop lands on the dialog element itself; a click inside lands on something within it.
    onClick: (event) => {
      if (event.target === event.currentTarget) {
        closeDialog();
      }
    },
  };

  return { dialogProps, titleId, closeDialog };
}
