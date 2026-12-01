import { CONDITIONS, makeEmptyConditionCounts, sumConditionCounts, sumConditionCountsAtLeast } from "../definitions/conditions";
import type { Condition, ConditionCounts } from "../definitions/conditions";
import type { EntryGroup } from "./entryGroups";
import { getListEntries, getListGroups, useLiveLists } from "./lists";
import type { ListsState } from "./lists";
import { getEntryKey, getOwnedCopiesOrThrow, OWNED_LIST_ID } from "../indexedDb/listsDb";
import type { ListEntryRecord } from "../indexedDb/listsDb";

// A demand is what one non-Owned list asks for. A plain entry (one that is in no live group) is a demand with one
// acceptable printing and edition; a group (see entryGroups.ts) is a demand with several, any one of which will
// do. A demand also has the minimum condition of its list: only copies at least that good count toward it. Supply is
// the copies on the Owned list of each printing and edition, by condition. A solver turns all the demands plus the
// supply into a satisfaction for every demand. Version 1, below, is a simple rule; a smarter one replaces it by
// changing which solver getDemandSatisfaction runs, and nothing else.

// How much of a demand is covered by what is owned.
export type SatisfactionLevel = "none" | "partial" | "complete";

export interface Demand {
  // Unique among all demands.
  key: string;
  listId: string;
  // The worst condition that still satisfies the demand: the minimum condition of its list.
  minimumCondition: Condition;
  // The acceptable entries, all on listId, in the order of the group's members. Never empty: a plain entry's demand has
  // just that entry.
  options: readonly ListEntryRecord[];
}

export interface DemandSatisfaction {
  level: SatisfactionLevel;
  // The key (see getEntryKey) of the option that carries the demand, or null where nothing does (any level but
  // "complete").
  satisfiedBy: string | null;
  // For tooltips and labels, all about the option that is closest to covering the demand. ownedCount is how many
  // copies of it are owned that are good enough for the demand's list (at least its minimum condition). wishedCount is
  // how many lists other than Owned hold that option with this standard or a stricter one (this demand's list
  // included), which is how many of those copies they need between them. belowStandardCount is how many owned copies
  // of it are not good enough for the list.
  ownedCount: number;
  wishedCount: number;
  belowStandardCount: number;
}

// Works out the satisfaction of every demand, by demand key. Gets all the demands at once because a smarter solver
// is global: whether one demand can be covered may depend on every other list.
export type DemandSolver = (
  demands: readonly Demand[],
  ownedSupply: ReadonlyMap<string, ConditionCounts>,
) => ReadonlyMap<string, DemandSatisfaction>;

// Identifies the demand of a live group, in the same way getEntryKey identifies the demand of a plain entry. The two
// can't collide (the keys are arrays of different lengths).
export function getGroupDemandKey(group: EntryGroup): string {
  return JSON.stringify(["group", group.listId, group.groupId]);
}

// Identifies one edition of one printing, whichever list holds it: what the supply is counted in. (The card is left out
// because the printing already decides it.)
function getPrintingEditionKey(entry: ListEntryRecord): string {
  return JSON.stringify([entry.printingId, entry.edition]);
}

// The demands of every list other than Owned, in the order of the lists. Within a list, its live groups come first,
// then its plain entries. Entries of the Owned list are supply, never demands.
function makeDemands(listsState: ListsState): Demand[] {
  const demands: Demand[] = [];
  for (const list of listsState.activeLists) {
    if (list.id === OWNED_LIST_ID) {
      continue;
    }
    // Only Owned has no standard, so a list without one is a mistake.
    const minimumCondition = list.minimumCondition;
    if (minimumCondition === null) {
      throw new Error(`List ${list.id} has no minimum condition`);
    }
    const groups = getListGroups(listsState, list.id);
    const groupedEntryKeys = new Set(groups.flatMap((group) => group.members.map((member) => getEntryKey(member))));
    for (const group of groups) {
      demands.push({ key: getGroupDemandKey(group), listId: list.id, minimumCondition, options: group.members });
    }
    for (const entry of getListEntries(listsState, list.id)) {
      if (!groupedEntryKeys.has(getEntryKey(entry))) {
        demands.push({ key: getEntryKey(entry), listId: list.id, minimumCondition, options: [entry] });
      }
    }
  }
  return demands;
}

// How many copies of each edition of each printing are on the Owned list, in each condition, by getPrintingEditionKey.
// An edition that is not owned is not in it.
function makeOwnedSupply(listsState: ListsState): Map<string, ConditionCounts> {
  const supply = new Map<string, ConditionCounts>();
  for (const entry of getListEntries(listsState, OWNED_LIST_ID)) {
    supply.set(getPrintingEditionKey(entry), getOwnedCopiesOrThrow(entry));
  }
  return supply;
}

// --- Version 1 of the solver ---

const LEVEL_RANKS: Record<SatisfactionLevel, number> = { none: 0, partial: 1, complete: 2 };

