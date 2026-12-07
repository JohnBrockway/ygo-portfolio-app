import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import { PrintingTile } from "../components/tiles/PrintingTile";
import { SetMeta } from "../components/sets/SetMeta";
import { setNumberCollator } from "../data/util/collators";
import { indexBy } from "../data/util/groupingHelpers";
import {
  buildFoundPrintingsOfSetcode,
  warnSetcodeMissingCardOrSet,
} from "../data/masterData/foundPrintings";
import type { FoundPrinting } from "../data/masterData/foundPrintings";
import { loadMasterData } from "../data/masterData/masterData";
import type { MasterData } from "../data/definitions/types";
import { useLoadOnMount } from "../data/util/useLoadOnMount";

function SetPrintings({ data, setId }: { data: MasterData; setId: string | undefined }) {
  const set = data.sets.find((candidate) => candidate.set_id === setId);
  if (set === undefined) {
    return (
      <>
        <h1>Set not found</h1>
        <p className="muted">No set matches this address.</p>
      </>
    );
  }

  const cardsById = indexBy(data.cards, (card) => card.card_id);

  // Synthetic set numbers are never shown, but still keep the tiles in a sensible order.
  // A tile can't be shown without its card, so the printings of a setcode without one are dropped here.
  const foundPrintings = data.setcodes
    .filter((setcode) => setcode.set_id === set.set_id)
    .sort((a, b) => setNumberCollator.compare(a.set_number, b.set_number))
    .flatMap((setcode): FoundPrinting[] => {
      const card = cardsById.get(setcode.card_id);
      if (card === undefined) {
        warnSetcodeMissingCardOrSet(setcode);
        return [];
      }
      return buildFoundPrintingsOfSetcode(setcode, card, set);
    });

  let list: ReactNode;
  if (foundPrintings.length === 0) {
    list = <p className="muted">No printings in this set.</p>;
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
      <h1>{set.title}</h1>
      <SetMeta set={set} />
      {list}
    </>
  );
}

export function SetDetailPage() {
  const { setId } = useParams();
  const { data, error } = useLoadOnMount(loadMasterData);

  let content: ReactNode;
  if (error !== null) {
    content = <p>Couldn't load printings: {error}</p>;
  } else if (data === null) {
    content = <p className="muted">Loading printings…</p>;
  } else {
    content = <SetPrintings data={data} setId={setId} />;
  }

  return (
    <>
      {content}
    </>
  );
}
