import type { ReactNode } from "react";
import type { DemandSatisfaction } from "../data/lists/demandSatisfaction";
import type { TileSelection } from "../data/lists/tileSelection";
import { tileTypeClass } from "../data/util/tileTypeClass";
import type { Card } from "../data/definitions/types";
import { TileContent } from "./TileContent";
import { TileFrame } from "./TileFrame";

// A tile that is a button, for picking it in select mode (the counterpart of TileLink): tint, unverified badge, owned
// badge (when satisfaction is given), image, and the card's title, with the caller's meta rows under it. imageUrl is the
// image, or null to show the placeholder. The frame is the tinted box, which shows the selection, and the button is inside
// it (see TileFrame). Tapping the button toggles the selection, and it is pressed while it is selected.
export function TileButton({
  card,
  imageUrl,
  hasUnverifiedPrinting,
  satisfaction = null,
  selection,
  children,
}: {
  card: Card;
  imageUrl: string | null;
  hasUnverifiedPrinting: boolean;
  satisfaction?: DemandSatisfaction | null;
  selection: TileSelection;
  children: ReactNode;
}) {
  return (
    <TileFrame tileClass={tileTypeClass(card.card_type)} selection={selection}>
      <button
        className="tile-main"
        type="button"
        aria-pressed={selection.isSelected}
        title={card.title}
        onClick={selection.onToggle}
      >
        <TileContent
          card={card}
          imageUrl={imageUrl}
          hasUnverifiedPrinting={hasUnverifiedPrinting}
          satisfaction={satisfaction}
        >
          {children}
        </TileContent>
      </button>
    </TileFrame>
  );
}