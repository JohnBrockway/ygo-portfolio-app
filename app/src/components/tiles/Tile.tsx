import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { TileSelection } from "../../data/lists/tileSelection";

// What the main element of a tile does when the tile is not picked in select mode (in select mode it picks the tile
// instead, whatever the action is):
// - link: opens the page at `to`
// - expand: the tile of a folded-up group, which opens the group; label names the button
// - none: nothing, because there is nothing to open
export type TileAction =
  | { kind: "link"; to: string }
  | { kind: "expand"; label: string; onExpand: () => void }
  | { kind: "none" };

// A tile: the tinted, bordered box that every tile has (tileClass is the tint, see tileTypeClass; "tile" alone for
// none), around its main element (class "tile-main") and, where there is one, a footer. The main element holds what
// the tile shows (children, usually a TileLayout) and is what the tile does when it is used: a link, or a button, or a
// plain box, as chosen by selection and action. selection is null unless the tile is picked in select mode, in which
// case the main element is a button that toggles it, and the frame shows that it is picked. title is the tooltip of
// the link and of the select button.
//
// The footer, when given, goes at the bottom of the frame, next to the main element and not inside it, because it holds
// controls and a control can't be inside a link or a button.
export function Tile({
  tileClass,
  title,
  action,
  selection = null,
  footer = null,
  children,
}: {
  tileClass: string;
  title?: string;
  action: TileAction;
  selection?: TileSelection | null;
  footer?: ReactNode;
  children: ReactNode;
}) {
  let className = tileClass;
  if (selection !== null && selection.isSelected) {
    className += " tile-selected";
  }

  let main: ReactNode;
  if (selection !== null) {
    main = (
      <button
        className="tile-main"
        type="button"
        aria-pressed={selection.isSelected}
        title={title}
        onClick={selection.onToggle}
      >
        {children}
      </button>
    );
  } else if (action.kind === "link") {
    main = (
      <Link to={action.to} className="tile-main" title={title}>
        {children}
      </Link>
    );
  } else if (action.kind === "expand") {
    main = (
      <button
        className="tile-main"
        type="button"
        aria-expanded={false}
        aria-label={action.label}
        onClick={action.onExpand}
      >
        {children}
      </button>
    );
  } else {
    main = <div className="tile-main">{children}</div>;
  }

  let footerSlot: ReactNode = null;
  if (footer !== null) {
    footerSlot = <div className="tile-footer">{footer}</div>;
  }

  return (
    <div className={className}>
      {main}
      {footerSlot}
    </div>
  );
}
