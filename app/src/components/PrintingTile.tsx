import type { ReactNode } from "react";
import type { DemandSatisfaction } from "../data/lists/demandSatisfaction";
import { editionLabel } from "../data/definitions/editions";
import type { FoundPrinting } from "../data/data/foundPrintings";
import { getPrintingImageUrl } from "../data/printings/images";
import { printingName } from "../data/printings/printings";
import type { TileSelection } from "../data/lists/tileSelection";
import type { Edition } from "../data/definitions/types";
import { EditionSteppers } from "./EditionSteppers";
import { TileButton } from "./TileButton";
import { TileLink } from "./TileLink";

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

  let printingText = printingName(printing, setcode.printings);
  if (edition !== null) {
    printingText += ` · ${editionLabel(edition)}`;
  }

  const meta = (
    <>
      <div className="tile-meta">
        {setcode.set_number_synthetic ? null : <span className="tag">{setcode.set_number}</span>}
        <span className="tag">{set.region}</span>
      </div>
      <div className="tile-meta">
        <span className="muted">{printingText}</span>
        {extraTag}
      </div>
    </>
  );

  const imageUrl = getPrintingImageUrl(card, printing);
  if (selection === null) {
    let footer: ReactNode = null;
    if (edition === null) {
      footer = <EditionSteppers found={found} />;
    }
    return (
      <TileLink
        to={`/printings/${setcode.setcode_id}`}
        card={card}
        imageUrl={imageUrl}
        hasUnverifiedPrinting={!printing.verified}
        satisfaction={satisfaction}
        footer={footer}
      >
        {meta}
      </TileLink>
    );
  }
  return (
    <TileButton
      card={card}
      imageUrl={imageUrl}
      hasUnverifiedPrinting={!printing.verified}
      satisfaction={satisfaction}
      selection={selection}
    >
      {meta}
    </TileButton>
  );
}