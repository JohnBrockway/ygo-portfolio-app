import { editionLabel } from "../../data/definitions/editions";
import type { FoundPrinting } from "../../data/masterData/foundPrintings";
import { printingName } from "../../data/masterData/printings";
import { OwnedStepper } from "./OwnedStepper";

// The footer of a PrintingTile: one row per edition of the printing's set, with the edition's name on the left and its
// owned stepper (OwnedStepper) on the right. The steppers' labels name the card and the printing as well as the
// edition, because a page has many tiles and so many steppers.
export function EditionSteppers({ found }: { found: FoundPrinting }) {
  const { printing, setcode, card, set } = found;

  if (set.editions.length === 0) {
    return (
      <ul className="edition-steppers">
        <li>
          <span className="edition-label muted">No edition</span>
        </li>
      </ul>
    );
  }

  const printingText = printingName(printing, setcode.printings);
  return (
    <ul className="edition-steppers">
      {set.editions.map((edition) => {
        const label = editionLabel(edition);
        return (
          <li key={edition}>
            <span className="edition-label">{label}</span>
            <OwnedStepper
              cardId={card.card_id}
              printingId={printing.printing_id}
              edition={edition}
              label={`${card.title}, ${printingText}, ${label}`}
            />
          </li>
        );
      })}
    </ul>
  );
}
