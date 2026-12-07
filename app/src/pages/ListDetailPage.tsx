import { useMemo, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { useParams } from "react-router-dom";
import { CollapseRaritiesButton } from "../components/lists/CollapseRaritiesButton";
import { EntryGroupContainer } from "../components/lists/EntryGroupContainer";
import { GroupTile } from "../components/tiles/GroupTile";
import { ListEntryTile } from "../components/tiles/ListEntryTile";
import { ListMeta } from "../components/lists/ListMeta";
import { ListSelectionBar } from "../components/lists/ListSelectionBar";
import type { ListSelection } from "../components/lists/ListSelectionBar";
import { isCollectionComplete } from "../components/tiles/OwnedBadge";
import { RegionToggles } from "../components/search/RegionToggles";
import { SearchBar } from "../components/search/SearchBar";
import { SelectButton } from "../components/lists/SelectButton";
import { getDemandSatisfaction, getGroupDemandKey } from "../data/lists/demandSatisfaction";
import type { DemandSatisfaction } from "../data/lists/demandSatisfaction";
import { editionLabel } from "../data/definitions/editions";
import type { EntryGroup } from "../data/lists/entryGroups";
import {
  buildFoundPrintingsById,
  compareRowsByName,
  compareRowsByReleaseDate,
  compareRowsBySetNumber,
  getRecordName,
  joinRecordsWithMasterData,
} from "../data/masterData/foundPrintings";
import type { RecordWithFoundPrinting } from "../data/masterData/foundPrintings";
import { canChangeLists, getListEntries, getListGroups, useLiveLists } from "../data/lists/lists";
import type { ListsState } from "../data/lists/lists";
import { getEntryKey, OWNED_LIST_ID } from "../data/lists/listsDb";
import type { ListEntryRecord } from "../data/lists/listsDb";
import { loadMasterData } from "../data/masterData/masterData";
import { printingName } from "../data/masterData/printings";
import { getRegions } from "../data/masterData/regions";
import { joinSearchTexts, matchesAllTokensInLowerText, splitQuery } from "../data/search/search";
import type { TileSelection } from "../components/tiles/tileSelection";
import type { MasterData } from "../data/definitions/types";
import { useLoadOnMount } from "../data/util/useLoadOnMount";

// A list entry prepared for filtering: the lowercase text the search filter matches against, and its satisfaction looked
// up once. The tile's badge and the "Unowned" filter both read the satisfaction, so neither repeats the lookup.
type ListTileEntry = {
  tile: RecordWithFoundPrinting<ListEntryRecord>;
  searchText: string;
  satisfaction: DemandSatisfaction | null;
  allRequiredCopiesOwned: boolean;
};

// One thing on the page: a plain entry, or a live group with its members. A plain entry has `group` null and its one
// tile entry; a group has its members' tile entries, in the order they are shown in. There is always at least one.
interface ListDisplayItem {
  group: EntryGroup | null;
  tileEntries: [ListTileEntry, ...ListTileEntry[]];
}

// How the page orders its entries.
type ListSortOrder = "name" | "date" | "number";

const SORT_OPTIONS: readonly { value: ListSortOrder; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "date", label: "Release date" },
  { value: "number", label: "Set number" },
];

const ROW_COMPARATORS: Record<ListSortOrder, typeof compareRowsByName> = {
  name: compareRowsByName,
  date: compareRowsByReleaseDate,
  number: compareRowsBySetNumber,
};

// The tile entries in the order the page shows them in, whatever order they came in. Returns a new array.
function sortTileEntries(tileEntries: readonly ListTileEntry[], sortOrder: ListSortOrder): ListTileEntry[] {
  const compareRows = ROW_COMPARATORS[sortOrder];
  return [...tileEntries].sort((a, b) => compareRows(a.tile, b.tile));
}

