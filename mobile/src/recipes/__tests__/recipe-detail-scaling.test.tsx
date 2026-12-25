import { act, fireEvent, render, screen } from "@testing-library/react-native";

import * as noteService from "@/notes/note-service";
import { makeRecipeDetailResponse } from "@/test/fixtures/recipes";
import type { RecipeIngredient, RecipeScaleMultiplier, RecipeScalePreviewResponse } from "@/types/recipe";

import { RecipeDetailScreen } from "../recipe-detail-screen";
import * as recipeService from "../recipe-service";

const FLOUR_INGREDIENT_2X = "2 cup flour";
const SCALE_1X_LABEL = "Scale 1x";
const SCALE_2X_LABEL = "Scale 2x";

const INGREDIENT: RecipeIngredient = {
  position: 1,
  original_text: "1 cup flour",
  quantity: "1.000",
  quantity_text: "1",
  unit: "cup",
  name: "flour",
  preparation_note: null,
  is_optional: false,
  scale_locked: false,
  parse_status: "parsed",
};

const RECIPE = makeRecipeDetailResponse({ ingredients: [INGREDIENT] });

const makePreview = (multiplier: RecipeScaleMultiplier): RecipeScalePreviewResponse => ({
  recipe_id: RECIPE.id,
  multiplier,
  ingredients: [{ position: 1, original_text: INGREDIENT.original_text, scaled_text: `${multiplier} cup flour` }],
});

describe("RecipeDetailScreen scaling lifecycle", () => {
  beforeEach(() => {
    jest.spyOn(noteService, "loadNotes").mockResolvedValue([]);
  });

  it("starts a different recipe at 1x without carrying over a successful preview", async () => {
    const riceIngredientText = "1 cup rice";
    const nextRecipe = makeRecipeDetailResponse({
      id: "second-recipe",
      title: "Rice",
      ingredients: [{ ...INGREDIENT, original_text: riceIngredientText, name: "rice" }],
    });

    jest.spyOn(recipeService, "loadRecipe").mockResolvedValueOnce(RECIPE).mockResolvedValueOnce(nextRecipe);
    const previewMock = jest.spyOn(recipeService, "loadRecipeScalePreview").mockResolvedValue(makePreview(2));

    const view = await render(<RecipeDetailScreen recipeId={RECIPE.id} />);

    await screen.findByText(INGREDIENT.original_text);
    await fireEvent.press(screen.getByRole("button", { name: SCALE_2X_LABEL }));
    await screen.findByText(FLOUR_INGREDIENT_2X);

    await view.rerender(<RecipeDetailScreen recipeId={nextRecipe.id} />);

    expect(await screen.findByText(riceIngredientText)).toBeTruthy();
    expect(screen.queryByText(FLOUR_INGREDIENT_2X)).toBeNull();
    expect(screen.getByRole("button", { name: SCALE_1X_LABEL, selected: true })).toBeEnabled();
    expect(previewMock).toHaveBeenCalledTimes(1);
  });

  it.each(["success", "failure"])(
    "ignores a late %s after leaving and reopening detail while a new preview is pending",
    async (outcome) => {
      const scale3xLabel = "Scale 3x";
      const loadingPreviewText = "Scaling ingredients...";
      const scaleErrorMessage = "Unable to scale ingredients. Please try again.";
      const oldRequestErrorMessage = "Old request failed";

      let resolveOld!: (preview: RecipeScalePreviewResponse) => void;
      let rejectOld!: (error: Error) => void;
      const oldRequest = new Promise<RecipeScalePreviewResponse>((resolve, reject) => {
        resolveOld = resolve;
        rejectOld = reject;
      });
      let resolveNew!: (preview: RecipeScalePreviewResponse) => void;
      const newRequest = new Promise<RecipeScalePreviewResponse>((resolve) => {
        resolveNew = resolve;
      });
      const recipeMock = jest.spyOn(recipeService, "loadRecipe").mockResolvedValue(RECIPE);
      const previewMock = jest
        .spyOn(recipeService, "loadRecipeScalePreview")
        .mockReturnValueOnce(oldRequest)
        .mockReturnValueOnce(newRequest);

      const view = await render(<RecipeDetailScreen recipeId={RECIPE.id} />);

      await screen.findByText(INGREDIENT.original_text);
      await fireEvent.press(screen.getByRole("button", { name: SCALE_2X_LABEL }));

      await view.rerender(<RecipeDetailScreen recipeId={RECIPE.id} isFocused={false} />);
      expect(screen.queryByRole("button", { name: SCALE_1X_LABEL })).toBeNull();
      expect(recipeMock).toHaveBeenCalledTimes(1);

      await view.rerender(<RecipeDetailScreen recipeId={RECIPE.id} isFocused />);
      await screen.findByText(INGREDIENT.original_text);
      expect(screen.getByRole("button", { name: SCALE_1X_LABEL, selected: true })).toBeEnabled();
      expect(previewMock).toHaveBeenCalledTimes(1);
      await fireEvent.press(screen.getByRole("button", { name: scale3xLabel }));

      await act(async () => {
        if (outcome === "success") {
          resolveOld(makePreview(2));
        } else {
          rejectOld(new Error(oldRequestErrorMessage));
        }
      });

      expect(screen.getByText(INGREDIENT.original_text)).toBeTruthy();
      expect(screen.queryByText(FLOUR_INGREDIENT_2X)).toBeNull();
      expect(screen.queryByText(scaleErrorMessage)).toBeNull();
      expect(screen.getByText(loadingPreviewText)).toBeTruthy();
      expect(screen.getByRole("button", { name: SCALE_1X_LABEL, selected: true })).toBeDisabled();

      await act(async () => resolveNew(makePreview(3)));

      expect(screen.getByText("3 cup flour")).toBeTruthy();
      expect(screen.getByRole("button", { name: scale3xLabel, selected: true })).toBeEnabled();
      expect(previewMock).toHaveBeenCalledTimes(2);
      expect(previewMock).toHaveBeenLastCalledWith(RECIPE.id, 3);
    },
  );
});
