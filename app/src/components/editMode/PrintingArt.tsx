import { getArtworkImageUrl } from "../../data/masterData/images";
import { getVerifiedArtwork } from "../../data/masterData/printings";
import type { Card } from "../../data/definitions/types";
import type { WorkingPrinting } from "../../data/editMode/workingPrintings";

// The art a printing shows. Only verified printings have a known artwork.
// (Edit mode uses PrintingEditor instead.)
export function PrintingArt({ card, printing }: { card: Card; printing: WorkingPrinting }) {
  const artwork = getVerifiedArtwork(printing);
  if (artwork === null) {
    return null;
  }

  const url = getArtworkImageUrl(card, artwork);
  if (url === null) {
    return <p className="muted">Art {artwork} has no image file.</p>;
  }

  return (
    <div className="printing-art">
      <img src={url} alt={`${card.title}, art ${artwork}`} />
    </div>
  );
}
