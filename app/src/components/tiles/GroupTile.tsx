import type { ReactNode } from "react";
import type { DemandSatisfaction } from "../../data/lists/demandSatisfaction";
import type { RecordWithFoundPrinting } from "../../data/masterData/foundPrintings";
import { getPrintingImageUrls } from "../../data/masterData/images";
import type { ListEntryRecord } from "../../data/lists/listsDb";
import { getShownSetNumber, hasUnverifiedPrinting, printingDescription } from "../../data/masterData/printings";
import { tileTypeClass } from "./tileTypeClass";
import { StackIcon } from "../common/ActionIcons";
import { RegionTag } from "../common/RegionTag";
import { Tile } from "./Tile";
import { TileLayout } from "./TileLayout";

const STACK_LABEL = "A group: any one of its entries will do";

// The badge on the top-right corner of a group's tile, which tells it apart from the tile of a single entry.
function GroupStackBadge() {
  return (
    <span className="tile-group-badge" role="img" aria-label={STACK_LABEL} title={STACK_LABEL}>
      <StackIcon />
    </span>
  );
}

// The value they all share if all of values are identical, or null if they don't all share one, which includes any member
// being undefined or null.
function sharedValue(values: readonly (string | null)[]): string | null {
  const [first] = values;
  if (first === undefined || first === null) {
    return null;
  }
  if (values.every((value) => value === first)) {
    return first;
  }
  return null;
}

// A live group on a list page, folded up into one tile: a stack of the images of its members, the title, how many members
// there are, a badge saying it is a group and one saying how much of what the group asks for is owned. Under the title,
// next to the member count, it shows the same metadata as the tile of a single printing (set number, region, and the
// printing's name and edition), for each kind that all of its members share and none for a kind they differ in. The
// tile's main element is a button that opens the group (see Tile, and EntryGroupContainer for what it opens into). tiles
// are the group's members, in the order they are shown in.
export function GroupTile({
  title,
  tiles,
  satisfaction,
  onExpand,
}: {
  title: string;
  tiles: readonly RecordWithFoundPrinting<ListEntryRecord>[];
  satisfaction: DemandSatisfaction;
  onExpand: () => void;
}) {
  // Members the master data doesn't know have no image, card or printing to show.
  const foundPrintings = tiles.flatMap(({ found }) => (found === null ? [] : [found]));

  // The tint of the first member that has a card, which is the first member unless the master data doesn't know it.
  const [firstFound] = foundPrintings;
  const tintClass = firstFound === undefined ? "tile" : tileTypeClass(firstFound.card.card_type);

  // The metadata that a printing's tile shows, where every member has the same.
  const sharedSetNumber = sharedValue(
    tiles.map(({ found }) => (found === null ? null : getShownSetNumber(found.setcode))),
  );
  const sharedRegion = sharedValue(tiles.map(({ found }) => (found === null ? null : found.set.region)));
  const sharedPrintingText = sharedValue(
    tiles.map(({ record, found }) => (found === null ? null : printingDescription(found, record.edition))),
  );

  let setNumberTag: ReactNode = null;
  if (sharedSetNumber !== null) {
    setNumberTag = <span className="tag">{sharedSetNumber}</span>;
  }
  let regionTag: ReactNode = null;
  if (sharedRegion !== null) {
    regionTag = <RegionTag region={sharedRegion} />;
  }
  let printingTextRow: ReactNode = null;
  if (sharedPrintingText !== null) {
    printingTextRow = (
      <div className="tile-meta">
        <span className="muted">{sharedPrintingText}</span>
      </div>
    );
  }

  return (
    <Tile tileClass={tintClass} action={{ kind: "expand", label: `Expand group ${title}`, onExpand }}>
      <TileLayout
        imageUrls={getPrintingImageUrls(foundPrintings)}
        title={title}
        hasUnverifiedPrinting={hasUnverifiedPrinting(foundPrintings.map(({ printing }) => printing))}
        satisfaction={satisfaction}
        stackBadge={<GroupStackBadge />}
      >
        <div className="tile-meta">
          {setNumberTag}
          {regionTag}
        </div>
        {printingTextRow}
      </TileLayout>
    </Tile>
  );
}
