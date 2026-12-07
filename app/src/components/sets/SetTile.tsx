import { setImageUrl, toImageUrls } from "../../data/masterData/images";
import type { CardSet } from "../../data/definitions/types";
import { RegionTag } from "../common/RegionTag";
import { Tile } from "../tiles/Tile";
import { TileLayout } from "../tiles/TileLayout";

// A tile for a set, linking to the set's page, with the set's image and region.
export function SetTile({ set }: { set: CardSet }) {
  return (
    <Tile tileClass="tile" title={set.title} action={{ kind: "link", to: `/sets/${set.set_id}` }}>
      <TileLayout imageUrls={toImageUrls(setImageUrl(set))} title={set.title}>
        <div className="tile-meta">
          <RegionTag region={set.region} />
        </div>
      </TileLayout>
    </Tile>
  );
}
