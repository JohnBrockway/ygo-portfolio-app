import type { ReactNode } from "react";
import type { DemandSatisfaction } from "../../data/lists/demandSatisfaction";
import { ImageStack } from "./ImageStack";
import { isCollectionComplete, OwnedBadge, OwnedOverlay } from "./OwnedBadge";
import { TileImage } from "./TileImage";

// A tile shows at most this many images, stacked.
const MAX_STACKED_IMAGES = 3;

const UNVERIFIED_LABEL = "Some printings are not verified";

// What is inside a tile's main element (see Tile), whatever the tile stands for (a set, a card, a printing, or a group of
// entries): the image with the badges on it (the group badge at the top right, the unverified badge at the bottom left,
// the owned badge at the bottom right), and the title, with the caller's meta rows under it. Where satisfaction is
// complete there is no owned badge: the image frame gets the class "tile-image-frame-complete", which darkens the image
// (see index.css), and the owned overlay puts a check across it (see OwnedBadge.tsx). The caller works out the image
// URLs (none, which shows the placeholder, or one, or one per member for a group), the title, whether to show the
// unverified badge (not by default), satisfaction for the owned badge and overlay (null, which is also the default, for
// none) and the group badge (null for none, which is also the default: only a group has one).
export function TileLayout({
  imageUrls,
  title,
  hasUnverifiedPrinting = false,
  satisfaction = null,
  stackBadge = null,
  children,
}: {
  imageUrls: string[];
  title: string;
  hasUnverifiedPrinting?: boolean;
  satisfaction?: DemandSatisfaction | null;
  stackBadge?: ReactNode;
  children: ReactNode;
}) {
  let unverifiedBadge: ReactNode = null;
  if (hasUnverifiedPrinting) {
    unverifiedBadge = (
      <span className="tile-unverified" role="img" aria-label={UNVERIFIED_LABEL} title={UNVERIFIED_LABEL}>
        ?
      </span>
    );
  }

  // Several images are shown as a stack; one image (or none, which shows the placeholder) is shown as it is.
  const stackedImageUrls = imageUrls.slice(0, MAX_STACKED_IMAGES);
  const image =
    stackedImageUrls.length > 1 ? (
      <ImageStack imageUrls={stackedImageUrls} />
    ) : (
      <TileImage imageUrl={stackedImageUrls[0] ?? null} />
    );

  let frameClassName = "tile-image-frame";
  if (isCollectionComplete(satisfaction)) {
    frameClassName += " tile-image-frame-complete";
  }

  return (
    <>
      <div className={frameClassName}>
        {image}
        <OwnedOverlay satisfaction={satisfaction} />
        {stackBadge}
        {unverifiedBadge}
        <OwnedBadge satisfaction={satisfaction} />
      </div>
      <div className="tile-body">
        <div className="tile-title">{title}</div>
        {children}
      </div>
    </>
  );
}
