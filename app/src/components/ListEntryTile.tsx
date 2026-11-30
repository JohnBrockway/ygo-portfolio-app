import { useState } from "react";
import type { ReactNode } from "react";
import { formatConditionCounts } from "../data/conditions";
import type { DemandSatisfaction } from "../data/demandSatisfaction";
import { editionLabel } from "../data/editions";
import { getRecordName } from "../data/foundPrintings";
import type { RecordWithFoundPrinting } from "../data/foundPrintings";
import { removeEntry } from "../data/lists";
import { getOwnedCopiesOrThrow, OWNED_LIST_ID } from "../data/listsDb";
import type { ListEntryRecord } from "../data/listsDb";
import { getVerifiedArtworks } from "../data/printings";
import type { TileSelection } from "../data/tileSelection";
import { CornerRemoveButton } from "./CornerRemoveButton";
import { MissingPrintingTile } from "./MissingPrintingTile";
import { PrintingTileMeta } from "./PrintingTileMeta";
import { TileButton } from "./TileButton";
import { TileLink } from "./TileLink";

// One entry of a list: the specific printing and edition as a tile, with a button on its corner that removes the
// entry from the list. satisfaction is how much of what the entry's list wants is covered by what is owned, for the badge
// on the tile; it is null where there is no badge. selection is null normally; in select mode it is what picks the entry:
// the tile is a button that toggles it instead of a link, and there is no button on its corner.
export function ListEntryTile({
  listEntry,
  satisfaction,
  changesDisabled,
  selection,
}: {
  listEntry: RecordWithFoundPrinting<ListEntryRecord>;
  satisfaction: DemandSatisfaction | null;
  changesDisabled: boolean;
  selection: TileSelection | null;
}) {
  const { record: entry, found } = listEntry;
  const [removing, setRemoving] = useState(false);

  const editionText = editionLabel(entry.edition);
  const name = getRecordName(listEntry);

  // On Owned: the total, and by condition too when any copy is not NM, like "×3 (2 NM · 1 LP)".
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

  async function handleRemove() {
    // More than one copy is only possible on Owned, and removing takes all of them off at once, in every condition.
    if (entry.quantity > 1) {
      const confirmed = window.confirm(
        `Remove all ${entry.quantity} copies of "${name}" (${editionText}) from Owned?`,
      );
      if (!confirmed) {
        return;
      }
    }
    setRemoving(true);
    await removeEntry(entry.listId, entry.cardId, entry.printingId, entry.edition);
    // On success this tile is gone; on failure it stays, and the banner explains.
    setRemoving(false);
  }

  let tile: ReactNode;
  if (found === null) {
    tile = (
      <MissingPrintingTile
        printingId={entry.printingId}
        edition={entry.edition}
        extraTag={quantityTag}
        satisfaction={satisfaction}
        selection={selection}
      />
    );
  } else {
    const meta = <PrintingTileMeta found={found} edition={entry.edition} extraTag={quantityTag} />;
    const artworks = getVerifiedArtworks([found.printing]);
    if (selection === null) {
      tile = (
        <TileLink
          to={`/printings/${found.setcode.setcode_id}`}
          card={found.card}
          artworks={artworks}
          hasUnverifiedPrinting={!found.printing.verified}
          satisfaction={satisfaction}
        >
          {meta}
        </TileLink>
      );
    } else {
      tile = (
        <TileButton
          card={found.card}
          artworks={artworks}
          hasUnverifiedPrinting={!found.printing.verified}
          satisfaction={satisfaction}
          selection={selection}
        >
          {meta}
        </TileButton>
      );
    }
  }

  let removeButton: ReactNode = null;
  if (selection === null) {
    removeButton = (
      <CornerRemoveButton
        label={`Remove ${name} (${editionText}) from this list`}
        disabled={changesDisabled || removing}
        onClick={handleRemove}
      />
    );
  }

  return (
    <>
      {tile}
      {removeButton}
    </>
  );
}