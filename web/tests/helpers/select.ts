import { fireEvent, screen, within } from "@testing-library/react";

/** Exercise the visible Base UI control instead of a hidden form input. */
export function openSelect(name: string | RegExp) {
  const trigger = screen.getByRole("combobox", { name });
  fireEvent.click(trigger);
  return trigger;
}

export function chooseOpenOption(optionName: string | RegExp) {
  const option = screen.getByRole("option", { name: optionName });
  if (option.getAttribute("data-slot") === "select-item") {
    fireEvent.pointerDown(option, { pointerType: "mouse" });
  }
  fireEvent.click(option);
}

export function chooseSelectOption(name: string | RegExp, optionName: string | RegExp) {
  const trigger = screen.getByRole("combobox", { name });
  if (trigger instanceof HTMLSelectElement) {
    const option = within(trigger).getByRole("option", { name: optionName }) as HTMLOptionElement;
    fireEvent.change(trigger, { target: { value: option.value } });
    return;
  }
  openSelect(name);
  chooseOpenOption(optionName);
}

/** Select by the stored option value when a regression covers serialization. */
export function chooseSelectValue(name: string | RegExp, value: string) {
  chooseSelectElementValue(screen.queryByRole("combobox", { name }) ?? screen.getByRole("button", { name }), value);
}

export function chooseSelectElementValue(trigger: HTMLElement, value: string) {
  if (trigger instanceof HTMLSelectElement) {
    fireEvent.change(trigger, { target: { value } });
    return;
  }
  fireEvent.click(trigger);
  chooseOpenValue(value);
}

export function chooseOpenValue(value: string) {
  const option = screen.getAllByRole("option").find(item => item.getAttribute("data-value") === value);
  if (!option) throw new Error(`No option with value ${value}`);
  if (option.getAttribute("data-slot") === "select-item") fireEvent.pointerDown(option, { pointerType: "mouse" });
  fireEvent.click(option);
}
