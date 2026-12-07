import type { ReactNode } from "react";
import { ListMeta } from "../components/lists/ListMeta";
import { ListStandardSelect } from "../components/lists/ListStandardSelect";
import { NameForm } from "../components/common/NameForm";
import { SummaryRow } from "../components/common/SummaryRow";
import type { EntryGroup } from "../data/lists/entryGroups";
import {
  canChangeLists,
  createList,
  deleteList,
  getListEntries,
  getListGroups,
  renameList,
  useLiveLists,
} from "../data/lists/lists";
import type { ListEntryRecord, ListRecord } from "../data/indexedDb/listsDb";

function ListSummaryRow({
  list,
  entries,
  groups,
  changesDisabled,
}: {
  list: ListRecord;
  entries: readonly ListEntryRecord[];
  groups: readonly EntryGroup[];
  changesDisabled: boolean;
}) {
  // Only the lists of the user's own have a standard they can change.
  let standardSelect: ReactNode = null;
  if (!list.builtIn) {
    standardSelect = <ListStandardSelect list={list} disabled={changesDisabled} />;
  }

  return (
    <SummaryRow
      noun="list"
      name={list.name}
      meta={<ListMeta list={list} entries={entries} groups={groups} />}
      openTo={`/lists/${list.id}`}
      builtIn={list.builtIn}
      editable={!list.builtIn}
      changesDisabled={changesDisabled}
      deleteConsequence="Will not affect card status on any other list."
      extraControls={standardSelect}
      renameRecord={(name) => renameList(list.id, name)}
      deleteRecord={() => deleteList(list.id)}
    />
  );
}

function NewListForm({ disabled }: { disabled: boolean }) {
  return (
    <NameForm
      noun="list"
      initialName=""
      label="New list name"
      submitText="Create list"
      disabled={disabled}
      save={createList}
    />
  );
}

export function ListsPage() {
  const listsState = useLiveLists();
  const changesDisabled = !canChangeLists(listsState);

  let content: ReactNode;
  if (listsState.status === "loading") {
    content = <p className="muted">Loading lists…</p>;
  } else if (listsState.activeLists.length === 0) {
    // Only possible after a failed load (the built-in lists always exist otherwise); the banner says why.
    content = <p className="muted">No lists to show.</p>;
  } else {
    content = (
      <ul className="row-list">
        {listsState.activeLists.map((list) => (
          <li key={list.id}>
            <ListSummaryRow
              list={list}
              entries={getListEntries(listsState, list.id)}
              groups={getListGroups(listsState, list.id)}
              changesDisabled={changesDisabled}
            />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <h1>Lists</h1>
      <NewListForm disabled={changesDisabled} />
      {content}
    </>
  );
}
