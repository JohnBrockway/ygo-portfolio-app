import type { ReactNode } from "react";
import type { DemandSatisfaction } from "../data/lists/demandSatisfaction";
import { tileTypeClass } from "../data/util/tileTypeClass";
import type { Card } from "../data/definitions/types";
import { TileContent } from "./TileContent";
import { TileFrame } from "./TileFrame";
import { Link } from "react-router-dom";

// A tile that is a link: tint, unverified badge, owned badge (when satisfaction is given), image, and the card's title,
// with the caller's meta rows under it. imageUrl is the image, or null to show the placeholder. The frame is the tinted
// box, and the link is inside it (see TileFrame). The footer, when given, goes at the bottom of the frame, next to the
// link and not inside it, because it holds controls and a control can't be inside a link. (TileButton has no footer,
// since a tile in select mode is one button.)
export function TileLink({
  to,
  card,
  imageUrl,
  hasUnverifiedPrinting,
  satisfaction = null,
  footer = null,
  children,
}: {
  to: string;
  card: Card;
  imageUrl: string | null;
  hasUnverifiedPrinting: boolean;
  satisfaction?: DemandSatisfaction | null;
  footer?: ReactNode;
  children: ReactNode;
}) {
  let footerSlot: ReactNode = null;
  if (footer !== null) {
    footerSlot = <div className="tile-footer">{footer}</div>;
  }

  return (
    <TileFrame tileClass={tileTypeClass(card.card_type)}>
      <Link to={to} className="tile-main" title={card.title}>
        <TileContent
          card={card}
          imageUrl={imageUrl}
          hasUnverifiedPrinting={hasUnverifiedPrinting}
          satisfaction={satisfaction}
        >
          {children}
        </TileContent>
      </Link>
      {footerSlot}
    </TileFrame>
  );
}