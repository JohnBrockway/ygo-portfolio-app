import type { ReactNode } from "react";
import type { DemandSatisfaction } from "../data/lists/demandSatisfaction";
import type { Card } from "../data/definitions/types";
import { OwnedBadge } from "./OwnedBadge";
import { TileLayout } from "./TileLayout";

// What is inside a tile of one card: its image (imageUrl; null shows the placeholder) with the unverified badge (bottom
// left) and the owned badge (bottom right) on it, and the card's title, with the caller's meta rows under it. The element
// around it (a link, a button, a plain box) is the caller's, and carries the tint (see tileTypeClass). The owned badge is
// only there when the caller passes satisfaction.
export function TileContent({
  card,
  imageUrl,
  hasUnverifiedPrinting,
  satisfaction = null,
  children,
}: {
  card: Card;
  imageUrl: string | null;
  hasUnverifiedPrinting: boolean;
  satisfaction?: DemandSatisfaction | null;
  children: ReactNode;
}) {
  let imageUrls: string[] = [];
  if (imageUrl !== null) {
    imageUrls = [imageUrl];
  }

  let ownedBadge: ReactNode = null;
  if (satisfaction !== null) {
    ownedBadge = <OwnedBadge satisfaction={satisfaction} />;
  }

  return (
    <TileLayout
      imageUrls={imageUrls}
      title={card.title}
      hasUnverifiedPrinting={hasUnverifiedPrinting}
      ownedBadge={ownedBadge}
    >
      {children}
    </TileLayout>
  );
}