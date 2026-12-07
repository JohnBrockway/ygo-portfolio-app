import { formatCount } from "../../data/util/formatCount";
import { getDefaultImageUrl, toImageUrls } from "../../data/printings/images";
import { tileTypeClass } from "../../data/util/tileTypeClass";
import type { Card } from "../../data/definitions/types";
import { Tile } from "./Tile";
import { TileLayout } from "./TileLayout";

// A tile for a card as a whole, linking to the card's page, with the card's default image. printingCount is how many
// printings (rarities and so on) the card has across all its setcodes. hasUnverifiedPrinting is whether any of
// those printings is not verified yet.
export function CardTile({
  card,
  printingCount,
  hasUnverifiedPrinting,
}: {
  card: Card;
  printingCount: number;
  hasUnverifiedPrinting: boolean;
}) {
  return (
    <Tile
      tileClass={tileTypeClass(card.card_type)}
      title={card.title}
      action={{ kind: "link", to: `/cards/${card.card_id}` }}
    >
      <TileLayout
        imageUrls={toImageUrls(getDefaultImageUrl(card))}
        title={card.title}
        hasUnverifiedPrinting={hasUnverifiedPrinting}
      >
        <div className="tile-meta">
          <span className="muted">{formatCount(printingCount, "version", "versions")}</span>
        </div>
      </TileLayout>
    </Tile>
  );
}
