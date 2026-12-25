import { act, fireEvent, render, screen } from "@testing-library/react-native";

import type { RecipeIngredient, RecipeScaleMultiplier, RecipeScalePreviewResponse } from "@/types/recipe";

import { RecipeIngredientsSection } from "../recipe-ingredients-section";
import * as recipeService from "../recipe-service";

const FLOUR_INGREDIENT_2X = "2/3 cup flour";
const FLOUR_INGREDIENT_3X = "1 cup flour";
const INGREDIENTS_HEADER_TEXT = "Ingredients";
const LOADING_PREVIEW_TEXT = "Scaling ingredients...";
const NETWORK_ERROR_MESSAGE = "Network unavailable";
const NO_INGREDIENTS_TEXT = "No ingredients available";
const RECIPE_ID = "test-recipe-id";
const RETRY_SCALE_TEXT = "Retry scaling";
const SCALE_1X_LABEL = "Scale 1x";
const SCALE_2X_LABEL = "Scale 2x";
const SCALE_3X_LABEL = "Scale 3x";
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

    expect(screen.getByText(INGREDIENTS_HEADER_TEXT)).toBeTruthy();
    expect(screen.getByText(FLOUR.original_text)).toBeTruthy();
    expect(screen.getByText(SALT.original_text)).toBeTruthy();
    expect(screen.queryByText(NO_INGREDIENTS_TEXT)).toBeNull();
    expect(screen.getByRole("button", { name: SCALE_1X_LABEL, selected: true })).toBeTruthy();
    expect(loadMock).not.toHaveBeenCalled();
  });

  it("shows the heading and empty feedback when there are no ingredients", async () => {
    const loadMock = jest.spyOn(recipeService, "loadRecipeScalePreview");

    await render(<RecipeIngredientsSection recipeId={RECIPE_ID} ingredients={[]} />);

    expect(screen.getByText(INGREDIENTS_HEADER_TEXT)).toBeTruthy();
    expect(screen.getByText(NO_INGREDIENTS_TEXT)).toBeTruthy();
    expect(screen.queryByRole("button", { name: SCALE_1X_LABEL })).toBeNull();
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
    { multiplier: 2, scaledText: FLOUR_INGREDIENT_2X },
    { multiplier: 3, scaledText: FLOUR_INGREDIENT_3X },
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
      .mockResolvedValue(makePreview(2, FLOUR_INGREDIENT_2X));

    await render(<RecipeIngredientsSection recipeId={RECIPE_ID} ingredients={[FLOUR, SALT]} />);

    await fireEvent.press(screen.getByRole("button", { name: SCALE_2X_LABEL }));
    await screen.findByText(FLOUR_INGREDIENT_2X);

    await fireEvent.press(screen.getByRole("button", { name: SCALE_1X_LABEL }));

    expect(screen.getByText(FLOUR.original_text)).toBeTruthy();
    expect(screen.queryByText(FLOUR_INGREDIENT_2X)).toBeNull();
    expect(screen.getByRole("button", { name: SCALE_1X_LABEL, selected: true })).toBeTruthy();
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it("keeps original text selected and disables controls while the first preview is pending", async () => {
    let resolvePreview!: (preview: RecipeScalePreviewResponse) => void;
    const pendingPreview = new Promise<RecipeScalePreviewResponse>((resolve) => {
      resolvePreview = resolve;
    });
    const loadMock = jest.spyOn(recipeService, "loadRecipeScalePreview").mockReturnValue(pendingPreview);

    await render(<RecipeIngredientsSection recipeId={RECIPE_ID} ingredients={[FLOUR, SALT]} />);

    await fireEvent.press(screen.getByRole("button", { name: SCALE_2X_LABEL }));

    expect(screen.getByText(LOADING_PREVIEW_TEXT)).toBeTruthy();
    expect(screen.getByText(FLOUR.original_text)).toBeTruthy();
    expect(screen.getByRole("button", { name: SCALE_1X_LABEL, selected: true })).toBeTruthy();
    for (const multiplier of [1, 2, 3]) {
      const button = screen.getByRole("button", { name: `Scale ${multiplier}x` });
      expect(button).toBeDisabled();
      await fireEvent.press(button);
    }
    expect(loadMock).toHaveBeenCalledTimes(1);

    await act(async () => resolvePreview(makePreview(2, FLOUR_INGREDIENT_2X)));

    expect(screen.getByText(FLOUR_INGREDIENT_2X)).toBeTruthy();
    expect(screen.queryByText(LOADING_PREVIEW_TEXT)).toBeNull();
    expect(screen.getByRole("button", { name: SCALE_2X_LABEL, selected: true })).toBeEnabled();
  });

  it("preserves the successful preview through failure and a pending retry", async () => {
    let resolveRetry!: (preview: RecipeScalePreviewResponse) => void;
    const pendingRetry = new Promise<RecipeScalePreviewResponse>((resolve) => {
      resolveRetry = resolve;
    });
    const loadMock = jest
      .spyOn(recipeService, "loadRecipeScalePreview")
      .mockResolvedValueOnce(makePreview(2, FLOUR_INGREDIENT_2X))
      .mockRejectedValueOnce(new Error(NETWORK_ERROR_MESSAGE))
      .mockReturnValueOnce(pendingRetry);

    await render(<RecipeIngredientsSection recipeId={RECIPE_ID} ingredients={[FLOUR, SALT]} />);

    await fireEvent.press(screen.getByRole("button", { name: SCALE_2X_LABEL }));
    await screen.findByText(FLOUR_INGREDIENT_2X);

    await fireEvent.press(screen.getByRole("button", { name: SCALE_3X_LABEL }));

    expect(await screen.findByText(SCALE_ERROR_MESSAGE)).toBeTruthy();
    expect(screen.getByText(FLOUR_INGREDIENT_2X)).toBeTruthy();
    expect(screen.getByRole("button", { name: SCALE_2X_LABEL, selected: true })).toBeEnabled();

    await fireEvent.press(screen.getByRole("button", { name: RETRY_SCALE_TEXT }));

    expect(screen.queryByText(SCALE_ERROR_MESSAGE)).toBeNull();
    expect(screen.queryByRole("button", { name: RETRY_SCALE_TEXT })).toBeNull();
    expect(screen.getByText(LOADING_PREVIEW_TEXT)).toBeTruthy();
    expect(screen.getByText(FLOUR_INGREDIENT_2X)).toBeTruthy();
    expect(screen.getByRole("button", { name: SCALE_2X_LABEL, selected: true })).toBeDisabled();
    expect(loadMock).toHaveBeenNthCalledWith(3, RECIPE_ID, 3);

    await act(async () => resolveRetry(makePreview(3, FLOUR_INGREDIENT_3X)));

    expect(screen.getByText(FLOUR_INGREDIENT_3X)).toBeTruthy();
    expect(screen.getByRole("button", { name: SCALE_3X_LABEL, selected: true })).toBeEnabled();
    expect(screen.queryByText(LOADING_PREVIEW_TEXT)).toBeNull();
    expect(loadMock).toHaveBeenCalledTimes(3);
  });

  it("retries when the user presses the failed scale again", async () => {
    const loadMock = jest
      .spyOn(recipeService, "loadRecipeScalePreview")
      .mockRejectedValueOnce(new Error(NETWORK_ERROR_MESSAGE))
      .mockResolvedValueOnce(makePreview(2, FLOUR_INGREDIENT_2X));

    await render(<RecipeIngredientsSection recipeId={RECIPE_ID} ingredients={[FLOUR, SALT]} />);

    await fireEvent.press(screen.getByRole("button", { name: SCALE_2X_LABEL }));
    await screen.findByText(SCALE_ERROR_MESSAGE);
    expect(screen.getByText(FLOUR.original_text)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: SCALE_2X_LABEL }));

    expect(await screen.findByText(FLOUR_INGREDIENT_2X)).toBeTruthy();
    expect(screen.queryByText(SCALE_ERROR_MESSAGE)).toBeNull();
    expect(loadMock).toHaveBeenCalledTimes(2);
    expect(loadMock).toHaveBeenLastCalledWith(RECIPE_ID, 2);
  });
});
