import type { ReactNode } from "react";
import type { TileSelection } from "../data/lists/tileSelection";

// The frame of a tile: the tinted, bordered box that every tile has. selection is null unless the tile is picked in select
// mode, in which case the frame indicates that. What is inside the frame is the caller's: the tile's main element
// (class "tile-main"), which is a link, a button, or a plain box, and holds the image and the text.
export function TileFrame({
  tileClass,
  selection = null,
  children,
}: {
  tileClass: string;
  selection?: TileSelection | null;
  children: ReactNode;
}) {
  let className = tileClass;
  if (selection !== null && selection.isSelected) {
    className += " tile-selected";
  }

  return <div className={className}>{children}</div>;
}