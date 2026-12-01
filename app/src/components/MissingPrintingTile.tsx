import type { ReactNode } from "react";
import type { DemandSatisfaction } from "../data/lists/demandSatisfaction";
import { editionLabel } from "../data/definitions/editions";
import type { TileSelection } from "../data/lists/tileSelection";
import type { Edition } from "../data/definitions/types";
import { OwnedBadge } from "./OwnedBadge";
import { TileFrame } from "./TileFrame";

// The tile for a printing + edition that the master data doesn't have (for example after the data was rebuilt without
// it). It isn't a link, because there is nothing to open. extraTag goes at the end of the edition row. satisfaction is
// how much of what the tile's list wants is covered by what is owned, for the badge in the bottom-right corner of the
// tile (the tile has no image, so the tile itself is what the badge is placed against); it is null where there is no
// badge. selection is null unless the tile is picked in select mode (see TileButton), and then the tile's main element is
// a button. Like every tile it is a frame (see TileFrame) around a main element.
export function MissingPrintingTile({
  printingId,
  edition,
  extraTag = null,
  satisfaction = null,
  selection = null,
}: {
  printingId: string;
  edition: Edition;
  extraTag?: ReactNode;
  satisfaction?: DemandSatisfaction | null;
  selection?: TileSelection | null;
}) {
  const content = (
    <>
      <div className="tile-body">
        <div className="tile-title">Not in the card data</div>
        <div className="tile-meta">
          <span className="muted">{printingId}</span>
        </div>
        <div className="tile-meta">
          <span className="muted">{editionLabel(edition)}</span>
          {extraTag}
        </div>
      </div>
      {satisfaction === null ? null : <OwnedBadge satisfaction={satisfaction} />}
    </>
  );

  if (selection === null) {
    return (
      <TileFrame tileClass="tile tile-missing">
        <div className="tile-main">{content}</div>
      </TileFrame>
    );
  }
  return (
    <TileFrame tileClass="tile tile-missing" selection={selection}>
      <button className="tile-main" type="button" aria-pressed={selection.isSelected} onClick={selection.onToggle}>
        {content}
      </button>
    </TileFrame>
  );
}