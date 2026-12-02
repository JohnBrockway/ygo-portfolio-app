import type { DemandSatisfaction, SatisfactionLevel } from "../data/lists/demandSatisfaction";
import { CheckIcon } from "./ActionIcons";

const OWNED_LABEL = "Owned";
const NOT_OWNED_LABEL = "Not owned";
const BELOW_STANDARD_LABEL = "Owned, but below this list's standard";

// The class names of each level: the base class is the ring every level has, and the other class changes how it is
// filled (see index.css).
const LEVEL_CLASS_NAMES: Record<SatisfactionLevel, string> = {
  none: "tile-owned",
  partial: "tile-owned tile-owned-partial",
  complete: "tile-owned tile-owned-complete",
};

// What to call a satisfaction. A level of none is "Not owned" unless copies are owned that are not good enough for the
// list, which are worth saying so about (they get no visual level of their own: the ring is the same as for nothing
// owned).
function getSatisfactionLabel(satisfaction: DemandSatisfaction): string {
  if (satisfaction.level === "complete") {
    return OWNED_LABEL;
  } else if (satisfaction.level === "partial") {
    return `${satisfaction.ownedCount} out of ${satisfaction.wishedCount} wished copies owned`;
  } else if (satisfaction.belowStandardCount > 0) {
    return BELOW_STANDARD_LABEL;
  } else {
    return NOT_OWNED_LABEL;
  }
}

// Whether the satisfaction is "complete". False for any other level, and for null (a tile that has no badge).
export function isCollectionComplete(satisfaction: DemandSatisfaction | null): boolean {
  return satisfaction !== null && satisfaction.level === "complete";
}

// The badge on the bottom-right corner of a tile on a list page: how much of what the tile's list wants is covered by
// what is owned, as the solver worked it out (see getDemandSatisfaction). The tile of a plain entry gets the satisfaction
// of its entry, and the tile of a group the satisfaction of the group. For a partly covered group the counts are those of
// the member that is closest to covered. The ring or disc itself is in the corner of the tile's image. A tile that has no
// badge has no satisfaction (null), and then nothing is shown.
export function OwnedBadge({ satisfaction }: { satisfaction: DemandSatisfaction | null }) {
  if (satisfaction === null) {
    return null;
  }
  const label = getSatisfactionLabel(satisfaction);
  return (
    <span className={LEVEL_CLASS_NAMES[satisfaction.level]} role="img" aria-label={label} title={label}>
      {satisfaction.level === "complete" ? <CheckIcon /> : null}
    </span>
  );
}