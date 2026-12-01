import { useState } from "react";
import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import { GoToCardSearchBar } from "../components/GoToCardSearchBar";
import { PrintingTile } from "../components/PrintingTile";
import { setNumberCollator } from "../data/util/collators";
import {
  buildFoundPrintingsOfSetcode,
  warnSetcodeMissingCardOrSet,
} from "../data/data/foundPrintings";
import type { FoundPrinting } from "../data/data/foundPrintings";
import { getAvailableImages } from "../data/printings/images";
import type { AvailableImage } from "../data/printings/images";
import { indexBy } from "../data/util/groupingHelpers";
import { loadMasterData } from "../data/data/masterData";
import type { CardSet, MasterData } from "../data/definitions/types";
import { useLoadOnMount } from "../data/data/useLoadOnMount";

function getReleaseDateIso(set: CardSet): string | null {
  if (set.release_date === null) {
    return null;
  }
  return set.release_date.iso;
}

// Sets with a missing release date sort last instead of breaking the sort.
function compareReleaseDates(a: string | null, b: string | null): number {
  if (a === b) {
    return 0;
  }
  if (a === null) {
    return 1;
  }
  if (b === null) {
    return -1;
  }
  return a.localeCompare(b);
}

// By the set's release date, region and title, then the setcode's set number. Printings of one setcode compare equal,
// so the (stable) sort keeps them in the setcode's own printing order.
function compareFoundPrintings(a: FoundPrinting, b: FoundPrinting): number {
  const byDate = compareReleaseDates(getReleaseDateIso(a.set), getReleaseDateIso(b.set));
  if (byDate !== 0) {
    return byDate;
  }
  const byRegion = a.set.region.localeCompare(b.set.region);
  if (byRegion !== 0) {
    return byRegion;
  }
  const byTitle = a.set.title.localeCompare(b.set.title);
  if (byTitle !== 0) {
    return byTitle;
  }
  return setNumberCollator.compare(a.setcode.set_number, b.setcode.set_number);
}

// One large "hero" image, plus a row of small clickable images when there is more than one.
function CardImages({ title, images }: { title: string; images: AvailableImage[] }) {
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);

  const selected = images[selectedImageIndex];
  if (selected === undefined) {
    return null;
  }

  let picker: ReactNode = null;
  if (images.length > 1) {
    picker = (
      <div className="image-picker">
        {images.map((image, position) => (
          <button
            key={image.index}
            type="button"
            aria-label={`Image ${position + 1} of ${images.length}`}
            aria-pressed={position === selectedImageIndex}
            onClick={() => setSelectedImageIndex(position)}
          >
            <img src={image.url} alt="" />
          </button>
        ))}
      </div>
    );
  }

  return (
    <>
      <div className="card-hero">
        <img src={selected.url} alt={title} />
      </div>
      {picker}
    </>
  );
}

function CardPrintings({ data, cardId }: { data: MasterData; cardId: string | undefined }) {
  const card = data.cards.find((candidate) => candidate.card_id === cardId);
  if (card === undefined) {
    return (
      <>
        <h1>Card not found</h1>
        <p className="muted">No card matches this address.</p>
      </>
    );
  }

  const setsById = indexBy(data.sets, (set) => set.set_id);

  // A setcode whose set is missing from the data is left out (and logged), because its tiles need the set.
  const foundPrintings = data.setcodes
    .filter((setcode) => setcode.card_id === card.card_id)
    .flatMap((setcode): FoundPrinting[] => {
      const set = setsById.get(setcode.set_id);
      if (set === undefined) {
        warnSetcodeMissingCardOrSet(setcode);
        return [];
      }
      return buildFoundPrintingsOfSetcode(setcode, card, set);
    })
    .sort(compareFoundPrintings);

  let list: ReactNode;
  if (foundPrintings.length === 0) {
    list = <p className="muted">No printings for this card.</p>;
  } else {
    list = (
      <ul className="tile-grid tile-grid-cards">
        {foundPrintings.map((found) => (
          <li key={found.printing.printing_id}>
            <PrintingTile found={found} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <h1>{card.title}</h1>
      <CardImages title={card.title} images={getAvailableImages(card)} />
      {list}
    </>
  );
}

export function CardDetailPage() {
  const { cardId } = useParams();
  const { data, error } = useLoadOnMount(loadMasterData);

  let content: ReactNode;
  if (error !== null) {
    content = <p>Couldn't load printings: {error}</p>;
  } else if (data === null) {
    content = <p className="muted">Loading printings…</p>;
  } else {
    // key makes this unique per card page, otherwise React would reuse the component (and the selected image index)
    // if navigating directly between card pages.
    content = <CardPrintings key={cardId} data={data} cardId={cardId} />;
  }

  return (
    <>
      <GoToCardSearchBar />
      {content}
    </>
  );
}