// What the owned badge on a list entry's tile shows, or null where the tile has no badge. There is no badge on:
// - the Owned list
// - a member within a group: the group is the demand, so its own tile carries the badge (see getGroupSatisfaction)
// Every other entry is a demand of its own, so it has a satisfaction, and a missing one is a mistake.
function getTileSatisfaction(
  satisfactions: ReadonlyMap<string, DemandSatisfaction>,
  liveGroupIds: ReadonlySet<string>,
  record: ListEntryRecord,
): DemandSatisfaction | null {
  if (record.listId === OWNED_LIST_ID) {
    return null;
  }
  if (record.groupId !== null && liveGroupIds.has(record.groupId)) {
    return null;
  }
  const satisfaction = satisfactions.get(getEntryKey(record));
  if (satisfaction === undefined) {
    throw new Error(`No satisfaction was worked out for entry "${getEntryKey(record)}" of list "${record.listId}"`);
  }
  return satisfaction;
}

// The text a tile's search filter matches against.
function getTileSearchText({ record, found }: RecordWithFoundPrinting<ListEntryRecord>): string {
  if (found === null) {
    // The tile shows the printing id in place of the name, so that is what the filter matches.
    return record.printingId.toLowerCase();
  }
  // Synthetic set numbers aren't shown on tiles, so they aren't searchable.
  const numberText = found.setcode.set_number_synthetic ? "" : found.setcode.set_number.toLowerCase();
  return joinSearchTexts(numberText, found.card.title.toLowerCase());
}

// Prepares every tile for filtering, keeping the order. Built once per change to lists, the list, or the data, not
// per keystroke.
function buildListTileEntries(
  tiles: readonly RecordWithFoundPrinting<ListEntryRecord>[],
  groups: readonly EntryGroup[],
  satisfactions: ReadonlyMap<string, DemandSatisfaction>,
): ListTileEntry[] {
  const liveGroupIds = new Set(groups.map((group) => group.groupId));
  return tiles.map((tile): ListTileEntry => {
    const satisfaction = getTileSatisfaction(satisfactions, liveGroupIds, tile.record);
    return {
      tile,
      searchText: getTileSearchText(tile),
      satisfaction,
      allRequiredCopiesOwned: isCollectionComplete(satisfaction),
    };
  });
}

// Turns the tile entries (in the order they are shown, whichever sort order that is) into what the page shows: plain entries and live groups. A group
// is placed where its first member is, and has its members in the order they come in. An entry whose group has no other
// member (a survivor) is not in a live group, so it is a plain entry.
function buildListDisplayItems(
  tileEntries: readonly ListTileEntry[],
  groups: readonly EntryGroup[],
): ListDisplayItem[] {
  const groupsById = new Map(groups.map((group): [string, EntryGroup] => [group.groupId, group]));
  const itemsByGroupId = new Map<string, ListDisplayItem>();
  const items: ListDisplayItem[] = [];
  for (const tileEntry of tileEntries) {
    const { groupId } = tileEntry.tile.record;
    const group = groupId === null ? undefined : groupsById.get(groupId);
    if (group === undefined) {
      items.push({ group: null, tileEntries: [tileEntry] });
      continue;
    }
    const groupItem = itemsByGroupId.get(group.groupId);
    if (groupItem === undefined) {
      const newItem: ListDisplayItem = { group, tileEntries: [tileEntry] };
      itemsByGroupId.set(group.groupId, newItem);
      items.push(newItem);
    } else {
      groupItem.tileEntries.push(tileEntry);
    }
  }
  return items;
}

// What tells an entry apart from the others on the page. Its list is the page's, so the rest of its key is enough.
function getTileKey(record: ListEntryRecord): string {
  return `${record.cardId}-${record.printingId}-${record.edition}`;
}

