import { act, fireEvent, render, screen } from "@testing-library/react-native";

import type { RecipeIngredient, RecipeScaleMultiplier, RecipeScalePreviewResponse } from "@/types/recipe";

import { RecipeIngredientsSection } from "../recipe-ingredients-section";
import * as recipeService from "../recipe-service";

const LOADING_PREVIEW_TEXT = "Scaling ingredients...";
const RECIPE_ID = "test-recipe-id";
const RETRY_SCALE_TEXT = "Retry scaling";
const SCALE_ERROR_MESSAGE = "Unable to scale ingredients. Please try again.";

const FLOUR: RecipeIngredient = {
  position: 2,
  original_text: "1/3 cup flour",
  quantity: "0.333",
  quantity_text: "1/3",
  unit: "cup",
  name: "flour",
  preparation_note: null,
  is_optional: false,
  scale_locked: false,
  parse_status: "parsed",
};

const SALT: RecipeIngredient = {
  position: 5,
  original_text: "salt to taste",
  quantity: null,
  quantity_text: null,
  unit: null,
  name: null,
  preparation_note: null,
  is_optional: false,
  scale_locked: false,
  parse_status: "unparsed",
};

const makePreview = (multiplier: RecipeScaleMultiplier, scaledText: string): RecipeScalePreviewResponse => ({
  recipe_id: RECIPE_ID,
  multiplier,
  ingredients: [
    { position: FLOUR.position, original_text: FLOUR.original_text, scaled_text: scaledText },
    { position: SALT.position, original_text: SALT.original_text, scaled_text: SALT.original_text },
  ],
});

