import type { ReactNode } from "react";
import type { BinderCardWithPrinting } from "../../data/binders/binderPlacements";
import { getPrintingImageUrl } from "../../data/masterData/images";
import { getShownSetNumber, printingDescription } from "../../data/masterData/printings";

// A binder card in little room: the image of its printing, with a caption over the bottom of it that names the card and
// gives its set number. Not a button or a link; the caller puts it in one (a binder slot, a card pool card). It fills
// the width it is given, as tall as a card image, and how much of the caption shows depends on that width (see
// index.css).
export function BinderCardCompact({ binderCard }: { binderCard: BinderCardWithPrinting }) {
  const { record, found } = binderCard;

  if (found === null) {
    return (
      <div className="compact-card compact-card-missing">
        <span>Missing</span>
        <span>{record.printingId}</span>
      </div>
    );
  }

  const { card, printing, setcode } = found;
  const imageUrl = getPrintingImageUrl(card, printing);

  // The caption names the card, so the image itself needs no text.
  let image: ReactNode = null;
  if (imageUrl !== null) {
    image = <img className="compact-card-image" src={imageUrl} alt="" loading="lazy" />;
  }

  let setNumber: ReactNode = null;
  const shownSetNumber = getShownSetNumber(setcode);
  if (shownSetNumber !== null) {
    setNumber = <div className="compact-card-set-number">{shownSetNumber}</div>;
  }

  return (
    <div className="compact-card">
      {image}
      <div className="compact-card-caption">
        <div className="compact-card-name">{card.title}</div>
        {setNumber}
        <div className="compact-card-detail">
          {printingDescription(found, record.edition)}
        </div>
      </div>
    </div>
  );
}