// The title of a group: its first member's name and how many more there are, like "Dark Magician +2". No +# suffix if
// all entries share the same name.
function getGroupTitle(tileEntries: readonly [ListTileEntry, ...ListTileEntry[]]): string {
  const [first] = tileEntries;
  const firstName = getRecordName(first.tile);
  if (tileEntries.every((entry) => getRecordName(entry.tile) === firstName)) {
    return firstName;
  } else{
    return `${firstName} +${tileEntries.length - 1}`;
  }
}

// What the header of an open group says covers it: the member that carries it (satisfiedBy, see DemandSatisfaction), by
// name, printing and edition, or null where nothing carries the group.
function getSatisfiedByDescription(
  tileEntries: readonly [ListTileEntry, ...ListTileEntry[]],
  satisfiedBy: string | null,
): string | null {
  if (satisfiedBy === null) {
    return null;
  }
  const carrier = tileEntries.find(({ tile }) => getEntryKey(tile.record) === satisfiedBy);
  if (carrier === undefined) {
    throw new Error(`A group is satisfied by "${satisfiedBy}", which is not one of its members`);
  }
  const { record, found } = carrier.tile;
  const edition = editionLabel(record.edition);
  if (found === null) {
    return `${record.printingId} (${edition})`;
  }
  return `${found.card.title}, ${printingName(found.printing, found.setcode.printings)} (${edition})`;
}

function getGroupSatisfaction(
  satisfactions: ReadonlyMap<string, DemandSatisfaction>,
  group: EntryGroup,
): DemandSatisfaction {
  const satisfaction = satisfactions.get(getGroupDemandKey(group));
  if (satisfaction === undefined) {
    throw new Error(`No satisfaction was worked out for group "${group.groupId}" of list "${group.listId}"`);
  }
  return satisfaction;
}

// What is selected now, sorted by kind. It is worked out from everything on the list, not only from what the filters
// show, so entries picked under one search stay picked under the next, and an entry that is gone or has changed
// groups is counted as what it is now.
function getListSelection(
  items: readonly ListDisplayItem[],
  selectedEntryKeys: ReadonlySet<string>,
  selectedGroupIds: ReadonlySet<string>,
): ListSelection {
  const selection: ListSelection = { plainEntries: [], memberEntries: [], groups: [] };
  for (const item of items) {
    const selectedEntries = item.group === null ? selection.plainEntries : selection.memberEntries;
    for (const { tile } of item.tileEntries) {
      if (selectedEntryKeys.has(getTileKey(tile.record))) {
        selectedEntries.push(tile.record);
      }
    }
    if (item.group !== null && selectedGroupIds.has(item.group.groupId)) {
      selection.groups.push(item.group);
    }
  }
  return selection;
}

// A copy of the set with the value taken out if it was in, or put in if it wasn't.
function toggledSet(set: ReadonlySet<string>, value: string): Set<string> {
  const toggled = new Set(set);
  if (toggled.has(value)) {
    toggled.delete(value);
  } else {
    toggled.add(value);
  }
  return toggled;
}

