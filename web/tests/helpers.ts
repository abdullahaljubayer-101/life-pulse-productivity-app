import { fireEvent, screen } from "@testing-library/react";
import { expect } from "vitest";

export const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
export const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
export const follow = (name: string) => fireEvent.click(screen.getByRole("link", { name }));
export const heading = async (name: string | RegExp) =>
  expect(await screen.findByRole("heading", { level: 1, name })).toBeTruthy();
/** The error that is read out together with this input. */
export const errorOf = (label: string) => {
  const input = screen.getByLabelText(label);
  return input.getAttribute("aria-invalid") === "true"
    ? document.getElementById(input.getAttribute("aria-describedby")!)?.textContent
    : null;
};
