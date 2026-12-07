import { useCallback, useEffect, useState } from "react";
import { isStoragePersisted } from "../../data/storage/indexedDb";
import { clearLists } from "../../data/lists/lists";
import { loadListsFromDatabase } from "../../data/lists/listsDb";
import type { ListsData } from "../../data/lists/listsDb";
import { resetLastPulledAt } from "../../data/cloud/sync";

// Dev-only readout of the local lists database.
export function ListsDevPanel() {
  const [data, setData] = useState<ListsData | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [newData, newPersisted] = await Promise.all([loadListsFromDatabase(), isStoragePersisted()]);
      setData(newData);
      setPersisted(newPersisted);
      setError(null);
    } catch (caught) {
      setError(String(caught));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleClear() {
    if (!window.confirm("Delete all local lists and their entries?")) {
      return;
    }
    try {
      await clearLists();
      // Pulls only fetch what changed since the last one, which would skip everything just wiped.
      await resetLastPulledAt(["lists", "listEntries"]);
    } catch (caught) {
      setError(String(caught));
    }
    await refresh();
  }

  const entryCount = data === null ? 0 : data.entries.length;
  const dirtyEntryCount = data === null ? 0 : data.entries.filter((entry) => entry.dirty === 1).length;

  return (
    <section>
      <h2>Local lists (dev)</h2>
      {error !== null ? <p className="muted">Error: {error}</p> : null}
      {data !== null ? (
        <>
          <p className="muted">Persistent storage: {persisted ? "granted" : "not granted"}</p>
          <p className="muted">
            Entries: {entryCount} ({dirtyEntryCount} unsynced)
          </p>
          <ul className="bullet-list">
            {data.lists.map((list) => (
              <li key={list.id}>
                {list.name} ({list.id}
                {list.builtIn ? ", built in" : ""})
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <button type="button" className="action-button" onClick={handleClear}>
        Clear local lists
      </button>
    </section>
  );
}
