import { formatCount } from "../../data/util/formatCount";
import type { CardSet } from "../../data/definitions/types";
import { RegionTag } from "../common/RegionTag";

export function SetMeta({ set }: { set: CardSet }) {
  const dateText = set.release_date ? set.release_date.text : "Date unknown";

  return (
    <div className="row-meta">
      <RegionTag region={set.region} />
      <span>{dateText}</span>
      <span>{formatCount(set.setcode_count, "printing", "printings")}</span>
    </div>
  );
}
