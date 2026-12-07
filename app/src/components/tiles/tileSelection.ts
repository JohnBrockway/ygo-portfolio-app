// Whether a tile (or the container of a group) is picked in select mode, and what tapping it does. A tile that is not in
// select mode has no selection (null), and then its main element does what it does outside select mode (see Tile).
export interface TileSelection {
  isSelected: boolean;
  onToggle: () => void;
}
