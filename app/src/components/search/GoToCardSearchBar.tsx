import { useNavigate } from "react-router-dom";
import { SubmitSearchBar } from "./SubmitSearchBar";
import { buildCardSearchPath } from "../../data/search/useFilterParams";

type GoToCardSearchBarProps = {
  // Called after a search was submitted and the Cards page was opened, e.g. so a panel holding the bar can close.
  onSearched?: () => void;
};

// Submitting opens the Cards page with the text already searched.
export function GoToCardSearchBar({ onSearched }: GoToCardSearchBarProps) {
  const navigate = useNavigate();

  function handleSubmit(query: string) {
    navigate(buildCardSearchPath(query));
    if (onSearched !== undefined) {
      onSearched();
    }
  }

  return <SubmitSearchBar searchLabel="Search cards" onSubmit={handleSubmit} />;
}
