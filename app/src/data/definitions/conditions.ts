// The condition a copy of a card is in, best first (i.e. order matters).
export const CONDITIONS = ["nm", "lp", "hp"] as const;
export type Condition = (typeof CONDITIONS)[number];

// How each condition is written on screen.
export const CONDITION_LABELS: Record<Condition, string> = { nm: "NM", lp: "LP", hp: "HP" };

// How many copies there are in each condition.
export type ConditionCounts = Record<Condition, number>;

// The condition a copy is added in, and the standard a list starts with.
export const DEFAULT_CONDITION: Condition = "nm";

export function makeEmptyConditionCounts(): ConditionCounts {
  return { nm: 0, lp: 0, hp: 0 };
}

export function sumConditionCounts(counts: ConditionCounts): number {
  return CONDITIONS.reduce((total, condition) => total + counts[condition], 0);
}

// Whether any copy is in a condition other than the one copies are added in (DEFAULT_CONDITION).
export function hasCopiesBesidesDefaultCondition(counts: ConditionCounts): boolean {
  return counts[DEFAULT_CONDITION] < sumConditionCounts(counts);
}

// The counts as text for chips and tags, best condition first, conditions without copies left out: "2 NM · 1 LP". It
// is "" when there are no copies at all.
export function formatConditionCounts(counts: ConditionCounts): string {
  return CONDITIONS.filter((condition) => counts[condition] > 0)
    .map((condition) => `${counts[condition]} ${CONDITION_LABELS[condition]}`)
    .join(" · ");
}

// Whether a copy in `condition` is at least as good as `minimum`.
export function isAtLeast(condition: Condition, minimum: Condition): boolean {
  return CONDITIONS.indexOf(condition) <= CONDITIONS.indexOf(minimum);
}

// The total of the counts of the conditions that are at least as good as `minimum`. For copies, these are the ones good
// enough for a list with that minimum condition.
export function sumConditionCountsAtLeast(counts: ConditionCounts, minimum: Condition): number {
  return CONDITIONS.filter((condition) => isAtLeast(condition, minimum)).reduce(
    (total, condition) => total + counts[condition],
    0,
  );
}