// How well one option alone is covered for a demand with this minimum condition. `ownedCopies` are the copies owned of
// the option, by condition, and `demandCounts` is how many demands hold the option, by their minimum condition (this
// demand included; here the counts are of demands, not copies). Demands are served strictest standard first: each
// standard takes the copies at least that good that stricter standards have not used. A standard with enough copies
// for all its demands uses one for each, and one without enough uses all it has. What is left for this demand's own
// standard decides the level: nothing left is none, enough for every demand at this standard is complete (each can be
// given one), and anything in between is partial. `satisfiedBy` is the option itself when complete. With every demand
// at the same standard this is the rule the badges have always used.
function getOptionSatisfaction(
  option: ListEntryRecord,
  minimumCondition: Condition,
  ownedCopies: ConditionCounts,
  demandCounts: ConditionCounts,
): DemandSatisfaction {
  const stricterStandards = CONDITIONS.slice(0, CONDITIONS.indexOf(minimumCondition));
  let copiesUsedByStricterStandards = 0;
  for (const standard of stricterStandards) {
    const availableCopies = sumConditionCountsAtLeast(ownedCopies, standard) - copiesUsedByStricterStandards;
    copiesUsedByStricterStandards += Math.min(availableCopies, demandCounts[standard]);
  }

  const acceptableCopies = sumConditionCountsAtLeast(ownedCopies, minimumCondition);
  const availableCopies = acceptableCopies - copiesUsedByStricterStandards;
  let level: SatisfactionLevel;
  if (availableCopies === 0) {
    level = "none";
  } else if (availableCopies >= demandCounts[minimumCondition]) {
    level = "complete";
  } else {
    level = "partial";
  }
  return {
    level,
    satisfiedBy: level === "complete" ? getEntryKey(option) : null,
    ownedCount: acceptableCopies,
    wishedCount: sumConditionCountsAtLeast(demandCounts, minimumCondition),
    belowStandardCount: sumConditionCounts(ownedCopies) - acceptableCopies,
  };
}

// Whether `candidate` is closer to covering a demand than `current`: a higher level, or the same level with more copies
// acceptable to the list, or the same with more owned copies that are below its standard (so that a label about them
// is not lost to an option with none). On a tie the one that came first stays.
function isCloser(candidate: DemandSatisfaction, current: DemandSatisfaction): boolean {
  const rankDifference = LEVEL_RANKS[candidate.level] - LEVEL_RANKS[current.level];
  if (rankDifference !== 0) {
    return rankDifference > 0;
  }
  if (candidate.ownedCount !== current.ownedCount) {
    return candidate.ownedCount > current.ownedCount;
  }
  return candidate.belowStandardCount > current.belowStandardCount;
}

// Every option is judged on its own (see getOptionSatisfaction), by what is owned of it against how many demands want
// it, and a demand is as covered as its closest option. So a group is complete when some member is, partial when none
// is but some member is partly owned, and none otherwise. It never claims "complete" falsely, because an option with
// enough copies left for this demand's standard can be given to every demand that holds it at that standard, this
// demand's included. It can understate: it does not combine copies spread over several members, or shared between
// overlapping groups, and a standard whose demands are not all covered uses up every copy it can, which can leave a
// laxer standard with less than it could have.
const solveByOptionOwnership: DemandSolver = (demands, ownedSupply) => {
  // How many demands hold each edition of each printing as an option, by their minimum condition.
  const demandCountsByEdition = new Map<string, ConditionCounts>();
  for (const demand of demands) {
    for (const option of demand.options) {
      const key = getPrintingEditionKey(option);
      const demandCounts = demandCountsByEdition.get(key) ?? makeEmptyConditionCounts();
      demandCounts[demand.minimumCondition] += 1;
      demandCountsByEdition.set(key, demandCounts);
    }
  }

  const satisfactions = new Map<string, DemandSatisfaction>();
  for (const demand of demands) {
    // reduce without a starting value throws on an empty array, which a demand never has.
    const closest = demand.options
      .map((option) => {
        const key = getPrintingEditionKey(option);
        const demandCounts = demandCountsByEdition.get(key);
        if (demandCounts === undefined) {
          throw new Error(`No demand counts for ${key}, which is an option of demand ${demand.key}`);
        }
        const ownedCopies = ownedSupply.get(key) ?? makeEmptyConditionCounts();
        return getOptionSatisfaction(option, demand.minimumCondition, ownedCopies, demandCounts);
      })
      .reduce((current, candidate) => (isCloser(candidate, current) ? candidate : current));
    satisfactions.set(demand.key, closest);
  }
  return satisfactions;
};

// The solver in use. A smarter one replaces it here.
const solveDemands: DemandSolver = solveByOptionOwnership;

// Memory's lists state is replaced on every change, never changed in place, so a result belongs to the state object it
// was worked out from. Entries leave the map along with their state, once nothing refers to it any more.
const satisfactionsByState = new WeakMap<ListsState, ReadonlyMap<string, DemandSatisfaction>>();

// The satisfaction of every demand in this state, by demand key: getEntryKey for the plain entries and getGroupDemandKey
// for the live groups. Worked out once per state object.
export function getDemandSatisfaction(listsState: ListsState): ReadonlyMap<string, DemandSatisfaction> {
  const known = satisfactionsByState.get(listsState);
  if (known !== undefined) {
    return known;
  }
  const satisfactions = solveDemands(makeDemands(listsState), makeOwnedSupply(listsState));
  satisfactionsByState.set(listsState, satisfactions);
  return satisfactions;
}

// The satisfaction of every demand (see getDemandSatisfaction), re-rendering the component whenever the lists change.
export function useLiveDemandSatisfaction(): ReadonlyMap<string, DemandSatisfaction> {
  return getDemandSatisfaction(useLiveLists());
}