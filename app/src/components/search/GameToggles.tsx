import { GAME_LABELS } from "../../data/definitions/games";
import type { Game } from "../../data/definitions/types";
import { FilterToggles } from "./FilterToggles";

export function GameToggles({
  games,
  disabledGames,
  onToggle,
}: {
  games: Game[];
  disabledGames: Set<Game>;
  onToggle: (game: Game) => void;
}) {
  return (
    <FilterToggles
      groupLabel="Filter by game"
      values={games}
      disabledValues={disabledGames}
      getLabel={(game) => GAME_LABELS[game]}
      onToggle={onToggle}
    />
  );
}
