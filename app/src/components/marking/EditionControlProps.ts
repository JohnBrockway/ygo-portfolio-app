import type { Edition } from "../../data/definitions/types";

// What every control that works on one edition of a printing needs: the card and the printing it is of, the edition, and a
// label that names all three for tooltips.
export type EditionControlProps = {
  cardId: string;
  printingId: string;
  edition: Edition;
  label: string;
};
