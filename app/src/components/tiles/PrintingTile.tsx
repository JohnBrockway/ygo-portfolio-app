import type { ReactNode } from "react";
import type { DemandSatisfaction } from "../../data/lists/demandSatisfaction";
import type { FoundPrinting } from "../../data/masterData/foundPrintings";
import { getPrintingImageUrl, toImageUrls } from "../../data/masterData/images";
import { getShownSetNumber, printingDescription } from "../../data/masterData/printings";
import type { TileSelection } from "./tileSelection";
import { tileTypeClass } from "./tileTypeClass";
import type { Edition } from "../../data/definitions/types";
import { RegionTag } from "../common/RegionTag";
import { EditionSteppers } from "../marking/EditionSteppers";
import { Tile } from "./Tile";
import { TileLayout } from "./TileLayout";

// The tile for one specific printing: tint, unverified & owned badges, the printing's image, and the card's title,
// with two meta rows under it: set number and region, then the printing's name. It links to the printing page, or,
// in select mode (selection is not null), it is a button that toggles the selection instead. A tile that links and is
// not for a particular edition (edition is null) also has a footer with the owned stepper of each edition of the set
// (EditionSteppers). A record of one edition (edition is given), and select mode, don't: they stand for that one
// record, not for the printing. The other props are all display-only, and optional. edition is shown after the
// printing's name, for a record that is of a specific edition (the rest of the tile itself is the same for every
// edition). extraTag goes at the end of the meta rows (ex. on Owned, this is the quantity). satisfaction is for the
// Owned badge; it is null where there is no badge.
export function PrintingTile({
  found,
  edition = null,
  extraTag = null,
  satisfaction = null,
  selection = null,
}: {
  found: FoundPrinting;
  edition?: Edition | null;
  extraTag?: ReactNode;
  satisfaction?: DemandSatisfaction | null;
  selection?: TileSelection | null;
}) {
  const { printing, setcode, card, set } = found;

  let footer: ReactNode = null;
  if (selection === null && edition === null) {
    footer = <EditionSteppers found={found} />;
  }

  let setNumberTag: ReactNode = null;
  const shownSetNumber = getShownSetNumber(setcode);
  if (shownSetNumber !== null) {
    setNumberTag = <span className="tag">{shownSetNumber}</span>;
  }

  return (
    <Tile
      tileClass={tileTypeClass(card.card_type)}
      title={card.title}
      action={{ kind: "link", to: `/printings/${setcode.setcode_id}` }}
      selection={selection}
      footer={footer}
    >
      <TileLayout
        imageUrls={toImageUrls(getPrintingImageUrl(card, printing))}
        title={card.title}
        hasUnverifiedPrinting={!printing.verified}
        satisfaction={satisfaction}
      >
        <div className="tile-meta">
          {setNumberTag}
          <RegionTag region={set.region} />
        </div>
        <div className="tile-meta">
          <span className="muted">{printingDescription(found, edition)}</span>
          {extraTag}
        </div>
      </TileLayout>
    </Tile>
  );
}
