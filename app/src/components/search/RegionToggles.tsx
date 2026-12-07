import { FilterToggles } from "./FilterToggles";

export function RegionToggles({
  regions,
  disabledRegions,
  onToggle,
}: {
  regions: string[];
  disabledRegions: Set<string>;
  onToggle: (region: string) => void;
}) {
  return (
    <FilterToggles
      groupLabel="Filter by region"
      values={regions}
      disabledValues={disabledRegions}
      getLabel={(region) => region.toUpperCase()}
      onToggle={onToggle}
    />
  );
}
