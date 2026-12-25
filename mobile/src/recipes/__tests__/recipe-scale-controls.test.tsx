import { fireEvent, render, screen } from "@testing-library/react-native";

import type { RecipeScaleMultiplier } from "@/types/recipe";

import { RecipeScaleControls } from "../recipe-scale-controls";

const SCALE_1X_LABEL = "Scale 1x";
const SCALE_2X_LABEL = "Scale 2x";
const SCALE_3X_LABEL = "Scale 3x";

const MULTIPLIERS: RecipeScaleMultiplier[] = [1, 2, 3];

const renderRecipeScaleControls = async (disabled = false, multiplier: RecipeScaleMultiplier = 1) => {
  const onChange = jest.fn();

  return {
    onChange,
    view: await render(<RecipeScaleControls multiplier={multiplier} onChange={onChange} disabled={disabled} />),
  };
};

describe("RecipeScaleControls", () => {
  it("shows all scales and exposes the selected scale", async () => {
    await renderRecipeScaleControls();

    expect(screen.getByText("1x")).toBeTruthy();
    expect(screen.getByText("2x")).toBeTruthy();
    expect(screen.getByText("3x")).toBeTruthy();
    expect(screen.getByRole("button", { name: SCALE_1X_LABEL, selected: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: SCALE_2X_LABEL, selected: false })).toBeTruthy();
    expect(screen.getByRole("button", { name: SCALE_3X_LABEL, selected: false })).toBeTruthy();
  });

  it("notifies the parent without changing selection until props update", async () => {
    const { onChange, view } = await renderRecipeScaleControls();

    await fireEvent.press(screen.getByRole("button", { name: SCALE_2X_LABEL }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(2);
    expect(screen.getByRole("button", { name: SCALE_1X_LABEL, selected: true })).toBeTruthy();

    await view.rerender(<RecipeScaleControls multiplier={2} onChange={onChange} />);

    expect(screen.getByRole("button", { name: SCALE_2X_LABEL, selected: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: SCALE_1X_LABEL, selected: false })).toBeTruthy();
  });

  it.each(MULTIPLIERS)("does not notify for the already selected %ix scale", async (multiplier) => {
    const { onChange } = await renderRecipeScaleControls(false, multiplier);

    await fireEvent.press(screen.getByRole("button", { name: `Scale ${multiplier}x` }));

    expect(onChange).not.toHaveBeenCalled();
  });

  it("disables all scales and prevents changes when disabled", async () => {
    const { onChange } = await renderRecipeScaleControls(true);

    for (const multiplier of MULTIPLIERS) {
      const button = screen.getByRole("button", { name: `Scale ${multiplier}x` });
      expect(button).toBeDisabled();
      await fireEvent.press(button);
    }

    expect(onChange).not.toHaveBeenCalled();
  });
});
