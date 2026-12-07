import type { FoundPrinting } from "../../data/masterData/foundPrintings";
import { PrintingTile } from "./PrintingTile";

// The tiles of some printings, in the grid of card-shaped tiles that a set page and a card page show.
export function PrintingTileGrid({ foundPrintings }: { foundPrintings: readonly FoundPrinting[] }) {
  return (
    <ul className="tile-grid tile-grid-cards">
      {foundPrintings.map((found) => (
        <li key={found.printing.printing_id}>
          <PrintingTile found={found} />
        </li>
      ))}
    </ul>
  );
}
