import type { ChangeEvent } from "react";
import type { Condition } from "../../data/definitions/conditions";
import { setListMinimumCondition } from "../../data/lists/lists";
import type { ListRecord } from "../../data/indexedDb/listsDb";

type StandardOption = { condition: Condition; text: string };

const STANDARD_OPTIONS: readonly StandardOption[] = [
  { condition: "nm", text: "Near mint only" },
  { condition: "hp", text: "Any condition" },
];

// The select for a list's standard: the worst condition a copy can be in and still count toward the list. For lists of
// the user's own only (a built-in list has no standard to change).
export function ListStandardSelect({ list, disabled }: { list: ListRecord; disabled: boolean }) {
  if (list.minimumCondition === null) {
    throw new Error(`The list "${list.name}" has no standard to choose`);
  }
  const currentCondition = list.minimumCondition;
  if (!STANDARD_OPTIONS.some((option) => option.condition === currentCondition)) {
    throw new Error(`The list "${list.name}" has the standard "${currentCondition}", which can't be chosen here`);
  }

  async function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const option = STANDARD_OPTIONS.find((candidate) => candidate.condition === event.target.value);
    if (option === undefined) {
      throw new Error(`"${event.target.value}" is not a standard that can be chosen`);
    }
    await setListMinimumCondition(list.id, option.condition);
  }

  const optionElements = STANDARD_OPTIONS.map((option) => (
    <option key={option.condition} value={option.condition}>
      {option.text}
    </option>
  ));

    return (
    <div className="list-standard-field">
      <select
        className="select-input"
        aria-label={`Standard of the list "${list.name}"`}
        title="Which conditions of copy count toward this list"
        value={currentCondition}
        disabled={disabled}
        onChange={handleChange}
      >
        {optionElements}
      </select>
    </div>
  );
}
