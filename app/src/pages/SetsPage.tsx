import { useMemo } from "react";
import type { ReactNode } from "react";
import { FilterBar } from "../components/search/FilterBar";
import { SetTile } from "../components/sets/SetTile";
import { getSetGames } from "../data/definitions/games";
import { loadSets } from "../data/masterData/masterData";
import { getRegions } from "../data/masterData/regions";
import { matchesAllTokensInLowerText, splitQuery } from "../data/search/search";
import { useFilterParams } from "../data/search/useFilterParams";
import { useLoadOnMount } from "../data/util/useLoadOnMount";

export function SetsPage() {
  const { data: sets, error } = useLoadOnMount(loadSets);
  const filters = useFilterParams();
  const { query, disabledGames, disabledRegions } = filters;

  const tokens = useMemo(() => splitQuery(query), [query]);

  // Games and regions come from the full unfiltered list, so toggling one off never removes its button.
  const games = useMemo(() => (sets === null ? [] : getSetGames(sets)), [sets]);
  const regions = useMemo(() => (sets === null ? [] : getRegions(sets)), [sets]);

  const visibleSets = useMemo(() => {
    if (sets === null) {
      return [];
    }
    return sets.filter(
      (set) =>
        // A set spanning several games stays visible while any one of them is on.
        set.games.some((game) => !disabledGames.has(game)) &&
        !disabledRegions.has(set.region) &&
        matchesAllTokensInLowerText(set.title.toLowerCase(), tokens),
    );
  }, [sets, tokens, disabledGames, disabledRegions]);

  let content: ReactNode;
  if (error !== null) {
    content = <p>Couldn't load sets: {error}</p>;
  } else if (sets === null) {
    content = <p className="muted">Loading sets…</p>;
  } else if (sets.length === 0) {
    content = <p className="muted">No sets found.</p>;
  } else if (games.length > 0 && games.every((game) => disabledGames.has(game))) {
    content = <p className="muted">No games selected.</p>;
  } else if (regions.length > 0 && regions.every((region) => disabledRegions.has(region))) {
    content = <p className="muted">No regions selected.</p>;
  } else if (visibleSets.length === 0) {
    content = <p className="muted">No sets match “{query.trim()}”.</p>;
  } else {
    content = (
      <ul className="tile-grid">
        {visibleSets.map((set) => (
          <li key={set.set_id}>
            <SetTile set={set} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <h1>Sets</h1>
      <FilterBar filters={filters} searchLabel="Filter sets by title" games={games} regions={regions} />
      {content}
    </>
  );
}
