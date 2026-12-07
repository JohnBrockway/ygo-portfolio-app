import { Fragment, useState } from "react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { RegionTag } from "../components/common/RegionTag";
import { EditionCells } from "../components/marking/EditionCells";
import { PrintingArt } from "../components/editMode/PrintingArt";
import { PrintingEditor } from "../components/editMode/PrintingEditor";
import { isEditModeOn } from "../data/editMode/editMode";
import { getAvailableImages } from "../data/masterData/images";
import { loadMasterData } from "../data/masterData/masterData";
import { draftKey, updateDrafts, useDrafts, withDraft, withoutDraft } from "../data/editMode/overrideDrafts";
import type { OverrideDraft } from "../data/editMode/overrideDrafts";
import { getShownSetNumber, printingName } from "../data/masterData/printings";
import type { Edition, MasterData } from "../data/definitions/types";
import { useLoadOnMount } from "../data/util/useLoadOnMount";
import { createPendingPrinting, getWorkingPrintings } from "../data/editMode/workingPrintings";
import type { WorkingPrinting } from "../data/editMode/workingPrintings";

// The tag on a printing's panel: what edit mode's drafts have done to it, or else whether it is verified.
function getStatusTagText(printing: WorkingPrinting): string | null {
  if (printing.draft_kind === "added" || printing.draft_kind === "pending") {
    return "New version";
  }
  if (printing.draft_kind === "changed") {
    return "Draft";
  }
  if (printing.verified) {
    return "Verified";
  }
  return null;
}

function PrintingDetail({ data, setcodeId }: { data: MasterData; setcodeId: string | undefined }) {
  // Edit mode's changes that haven't been exported yet. They only show while edit mode is on.
  const drafts = useDrafts();
  // Printings just added that are waiting for an artwork. Not saved anywhere, so leaving the page drops them.
  const [pendingPrintings, setPendingPrintings] = useState<WorkingPrinting[]>([]);

  const setcode = data.setcodes.find((candidate) => candidate.setcode_id === setcodeId);
  if (setcode === undefined) {
    return (
      <>
        <h1>Printing not found</h1>
        <p className="muted">No printing matches this address.</p>
      </>
    );
  }

  // Either record can be missing in the data; fall back to ids instead of breaking the page.
  const card = data.cards.find((candidate) => candidate.card_id === setcode.card_id);
  const set = data.sets.find((candidate) => candidate.set_id === setcode.set_id);
  const cardTitle = card === undefined ? setcode.card_id : card.title;
  const setTitle = set === undefined ? setcode.set_id : set.title;
  const editions: Edition[] = set === undefined ? [] : set.editions;
  const editMode = isEditModeOn();

  // Each printing as it currently stands (in edit mode, with its draft applied, added printings included).
  const printings = getWorkingPrintings(setcode.printings, setcode.setcode_id, drafts, pendingPrintings, editMode);

  const handleDraftChange = (printing: WorkingPrinting, draft: OverrideDraft | null) => {
    const key = draftKey(setcode.setcode_id, printing.rarity, printing.variant);
    updateDrafts((current) => (draft === null ? withoutDraft(current, key) : withDraft(current, key, draft)));

    // A pending printing stops being pending once it has an artwork (so a draft), or is cancelled.
    setPendingPrintings(
      pendingPrintings.filter((pending) => pending.rarity !== printing.rarity || pending.variant !== printing.variant),
    );
  };

  const handleAddVersion = (rarity: string) => {
    const variants = printings.filter((other) => other.rarity === rarity).map((other) => other.variant);
    setPendingPrintings([...pendingPrintings, createPendingPrinting(rarity, Math.max(...variants) + 1)]);
  };

  const regionTag: ReactNode = set === undefined ? null : <RegionTag region={set.region} />;
  const shownSetNumber = getShownSetNumber(setcode);
  const setNumberText: ReactNode = shownSetNumber === null ? null : <span>{shownSetNumber}</span>;
  const editModeTag: ReactNode = editMode ? <span className="tag">Edit mode</span> : null;

  // Edit mode's panels hold the artwork picker, so they get wider columns.
  let gridClass = "panel-grid";
  if (editMode) {
    gridClass = "panel-grid panel-grid-edit";
  }

  return (
    <>
      <h1>
        {card === undefined ? (
          cardTitle
        ) : (
          <Link to={`/cards/${card.card_id}`}>
            {cardTitle}
          </Link>
        )}
      </h1>
      <p>
        {set === undefined ? (
          setTitle
        ) : (
          <Link to={`/sets/${set.set_id}`}>
            {setTitle}
          </Link>
        )}
      </p>
      <div className="row-meta">
        {regionTag}
        {setNumberText}
        {editModeTag}
      </div>
      <div className={gridClass}>
        {printings.map((printing, index) => {
          const statusTagText = getStatusTagText(printing);

          let art: ReactNode = null;
          if (card !== undefined) {
            if (editMode) {
              art = (
                <PrintingEditor
                  card={card}
                  setcodeId={setcode.setcode_id}
                  printing={printing}
                  onDraftChange={(draft) => handleDraftChange(printing, draft)}
                />
              );
            } else {
              art = <PrintingArt card={card} printing={printing} />;
            }
          }

          // After the last printing of each rarity, edit mode offers to add another version of it
          // (one at a time: not while a version of that rarity is still waiting for its artwork).
          const nextPrinting = printings[index + 1];
          const isLastOfRarity = nextPrinting === undefined || nextPrinting.rarity !== printing.rarity;
          const hasPendingOfRarity = printings.some(
            (other) => other.draft_kind === "pending" && other.rarity === printing.rarity,
          );
          const canAddVersion =
            card !== undefined &&
            editMode &&
            isLastOfRarity &&
            !hasPendingOfRarity &&
            getAvailableImages(card).length > 0;

          let addVersion: ReactNode = null;
          if (canAddVersion) {
            addVersion = (
              <button type="button" className="panel panel-add" onClick={() => handleAddVersion(printing.rarity)}>
                Add another {printing.rarity} version
              </button>
            );
          }

          // Only printings the build has given an id can be marked. Versions that only exist as drafts can't.
          const editionCells =
            printing.printing_id === null ? (
              <p className="muted">Can't be marked until it has been exported and built into the data.</p>
            ) : (
              <EditionCells editions={editions} cardId={setcode.card_id} printingId={printing.printing_id} />
            );

          return (
            <Fragment key={draftKey(setcode.setcode_id, printing.rarity, printing.variant)}>
              <section className="panel">
                <h2 className="panel-title">{printingName(printing, printings)}</h2>
                {statusTagText === null ? null : (
                  <div className="row-meta">
                    <span className="tag">{statusTagText}</span>
                  </div>
                )}
                {art}
                <div className="panel-editions">{editionCells}</div>
              </section>
              {addVersion}
            </Fragment>
          );
        })}
      </div>
    </>
  );
}

export function PrintingPage() {
  const { setcodeId } = useParams();
  const { data, error } = useLoadOnMount(loadMasterData);

  let content: ReactNode;
  if (error !== null) {
    content = <p>Couldn't load printing: {error}</p>;
  } else if (data === null) {
    content = <p className="muted">Loading printing…</p>;
  } else {
    // key makes this unique per printing page, otherwise React would reuse the component (and its pending
    // printings) if navigating directly between printing pages.
    content = <PrintingDetail key={setcodeId} data={data} setcodeId={setcodeId} />;
  }

  return (
    <>
      {content}
    </>
  );
}
