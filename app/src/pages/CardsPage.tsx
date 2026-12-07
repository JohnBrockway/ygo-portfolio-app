import { useMemo } from "react";
import type { ReactNode } from "react";
import { CardTile } from "../components/tiles/CardTile";
import { FilterBar } from "../components/search/FilterBar";
import { PrintingTile } from "../components/tiles/PrintingTile";
import { setNumberCollator, titleCollator } from "../data/util/collators";
import { getGames } from "../data/definitions/games";
import { indexBy } from "../data/util/groupingHelpers";
import { loadMasterData } from "../data/masterData/masterData";
import {
  buildFoundPrintingsOfSetcode,
  warnSetcodeMissingCardOrSet,
} from "../data/masterData/foundPrintings";
import type { FoundPrinting } from "../data/masterData/foundPrintings";
import { getCardIdsWithUnverifiedPrintings, getShownSetNumber } from "../data/masterData/printings";
import { getRegions } from "../data/masterData/regions";
import { joinSearchTexts, matchesAllTokensInLowerText, matchesSetNumberAndTitle, splitQuery } from "../data/search/search";
import type { Card, CardSet, MasterData, SetCode } from "../data/definitions/types";
import { useFilterParams } from "../data/search/useFilterParams";
import { useLoadOnMount } from "../data/util/useLoadOnMount";
import { CARD_SEARCH_LABEL } from "../data/search/cardSearchLabel";

// A setcode prepared for searching, with the card and set it belongs to (needed for the filters, and to build the
// found printings of its tiles). It always has at least one printing.
// searchText is the set number and the card title joined (lowercase), numberText is the set number alone.
type SearchableSetCode = {
  setcode: SetCode;
  card: Card;
  set: CardSet;
  numberText: string;
  searchText: string;
};

// Keeps the DOM small; the heading shows the full match count. It counts tiles: card tiles plus printing tiles.
const MAX_RESULTS = 50;

// Callers pass a non-empty token list and cards already sorted by title.
function findCardMatches(sortedCards: Card[], tokens: string[]): Card[] {
  const firstToken = tokens[0];

  // Titles that start with the first token come first. Both groups keep the
  // input's alphabetical order, so no sorting is needed here.
  const prefixMatches: Card[] = [];
  const otherMatches: Card[] = [];
  for (const card of sortedCards) {
    const lowerTitle = card.title.toLowerCase();
    if (!matchesAllTokensInLowerText(lowerTitle, tokens)) {
      continue;
    }
    if (lowerTitle.startsWith(firstToken)) {
      prefixMatches.push(card);
    } else {
      otherMatches.push(card);
    }
  }
  return prefixMatches.concat(otherMatches);
}

// Everything the setcode search needs, built once per data load. Synthetic set numbers aren't searchable. A setcode
// whose card or set is missing from the data (logged), or that has no printings, has no tile to show, so it's left out.
function buildSearchableSetcodes(
  setcodes: SetCode[],
  cardsById: Map<string, Card>,
  setsById: Map<string, CardSet>,
): SearchableSetCode[] {
  // Build a map so we don't need to re-lowercase every printing after seeing a card once
  const lowerTitlesByCardId = new Map<string, string>();

  const sortedSetcodes = setcodes
    .filter((setcode) => getShownSetNumber(setcode) !== null)
    .sort((a, b) => setNumberCollator.compare(a.set_number, b.set_number));

  return sortedSetcodes.flatMap((setcode): SearchableSetCode[] => {
    const card = cardsById.get(setcode.card_id);
    const set = setsById.get(setcode.set_id);
    if (card === undefined || set === undefined) {
      warnSetcodeMissingCardOrSet(setcode);
      return [];
    }
    if (setcode.printings.length === 0) {
      return [];
    }
    let titleText = lowerTitlesByCardId.get(card.card_id);
    if (titleText === undefined) {
      titleText = card.title.toLowerCase();
      lowerTitlesByCardId.set(card.card_id, titleText);
    }
    const numberText = setcode.set_number.toLowerCase();
    return [{ setcode, card, set, numberText, searchText: joinSearchTexts(numberText, titleText) }];
  });
}

