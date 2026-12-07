import type { ReactNode } from "react";
import { formatConditionCounts } from "../../data/definitions/conditions";
import type { DemandSatisfaction } from "../../data/lists/demandSatisfaction";
import type { RecordWithFoundPrinting } from "../../data/data/foundPrintings";
import { getOwnedCopiesOrThrow, OWNED_LIST_ID } from "../../data/indexedDb/listsDb";
import type { ListEntryRecord } from "../../data/indexedDb/listsDb";
import type { TileSelection } from "../../data/lists/tileSelection";
import { MissingPrintingTile } from "./MissingPrintingTile";
import { PrintingTile } from "./PrintingTile";

// One entry of a list: the specific printing and edition as a tile. satisfaction is how much of what the entry's list
// wants is covered by what is owned, for the badge on the tile; it is null where there is no badge. selection is null
// normally; in select mode it is what picks the entry: the tile is a button that toggles it instead of a link.
export function ListEntryTile({
  listEntry,
  satisfaction,
  selection,
}: {
  listEntry: RecordWithFoundPrinting<ListEntryRecord>;
  satisfaction: DemandSatisfaction | null;
  selection: TileSelection | null;
}) {
  const { record: entry, found } = listEntry;

  // On Owned: the total, and by condition, like "×3 (2 NM · 1 LP)".
  let quantityTag: ReactNode = null;
  if (entry.listId === OWNED_LIST_ID) {
    const copies = getOwnedCopiesOrThrow(entry);
    const breakdown = ` (${formatConditionCounts(copies)})`;
    quantityTag = (
      <span className="tag">
        ×{entry.quantity}
        {breakdown}
      </span>
    );
  }

  if (found === null) {
    return (
      <MissingPrintingTile
        printingId={entry.printingId}
        edition={entry.edition}
        extraTag={quantityTag}
        satisfaction={satisfaction}
        selection={selection}
      />
    );
  }

  return (
    <PrintingTile
      found={found}
      edition={entry.edition}
      extraTag={quantityTag}
      satisfaction={satisfaction}
      selection={selection}
    />
  );
}
