// The condition a copy of a card is in, best first (i.e. order matters).
export const CONDITIONS = ["nm", "lp", "hp"] as const;
export type Condition = (typeof CONDITIONS)[number];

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