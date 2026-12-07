import { editionLabel } from "../definitions/editions";
import type { WorkingPrinting } from "../editMode/workingPrintings";
import type { FoundPrinting } from "./foundPrintings";
import type { Edition, Printing, SetCode } from "../definitions/types";

// A label as it is shown and saved: with the spaces around it removed, or null if nothing is left.
// Edit mode keeps labels exactly as typed (so spaces can be typed), so anything that shows or saves a label
// goes through this.
export function cleanLabel(label: string | null): string | null {
  if (label === null) {
    return null;
  }
  const trimmed = label.trim();
  return trimmed === "" ? null : trimmed;
}

// What to call a printing in the UI. Normally, just its rarity. When the setcode has several
// printings of that rarity, the artwork tells them apart. A custom label, if present, is always added.
export function printingName(
  printing: Pick<Printing, "rarity" | "artwork" | "label">,
  setcodePrintings: Pick<Printing, "rarity">[],
): string {
  const sameRarityCount = setcodePrintings.filter((other) => other.rarity === printing.rarity).length;

  const details: string[] = [];
  if (sameRarityCount > 1 && printing.artwork !== null) {
    details.push(`art ${printing.artwork}`);
  }

  const label = cleanLabel(printing.label);
  if (label !== null) {
    details.push(label);
  }

  if (details.length === 0) {
    return printing.rarity;
  } else {
    return `${printing.rarity} (${details.join(", ")})`;
  }
}

// The set number as the UI shows it, or null for a setcode whose set number the data made up (set_number_synthetic): that
// one means nothing to the user, so it is never shown or searchable.
export function getShownSetNumber(setcode: SetCode): string | null {
  return setcode.set_number_synthetic ? null : setcode.set_number;
}

// What a printing is called with its edition after it, e.g. "Secret Rare · 1st Edition": the printing's name, then the
// edition for a record that is of a specific edition (edition is not null).
export function printingDescription(found: FoundPrinting, edition: Edition | null): string {
  const { printing, setcode } = found;

  let text = printingName(printing, setcode.printings);
  if (edition !== null) {
    text += ` · ${editionLabel(edition)}`;
  }
  return text;
}

// The artwork of the printing, or null if it has none or isn't verified: only a verified printing has a known artwork.
export function getVerifiedArtwork(printing: Printing | WorkingPrinting): string | null {
  if (printing.verified && printing.artwork) {
    return printing.artwork;
  }
  return null;
}

// True when at least one of the printings has not been verified. A list with no printings has none.
export function hasUnverifiedPrinting(printings: Printing[]): boolean {
  return printings.some((printing) => !printing.verified);
}

// The ids of the cards that have an unverified printing in ANY of their setcodes.
export function getCardIdsWithUnverifiedPrintings(setcodes: SetCode[]): Set<string> {
  const cardIds = new Set<string>();
  for (const setcode of setcodes) {
    if (hasUnverifiedPrinting(setcode.printings)) {
      cardIds.add(setcode.card_id);
    }
  }
  return cardIds;
}
