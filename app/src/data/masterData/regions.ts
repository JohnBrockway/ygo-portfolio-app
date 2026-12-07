import type { CardSet } from "../definitions/types";
import { uniqueSorted } from "../util/groupingHelpers";

// Every region that appears in the list, in a stable order.
export function getRegions(sets: CardSet[]): string[] {
  return uniqueSorted(sets.map((set) => set.region));
}