// Callers pass a non-empty token list and entries already sorted by set number.
function findSetcodeMatches(sortedEntries: SearchableSetCode[], tokens: string[]): SearchableSetCode[] {
  const matches: SearchableSetCode[] = [];
  for (const entry of sortedEntries) {
    if (matchesSetNumberAndTitle(entry.numberText, entry.searchText, tokens)) {
      matches.push(entry);
    }
  }
  return matches;
}

// How many printing tiles the setcode matches make in all (one per printing of each setcode).
function countPrintings(matches: SearchableSetCode[]): number {
  let count = 0;
  for (const { setcode } of matches) {
    count += setcode.printings.length;
  }
  return count;
}

// The found printings of the setcode matches, in order (set number, then the setcode's own printing order), up to
// the limit. Only as many setcodes as needed are expanded, not every match.
function buildShownFoundPrintings(matches: SearchableSetCode[], limit: number): FoundPrinting[] {
  const shown: FoundPrinting[] = [];
  for (const { setcode, card, set } of matches) {
    if (shown.length >= limit) {
      break;
    }
    shown.push(...buildFoundPrintingsOfSetcode(setcode, card, set));
  }
  return shown.slice(0, limit);
}

// The regions each card has printings in, across all its setcodes. Built once per data load.
function buildRegionsByCardId(
  setcodes: SetCode[],
  setsById: Map<string, CardSet>,
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const setcode of setcodes) {
    const set = setsById.get(setcode.set_id);
    if (set === undefined) {
      continue;
    }
    let cardRegions = map.get(setcode.card_id);
    if (cardRegions === undefined) {
      cardRegions = new Set<string>();
      map.set(setcode.card_id, cardRegions);
    }
    cardRegions.add(set.region);
  }
  return map;
}

// How many printings (rarities and so on) each card has across all its setcodes. Built once per data load.
function buildPrintingCountsByCardId(setcodes: SetCode[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const setcode of setcodes) {
    const count = map.get(setcode.card_id) ?? 0;
    map.set(setcode.card_id, count + setcode.printings.length);
  }
  return map;
}

function hasEnabledRegion(cardRegions: Set<string> | undefined, disabledRegions: Set<string>): boolean {
  if (cardRegions === undefined) {
    return false;
  }
  for (const region of cardRegions) {
    if (!disabledRegions.has(region)) {
      return true;
    }
  }
  return false;
}

function ResultsSection({ total, children }: { total: number; children: ReactNode }) {
  return (
    <section>
      <h2>Results ({total})</h2>
      {total > MAX_RESULTS ? (
        <p className="muted">Showing the first {MAX_RESULTS}. Type more to narrow the results.</p>
      ) : null}
      {children}
    </section>
  );
}

