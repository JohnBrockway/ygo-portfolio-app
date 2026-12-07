// A row of on/off buttons, one for each value (a game, a region), that filter a page by them. A value that is off is
// dimmed, and what has it is left out. With fewer than two values there is nothing to choose between, so nothing is shown.
export function FilterToggles<T extends string>({
  groupLabel,
  values,
  disabledValues,
  getLabel,
  onToggle,
}: {
  groupLabel: string;
  values: T[];
  disabledValues: Set<T>;
  getLabel: (value: T) => string;
  onToggle: (value: T) => void;
}) {
  if (values.length < 2) {
    return null;
  }

  return (
    <div className="filter-toggles" role="group" aria-label={groupLabel}>
      {values.map((value) => {
        const isOn = !disabledValues.has(value);
        return (
          <button
            key={value}
            type="button"
            className="action-button filter-toggle"
            aria-pressed={isOn}
            onClick={() => onToggle(value)}
          >
            {getLabel(value)}
          </button>
        );
      })}
    </div>
  );
}
