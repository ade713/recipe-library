import { fireEvent, render, screen } from "@testing-library/react-native";

import type { RecipeScaleMultiplier } from "@/types/recipe";

import { RecipeScaleControls } from "../recipe-scale-controls";

const MULTIPLIERS: RecipeScaleMultiplier[] = [1, 2, 3];

describe("RecipeScaleControls", () => {
  it("shows all scales and exposes the selected scale", async () => {
    await render(<RecipeScaleControls multiplier={1} onChange={jest.fn()} />);

    expect(screen.getByText("1x")).toBeTruthy();
    expect(screen.getByText("2x")).toBeTruthy();
    expect(screen.getByText("3x")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Scale 1x", selected: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Scale 2x", selected: false })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Scale 3x", selected: false })).toBeTruthy();
  });

  it("notifies the parent without changing selection until props update", async () => {
    const onChange = jest.fn();

    const view = await render(<RecipeScaleControls multiplier={1} onChange={onChange} />);

    await fireEvent.press(screen.getByRole("button", { name: "Scale 2x" }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(2);
    expect(screen.getByRole("button", { name: "Scale 1x", selected: true })).toBeTruthy();

    await view.rerender(<RecipeScaleControls multiplier={2} onChange={onChange} />);

    expect(screen.getByRole("button", { name: "Scale 2x", selected: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Scale 1x", selected: false })).toBeTruthy();
  });

  it.each(MULTIPLIERS)("does not notify for the already selected %ix scale", async (multiplier) => {
    const onChange = jest.fn();

    await render(<RecipeScaleControls multiplier={multiplier} onChange={onChange} />);

    await fireEvent.press(screen.getByRole("button", { name: `Scale ${multiplier}x` }));

    expect(onChange).not.toHaveBeenCalled();
  });

  it("disables all scales and prevents changes when disabled", async () => {
    const onChange = jest.fn();

    await render(<RecipeScaleControls multiplier={1} onChange={onChange} disabled />);

    for (const multiplier of MULTIPLIERS) {
      const button = screen.getByRole("button", { name: `Scale ${multiplier}x` });
      expect(button).toBeDisabled();
      await fireEvent.press(button);
    }

    expect(onChange).not.toHaveBeenCalled();
  });
});
