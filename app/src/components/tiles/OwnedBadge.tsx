import type { DemandSatisfaction } from "../../data/lists/demandSatisfaction";
import { CheckIcon, ChevronDownIcon } from "../common/ActionIcons";

const OWNED_LABEL = "Owned";
const NOT_OWNED_LABEL = "Not owned";
const BELOW_STANDARD_LABEL = "Owned, but below this list's standard";

// What a satisfaction looks like to the user: the levels of the solver (see SatisfactionLevel), except that a level of
// none is split in two. Nothing counting toward the demand is "none" if no copies are owned, but "belowStandard" if
// copies are owned that are not good enough for the list (a partly covered demand is "partial", whatever its other
// copies are).
type OwnershipState = "none" | "partial" | "belowStandard" | "complete";

function getOwnershipState(satisfaction: DemandSatisfaction): OwnershipState {
  if (satisfaction.level === "none" && satisfaction.belowStandardCount > 0) {
    return "belowStandard";
  }
  return satisfaction.level;
}

// What to call each state, for the tooltip and the aria-label. Partial is the only one that depends on the counts.
const STATE_LABELS: Record<OwnershipState, (satisfaction: DemandSatisfaction) => string> = {
  none: () => NOT_OWNED_LABEL,
  partial: (satisfaction) => `${satisfaction.ownedCount} out of ${satisfaction.wishedCount} wished copies owned`,
  belowStandard: () => BELOW_STANDARD_LABEL,
  complete: () => OWNED_LABEL,
};

// The class names of the badge of each state: the base class is the ring every state has, and the other class changes
// how it is filled (see index.css). A complete state has no badge (see OwnedOverlay), so it has no class.
const BADGE_CLASS_NAMES: Record<Exclude<OwnershipState, "complete">, string> = {
  none: "tile-owned",
  partial: "tile-owned tile-owned-partial",
  belowStandard: "tile-owned tile-owned-below",
};

// Whether the satisfaction is "complete". False for any other level, and for null (a tile that has no badge).
export function isCollectionComplete(satisfaction: DemandSatisfaction | null): boolean {
  return satisfaction !== null && getOwnershipState(satisfaction) === "complete";
}

// The badge on the bottom-right corner of a tile on a list page, for a demand that is not complete: how much of what the
// tile's list wants is covered by what is owned, as the solver worked it out (see getDemandSatisfaction). The tile of a
// plain entry gets the satisfaction of its entry, and the tile of a group the satisfaction of the group. For a partly
// covered group the counts are those of the member that is closest to covered. The ring or disc itself is in the corner
// of the tile's image. It has three looks:
// - an empty ring: nothing is owned
// - a half-filled ring: some of the wished copies are owned
// - an amber disc with a downward caret: copies are owned, but all of them are below the list's standard
// A complete demand has no badge (see OwnedOverlay for what it has instead), and neither does a tile that has no
// satisfaction (null): then nothing is shown.
export function OwnedBadge({ satisfaction }: { satisfaction: DemandSatisfaction | null }) {
  if (satisfaction === null) {
    return null;
  }
  const state = getOwnershipState(satisfaction);
  if (state === "complete") {
    return null;
  }
  const label = STATE_LABELS[state](satisfaction);
  return (
    <span className={BADGE_CLASS_NAMES[state]} role="img" aria-label={label} title={label}>
      {state === "belowStandard" ? <ChevronDownIcon /> : null}
    </span>
  );
}

// What goes across the image of a tile whose demand is complete: a translucent check. Nothing is shown for any other
// satisfaction, or for null. The darkening of the image is not done here but by the class that TileLayout gives the
// image frame (see index.css). It lets pointer events through (see index.css), so the tile's own tooltip and link are
// the ones that are used, and has only an aria-label for the state.
export function OwnedOverlay({ satisfaction }: { satisfaction: DemandSatisfaction | null }) {
  if (satisfaction === null) {
    return null;
  }
  const state = getOwnershipState(satisfaction);
  if (state !== "complete") {
    return null;
  }
  return (
    <span className="tile-complete-overlay" role="img" aria-label={STATE_LABELS[state](satisfaction)}>
      <CheckIcon />
    </span>
  );
}