function CardSearch({ data }: { data: MasterData }) {
  const filters = useFilterParams();
  const { query, disabledGames, disabledRegions } = filters;
  const tokens = useMemo(() => splitQuery(query), [query]);

  const cardsById = useMemo(() => indexBy(data.cards, (card) => card.card_id), [data]);
  const setsById = useMemo(() => indexBy(data.sets, (set) => set.set_id), [data]);

  // Sorted once per data load, not per keystroke. Copies, so the shared master data isn't reordered.
  const sortedCards = useMemo(
    () => [...data.cards].sort((a, b) => titleCollator.compare(a.title, b.title)),
    [data]
  );

  // Built once per data load, not per keystroke.
  const searchableSetcodes = useMemo(
    () => buildSearchableSetcodes(data.setcodes, cardsById, setsById),
    [data, cardsById, setsById]
  );

  // Regions and games come from the full unfiltered data, so toggling one off never removes its button.
  const regions = useMemo(() => getRegions(data.sets), [data]);
  const games = useMemo(() => getGames(data.cards), [data]);
  const regionsByCardId = useMemo(() => buildRegionsByCardId(data.setcodes, setsById), [data, setsById]);
  const printingCountsByCardId = useMemo(() => buildPrintingCountsByCardId(data.setcodes), [data]);
  const cardIdsWithUnverifiedPrintings = useMemo(
    () => getCardIdsWithUnverifiedPrintings(data.setcodes),
    [data]
  );

  const cardMatches = useMemo(() => {
    if (tokens.length === 0) {
      return [];
    }
    let matches = findCardMatches(sortedCards, tokens);
    if (disabledGames.size > 0) {
      matches = matches.filter((card) => !disabledGames.has(card.game));
    }
    if (disabledRegions.size > 0) {
      matches = matches.filter((card) => hasEnabledRegion(regionsByCardId.get(card.card_id), disabledRegions));
    }
    return matches;
  }, [sortedCards, tokens, disabledRegions, disabledGames, regionsByCardId]);

  const setcodeMatches = useMemo(() => {
    if (tokens.length === 0) {
      return [];
    }
    let matches = findSetcodeMatches(searchableSetcodes, tokens);
    if (disabledGames.size > 0) {
      // A setcode belongs to its card's game, so it hides along with the card.
      matches = matches.filter(({ card }) => !disabledGames.has(card.game));
    }
    if (disabledRegions.size > 0) {
      matches = matches.filter(({ set }) => !disabledRegions.has(set.region));
    }
    return matches;
  }, [searchableSetcodes, tokens, disabledRegions, disabledGames]);

  const printingMatchCount = useMemo(() => countPrintings(setcodeMatches), [setcodeMatches]);

  let results: ReactNode;
  if (games.length > 0 && games.every((game) => disabledGames.has(game))) {
    results = <p className="muted">No games selected.</p>;
  } else if (regions.length > 0 && regions.every((region) => disabledRegions.has(region))) {
    results = <p className="muted">No regions selected.</p>;
  } else if (tokens.length === 0) {
    // TODO show random sample cards when no query entered
    results = null;
  } else if (cardMatches.length === 0 && setcodeMatches.length === 0) {
    results = <p className="muted">No cards or printings match “{query.trim()}”.</p>;
  } else {
    const shownCards = cardMatches.slice(0, MAX_RESULTS);
    const shownFoundPrintings = buildShownFoundPrintings(setcodeMatches, MAX_RESULTS - shownCards.length);
    results = (
      <ResultsSection total={cardMatches.length + printingMatchCount}>
        <ul className="tile-grid tile-grid-cards">
          {shownCards.map((card) => (
            <li key={`card-${card.card_id}`}>
              <CardTile
                card={card}
                printingCount={printingCountsByCardId.get(card.card_id) ?? 0}
                hasUnverifiedPrinting={cardIdsWithUnverifiedPrintings.has(card.card_id)}
              />
            </li>
          ))}
          {shownFoundPrintings.map((found) => (
            <li key={`printing-${found.printing.printing_id}`}>
              <PrintingTile found={found} />
            </li>
          ))}
        </ul>
      </ResultsSection>
    );
  }

  return (
    <>
      <FilterBar filters={filters} searchLabel={CARD_SEARCH_LABEL} games={games} regions={regions} />
      {results}
    </>
  );
}

export function CardsPage() {
  const { data, error } = useLoadOnMount(loadMasterData);

  let content: ReactNode;
  if (error !== null) {
    content = <p>Couldn't load cards: {error}</p>;
  } else if (data === null) {
    content = <p className="muted">Loading cards…</p>;
  } else {
    content = <CardSearch data={data} />;
  }

  return (
    <>
      <h1>Cards</h1>
      {content}
    </>
  );
}