// The entries of a list as tiles, under a filter bar, the region toggles (which show only where the list has more than
// one region) and a toolbar with the sort order and, where it applies, the ownership toggle, the button that collapses rarities and the
// button that opens or folds up every group (both work on the whole list, not only on what the filters show), and a
// floating button that starts select mode (on every list, Owned included: select
// mode is where entries are grouped and removed; while in it the selection bar is shown instead, with its own button to
// leave it). A group is one tile that opens, in place, into a container around the tiles of its members. In select mode every
// group is open and can't be folded up, so what is picked is always picked in containers and member tiles; when select
// mode ends, all groups are folded up again. The filter text, the sort order, the switched-off regions, the toggle,
// which groups are open and the selection are plain state of this component (not in the address bar); the caller keys
// this component by list so they start out cleared again when another list is opened. An entry shows when it passes
// the search and the region filter, and the "Unowned" switch. A group shows, with all its members, when any of them
// passes the search and the region filter, and, with the "Unowned" switch on, unless what is owned covers it
// completely. The sort order places a group where its *first* member comes in that order.
function ListContents({
  listId,
  entries,
  groups,
  data,
  listsState,
  changesDisabled,
}: {
  listId: string;
  entries: readonly ListEntryRecord[];
  groups: readonly EntryGroup[];
  data: MasterData;
  listsState: ListsState;
  changesDisabled: boolean;
}) {
  const [query, setQuery] = useState("");
  const [unownedOnly, setUnownedOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState<ListSortOrder>("name");
  const [disabledRegions, setDisabledRegions] = useState<Set<string>>(() => new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [selectedEntryKeys, setSelectedEntryKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [selectedGroupIds, setSelectedGroupIds] = useState<ReadonlySet<string>>(() => new Set());
  const [expandedGroupIds, setExpandedGroupIds] = useState<ReadonlySet<string>>(() => new Set());
  const tokens = useMemo(() => splitQuery(query), [query]);

  // Worked out once per change to lists (see getDemandSatisfaction), so this is a lookup, not a calculation, and the same
  // map comes back until lists change.
  const satisfactions = getDemandSatisfaction(listsState);

  // Built once per data load, not per change to the list.
  const foundPrintingsById = useMemo(() => buildFoundPrintingsById(data), [data]);
  const tiles = useMemo(
    () => joinRecordsWithMasterData(entries, foundPrintingsById),
    [entries, foundPrintingsById],
  );
  const tileEntries = useMemo(
    () => buildListTileEntries(tiles, groups, satisfactions),
    [tiles, groups, satisfactions],
  );
  const sortedTileEntries = useMemo(() => sortTileEntries(tileEntries, sortOrder), [tileEntries, sortOrder]);
  const displayItems = useMemo(() => buildListDisplayItems(sortedTileEntries, groups), [sortedTileEntries, groups]);

  // The regions of every entry on the list (not only the shown ones, so a switched-off region keeps its button).
  const regions = useMemo(
    () => getRegions(tiles.flatMap(({ found }) => (found === null ? [] : [found.set]))),
    [tiles],
  );

  if (tiles.length === 0) {
    return <p className="muted">Nothing on this list yet.</p>;
  }

  // Groups only exist on the other lists: Owned holds real copies, so "any of these" makes no sense there.
  const isOwnedList = listId === OWNED_LIST_ID;

  function matchesSearch({ searchText }: ListTileEntry): boolean {
    return matchesAllTokensInLowerText(searchText, tokens);
  }

  function matchesRegion({ tile }: ListTileEntry): boolean {
    // An entry the master data doesn't know has no region to switch off, so it always shows (and can still be removed).
    if (tile.found === null || regions.length < 2) {
      return true;
    }
    return !disabledRegions.has(tile.found.set.region);
  }

  function passesFilters(tileEntry: ListTileEntry): boolean {
    return matchesSearch(tileEntry) && matchesRegion(tileEntry);
  }

  // Keeps the order the items are already in. "Unowned" hides only the fully owned entries, and the groups that what is
  // owned covers completely, so unowned and partly owned ones stay.
  const visibleItems = displayItems.filter((item) => {
    if (item.group !== null) {
      const covered = getGroupSatisfaction(satisfactions, item.group).level === "complete";
      return !(unownedOnly && covered) && item.tileEntries.some(passesFilters);
    }
    const [tileEntry] = item.tileEntries;
    return !(unownedOnly && tileEntry.allRequiredCopiesOwned) && passesFilters(tileEntry);
  });

  // Every group on the list, whether the filters show it or not.
  const allGroupIds = displayItems.flatMap((item) => (item.group === null ? [] : [item.group.groupId]));
  const allGroupsExpanded = allGroupIds.every((groupId) => expandedGroupIds.has(groupId));

  function clearSelection() {
    setSelectedEntryKeys(new Set());
    setSelectedGroupIds(new Set());
  }

  function handleExitSelectMode() {
    // What was picked is let go of when select mode ends, and the groups that select mode opened are folded up again.
    clearSelection();
    setExpandedGroupIds(new Set());
    setSelectMode(false);
  }

  // How a tile is picked in select mode, or null outside it.
  function getEntrySelection(record: ListEntryRecord): TileSelection | null {
    if (!selectMode) {
      return null;
    }
    const key = getTileKey(record);
    return {
      isSelected: selectedEntryKeys.has(key),
      onToggle: () => setSelectedEntryKeys((current) => toggledSet(current, key)),
    };
  }

  // How a group as a whole is picked in select mode, or null outside it.
  function getGroupSelection(groupId: string): TileSelection | null {
    if (!selectMode) {
      return null;
    }
    return {
      isSelected: selectedGroupIds.has(groupId),
      onToggle: () => setSelectedGroupIds((current) => toggledSet(current, groupId)),
    };
  }

  function renderTile(tileEntry: ListTileEntry): ReactNode {
    return (
      <li key={getTileKey(tileEntry.tile.record)}>
        <ListEntryTile
          listEntry={tileEntry.tile}
          satisfaction={tileEntry.satisfaction}
          selection={getEntrySelection(tileEntry.tile.record)}
        />
      </li>
    );
  }

  function handleSortOrderChange(event: ChangeEvent<HTMLSelectElement>) {
    const option = SORT_OPTIONS.find((candidate) => candidate.value === event.target.value);
    if (option === undefined) {
      throw new Error(`Unknown sort order "${event.target.value}"`);
    }
    setSortOrder(option.value);
  }

  function handleToggleRegion(region: string) {
    setDisabledRegions((current) => toggledSet(current, region));
  }

  function handleToggleGroupExpanded(groupId: string) {
    setExpandedGroupIds((current) => toggledSet(current, groupId));
  }

  // Opens exactly the groups that collapsing rarities made or added to, and folds up every other one, so the groups that
  // are open afterwards are the ones the operation handled.
  function handleReviewGroups(groupIds: readonly string[]) {
    setExpandedGroupIds(new Set(groupIds));
  }

  // Folds up every group if all of them are open. Otherwise opens all of them.
  function handleToggleAllGroupsExpanded() {
    setExpandedGroupIds(allGroupsExpanded ? new Set() : new Set(allGroupIds));
  }

  // A group is one tile, or, once opened (and always in select mode), the container with the tiles of all its members in
  // it.
  function renderGroup(group: EntryGroup, groupTileEntries: readonly [ListTileEntry, ...ListTileEntry[]]): ReactNode {
    const title = getGroupTitle(groupTileEntries);
    const satisfaction = getGroupSatisfaction(satisfactions, group);
    if (!selectMode && !expandedGroupIds.has(group.groupId)) {
      return (
        <li key={`group-${group.groupId}`}>
          <GroupTile
            title={title}
            tiles={groupTileEntries.map(({ tile }) => tile)}
            satisfaction={satisfaction}
            onExpand={() => handleToggleGroupExpanded(group.groupId)}
          />
        </li>
      );
    }
    return (
      <li key={`group-${group.groupId}`} className="entry-group-item">
        <EntryGroupContainer
          title={title}
          coveredBy={getSatisfiedByDescription(groupTileEntries, satisfaction.satisfiedBy)}
          selection={getGroupSelection(group.groupId)}
          onCollapse={() => handleToggleGroupExpanded(group.groupId)}
        >
          <ul className="tile-grid tile-grid-cards">{groupTileEntries.map(renderTile)}</ul>
        </EntryGroupContainer>
      </li>
    );
  }

  let results: ReactNode;
  if (visibleItems.length === 0) {
    results = <p className="muted">No entries on this list match these filters.</p>;
  } else {
    results = (
      <ul className="tile-grid tile-grid-cards">
        {visibleItems.map((item) => {
          if (item.group === null) {
            return renderTile(item.tileEntries[0]);
          }
          return renderGroup(item.group, item.tileEntries);
        })}
      </ul>
    );
  }

  // Only there where the list has a group. In select mode every group is forced open.
  let toggleAllGroupsButton: ReactNode = null;
  if (allGroupIds.length > 0 && !selectMode) {
    toggleAllGroupsButton = (
      <button
        type="button"
        className="action-button"
        title="Open or fold up every group on the list"
        onClick={handleToggleAllGroupsExpanded}
      >
        {allGroupsExpanded ? "Collapse all groups" : "Expand all groups"}
      </button>
    );
  }

  // The ownership toggle and the collapse rarities button only exist on the other lists, not on Owned.
  let ownershipFilter: ReactNode = null;
  let collapseRaritiesButton: ReactNode = null;
  if (!isOwnedList) {
    ownershipFilter = (
      <label
        className="ownership-filter"
        title="Unowned hides entries where you already own every wished copy, and groups that what you own covers"
      >
        <span>All</span>
        <input
          type="checkbox"
          role="switch"
          checked={unownedOnly}
          onChange={(event) => setUnownedOnly(event.target.checked)}
          aria-label="Hide fully owned entries"
        />
        <span>Unowned</span>
      </label>
    );
    collapseRaritiesButton = (
      <CollapseRaritiesButton
        listId={listId}
        entries={tiles}
        groups={groups}
        changesDisabled={changesDisabled}
        onReview={handleReviewGroups}
      />
    );
  }

  const listToolbar = (
    <div className="list-toolbar">
      {ownershipFilter}
      <label className="list-sort">
        <span>Sort by</span>
        <select className="select-input" value={sortOrder} onChange={handleSortOrderChange}>
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {collapseRaritiesButton}
      {toggleAllGroupsButton}
    </div>
  );

  // In select mode the selection bar is what leaves it, so the button is only there outside it.
  let selectButton: ReactNode = null;
  if (!selectMode) {
    selectButton = <SelectButton onClick={() => setSelectMode(true)} />;
  }

  let selectionBar: ReactNode = null;
  if (selectMode) {
    selectionBar = (
      <ListSelectionBar
        listId={listId}
        tiles={tiles}
        selection={getListSelection(displayItems, selectedEntryKeys, selectedGroupIds)}
        changesDisabled={changesDisabled}
        onSaved={clearSelection}
        onExitSelectMode={handleExitSelectMode}
      />
    );
  }

  return (
    <>
      <SearchBar value={query} onChange={setQuery} label="Filter list by name or set number" />
      <RegionToggles regions={regions} disabledRegions={disabledRegions} onToggle={handleToggleRegion} />
      {listToolbar}
      {selectionBar}
      {results}
      {selectButton}
    </>
  );
}

export function ListDetailPage() {
  const { listId } = useParams();
  const listsState = useLiveLists();
  const { data, error } = useLoadOnMount(loadMasterData);

  const list = listsState.activeLists.find((candidate) => candidate.id === listId);
  const changesDisabled = !canChangeLists(listsState);

  let content: ReactNode;
  if (error !== null) {
    content = <p>Couldn't load list contents: {error}</p>;
  } else if (data === null || listsState.status === "loading") {
    content = <p className="muted">Loading list…</p>;
  } else if (list === undefined) {
    // Also what shows when the list was deleted in another tab, or after a failed load (the banner says why).
    content = (
      <>
        <h1>List not found</h1>
        <p className="muted">No list matches this address.</p>
      </>
    );
  } else {
    const entries = getListEntries(listsState, list.id);
    const groups = getListGroups(listsState, list.id);
    content = (
      <>
        <h1>{list.name}</h1>
        <ListMeta list={list} entries={entries} groups={groups} />
        <ListContents
          key={list.id}
          listId={list.id}
          entries={entries}
          groups={groups}
          data={data}
          listsState={listsState}
          changesDisabled={changesDisabled}
        />
      </>
    );
  }

  return (
    <>
      {content}
    </>
  );
}
