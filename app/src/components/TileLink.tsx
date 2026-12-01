import type { ReactNode } from "react";
import type { DemandSatisfaction } from "../data/lists/demandSatisfaction";
import { tileTypeClass } from "../data/util/tileTypeClass";
import type { Card } from "../data/definitions/types";
import { TileContent } from "./TileContent";
import { Link } from "react-router-dom";

// A tile that is a link: tint, unverified badge, owned badge (when satisfaction is given), image, and the card's title,
// with the caller's meta rows under it.
export function TileLink({
  to,
  card,
  artworks,
  hasUnverifiedPrinting,
  satisfaction = null,
  children,
}: {
  to: string;
  card: Card;
  artworks: string[];
  hasUnverifiedPrinting: boolean;
  satisfaction?: DemandSatisfaction | null;
  children: ReactNode;
}) {
  return (
    <Link to={to} className={tileTypeClass(card.card_type)} title={card.title}>
      <TileContent
        card={card}
        artworks={artworks}
        hasUnverifiedPrinting={hasUnverifiedPrinting}
        satisfaction={satisfaction}
      >
        {children}
      </TileContent>
    </Link>
  );
}