describe("RecipeIngredientsSection", () => {
  it("shows the heading and original text for parsed and unparsed ingredients", async () => {
    const loadMock = jest.spyOn(recipeService, "loadRecipeScalePreview");

    await render(<RecipeIngredientsSection recipeId={RECIPE_ID} ingredients={[FLOUR, SALT]} />);

    expect(screen.getByText("Ingredients")).toBeTruthy();
    expect(screen.getByText(FLOUR.original_text)).toBeTruthy();
    expect(screen.getByText(SALT.original_text)).toBeTruthy();
    expect(screen.queryByText("No ingredients available")).toBeNull();
    expect(screen.getByRole("button", { name: "Scale 1x", selected: true })).toBeTruthy();
    expect(loadMock).not.toHaveBeenCalled();
  });

  it("shows the heading and empty feedback when there are no ingredients", async () => {
    const loadMock = jest.spyOn(recipeService, "loadRecipeScalePreview");

    await render(<RecipeIngredientsSection recipeId={RECIPE_ID} ingredients={[]} />);

    expect(screen.getByText("Ingredients")).toBeTruthy();
    expect(screen.getByText("No ingredients available")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Scale 1x" })).toBeNull();
    expect(loadMock).not.toHaveBeenCalled();
  });

  it("updates the displayed ingredients when props change", async () => {
    const view = await render(<RecipeIngredientsSection recipeId={RECIPE_ID} ingredients={[FLOUR]} />);

    expect(screen.getByText(FLOUR.original_text)).toBeTruthy();

    await view.rerender(<RecipeIngredientsSection recipeId={RECIPE_ID} ingredients={[SALT]} />);

    expect(screen.queryByText(FLOUR.original_text)).toBeNull();
    expect(screen.getByText(SALT.original_text)).toBeTruthy();
  });

  it.each<{ multiplier: RecipeScaleMultiplier; scaledText: string }>([
    { multiplier: 2, scaledText: "2/3 cup flour" },
    { multiplier: 3, scaledText: "1 cup flour" },
  ])(
    "loads and displays the $multiplier x preview without changing saved ingredients",
    async ({ multiplier, scaledText }) => {
      const ingredients = [FLOUR, SALT];

      const before = JSON.stringify(ingredients);
      const loadMock = jest
        .spyOn(recipeService, "loadRecipeScalePreview")
        .mockResolvedValue(makePreview(multiplier, scaledText));

      await render(<RecipeIngredientsSection recipeId={RECIPE_ID} ingredients={ingredients} />);

      await fireEvent.press(screen.getByRole("button", { name: `Scale ${multiplier}x` }));

      expect(await screen.findByText(scaledText)).toBeTruthy();
      expect(screen.getByText(SALT.original_text)).toBeTruthy();
      expect(screen.queryByText(FLOUR.original_text)).toBeNull();
      expect(screen.getByRole("button", { name: `Scale ${multiplier}x`, selected: true })).toBeTruthy();
      expect(loadMock).toHaveBeenCalledTimes(1);
      expect(loadMock).toHaveBeenCalledWith(RECIPE_ID, multiplier);
      expect(JSON.stringify(ingredients)).toBe(before);
    },
  );

  it("restores original text at 1x without another request", async () => {
    const loadMock = jest
      .spyOn(recipeService, "loadRecipeScalePreview")
      .mockResolvedValue(makePreview(2, "2/3 cup flour"));

    await render(<RecipeIngredientsSection recipeId={RECIPE_ID} ingredients={[FLOUR, SALT]} />);

    await fireEvent.press(screen.getByRole("button", { name: "Scale 2x" }));
    await screen.findByText("2/3 cup flour");

    await fireEvent.press(screen.getByRole("button", { name: "Scale 1x" }));

    expect(screen.getByText(FLOUR.original_text)).toBeTruthy();
    expect(screen.queryByText("2/3 cup flour")).toBeNull();
    expect(screen.getByRole("button", { name: "Scale 1x", selected: true })).toBeTruthy();
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it("keeps original text selected and disables controls while the first preview is pending", async () => {
    let resolvePreview!: (preview: RecipeScalePreviewResponse) => void;
    const pendingPreview = new Promise<RecipeScalePreviewResponse>((resolve) => {
      resolvePreview = resolve;
    });
    const loadMock = jest.spyOn(recipeService, "loadRecipeScalePreview").mockReturnValue(pendingPreview);

    await render(<RecipeIngredientsSection recipeId={RECIPE_ID} ingredients={[FLOUR, SALT]} />);

    await fireEvent.press(screen.getByRole("button", { name: "Scale 2x" }));

    expect(screen.getByText(LOADING_PREVIEW_TEXT)).toBeTruthy();
    expect(screen.getByText(FLOUR.original_text)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Scale 1x", selected: true })).toBeTruthy();
    for (const multiplier of [1, 2, 3]) {
      const button = screen.getByRole("button", { name: `Scale ${multiplier}x` });
      expect(button).toBeDisabled();
      await fireEvent.press(button);
    }
    expect(loadMock).toHaveBeenCalledTimes(1);

    await act(async () => resolvePreview(makePreview(2, "2/3 cup flour")));

    expect(screen.getByText("2/3 cup flour")).toBeTruthy();
    expect(screen.queryByText(LOADING_PREVIEW_TEXT)).toBeNull();
    expect(screen.getByRole("button", { name: "Scale 2x", selected: true })).toBeEnabled();
  });

  it("preserves the successful preview through failure and a pending retry", async () => {
    let resolveRetry!: (preview: RecipeScalePreviewResponse) => void;
    const pendingRetry = new Promise<RecipeScalePreviewResponse>((resolve) => {
      resolveRetry = resolve;
    });
    const loadMock = jest
      .spyOn(recipeService, "loadRecipeScalePreview")
      .mockResolvedValueOnce(makePreview(2, "2/3 cup flour"))
      .mockRejectedValueOnce(new Error("Network unavailable"))
      .mockReturnValueOnce(pendingRetry);

    await render(<RecipeIngredientsSection recipeId={RECIPE_ID} ingredients={[FLOUR, SALT]} />);

    await fireEvent.press(screen.getByRole("button", { name: "Scale 2x" }));
    await screen.findByText("2/3 cup flour");

    await fireEvent.press(screen.getByRole("button", { name: "Scale 3x" }));

    expect(await screen.findByText(SCALE_ERROR_MESSAGE)).toBeTruthy();
    expect(screen.getByText("2/3 cup flour")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Scale 2x", selected: true })).toBeEnabled();

    await fireEvent.press(screen.getByRole("button", { name: RETRY_SCALE_TEXT }));

    expect(screen.queryByText(SCALE_ERROR_MESSAGE)).toBeNull();
    expect(screen.queryByRole("button", { name: RETRY_SCALE_TEXT })).toBeNull();
    expect(screen.getByText(LOADING_PREVIEW_TEXT)).toBeTruthy();
    expect(screen.getByText("2/3 cup flour")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Scale 2x", selected: true })).toBeDisabled();
    expect(loadMock).toHaveBeenNthCalledWith(3, RECIPE_ID, 3);

    await act(async () => resolveRetry(makePreview(3, "1 cup flour")));

    expect(screen.getByText("1 cup flour")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Scale 3x", selected: true })).toBeEnabled();
    expect(screen.queryByText(LOADING_PREVIEW_TEXT)).toBeNull();
    expect(loadMock).toHaveBeenCalledTimes(3);
  });

  it("retries when the user presses the failed scale again", async () => {
    const loadMock = jest
      .spyOn(recipeService, "loadRecipeScalePreview")
      .mockRejectedValueOnce(new Error("Network unavailable"))
      .mockResolvedValueOnce(makePreview(2, "2/3 cup flour"));

    await render(<RecipeIngredientsSection recipeId={RECIPE_ID} ingredients={[FLOUR, SALT]} />);

    await fireEvent.press(screen.getByRole("button", { name: "Scale 2x" }));
    await screen.findByText(SCALE_ERROR_MESSAGE);
    expect(screen.getByText(FLOUR.original_text)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Scale 2x" }));

    expect(await screen.findByText("2/3 cup flour")).toBeTruthy();
    expect(screen.queryByText(SCALE_ERROR_MESSAGE)).toBeNull();
    expect(loadMock).toHaveBeenCalledTimes(2);
    expect(loadMock).toHaveBeenLastCalledWith(RECIPE_ID, 2);
  });
});
