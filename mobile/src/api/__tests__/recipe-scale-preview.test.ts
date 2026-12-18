import type { RecipeScaleMultiplier, RecipeScalePreviewResponse } from "@/types/recipe";

import * as client from "../client";
import { ApiError } from "../errors";
import { getRecipeScalePreview } from "../recipes";

const ACCESS_TOKEN = "test-access-token";
const RECIPE_ID = "test-recipe-id";
const MULTIPLIERS: RecipeScaleMultiplier[] = [1, 2, 3];

describe("getRecipeScalePreview", () => {
  it.each(MULTIPLIERS)("requests and returns the %ix preview with authorization", async (multiplier) => {
    const scaledText = { 1: "1/3 cup flour", 2: "2/3 cup flour", 3: "1 cup flour" }[multiplier];
    const preview: RecipeScalePreviewResponse = {
      recipe_id: RECIPE_ID,
      multiplier,
      ingredients: [
        { position: 2, original_text: "1/3 cup flour", scaled_text: scaledText },
        { position: 5, original_text: "salt to taste", scaled_text: "salt to taste" },
      ],
    };
    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(preview);

    const result = await getRecipeScalePreview(ACCESS_TOKEN, RECIPE_ID, multiplier);

    expect(result).toBe(preview);
    expect(requestMock).toHaveBeenCalledTimes(1);
    expect(requestMock).toHaveBeenCalledWith(`/recipes/${RECIPE_ID}/scale-preview?multiplier=${multiplier}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
    });
  });

  it("accepts an empty ingredients list", async () => {
    const preview: RecipeScalePreviewResponse = {
      recipe_id: RECIPE_ID,
      multiplier: 2,
      ingredients: [],
    };
    jest.spyOn(client, "apiFetch").mockResolvedValue(preview);

    await expect(getRecipeScalePreview(ACCESS_TOKEN, RECIPE_ID, 2)).resolves.toBe(preview);
  });

  it("rejects a missing response", async () => {
    jest.spyOn(client, "apiFetch").mockResolvedValue(undefined);

    await expect(getRecipeScalePreview(ACCESS_TOKEN, RECIPE_ID, 2)).rejects.toThrow(
      "Expected a recipe scale preview response",
    );
  });

  it.each([
    { label: "unauthorized", error: new ApiError(401) },
    { label: "unavailable recipe", error: new ApiError(404) },
    { label: "invalid request", error: new ApiError(422) },
    { label: "server failure", error: new ApiError(500) },
    { label: "network failure", error: new Error("Network unavailable") },
  ])("propagates failures unchanged: $label", async ({ error }) => {
    jest.spyOn(client, "apiFetch").mockRejectedValue(error);

    await expect(getRecipeScalePreview(ACCESS_TOKEN, RECIPE_ID, 2)).rejects.toBe(error);
  });
});
