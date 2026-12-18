import type { RecipeScaleMultiplier, RecipeScalePreviewResponse } from "@/types/recipe";

import { loadRecipeScalePreview } from "../recipe-service";
import { ApiError } from "../../api/errors";
import * as recipesApi from "../../api/recipes";
import * as tokenStorage from "../../auth/token-storage";

const ACCESS_TOKEN = "test-access-token";
const RECIPE_ID = "test-recipe-id";
const MULTIPLIERS: RecipeScaleMultiplier[] = [1, 2, 3];

describe("loadRecipeScalePreview", () => {
  it.each(MULTIPLIERS)("loads the %ix preview using stored credentials", async (multiplier) => {
    const preview: RecipeScalePreviewResponse = {
      recipe_id: RECIPE_ID,
      multiplier,
      ingredients: [],
    };
    const tokenMock = jest.spyOn(tokenStorage, "getAccessToken").mockResolvedValue(ACCESS_TOKEN);
    const requestMock = jest.spyOn(recipesApi, "getRecipeScalePreview").mockResolvedValue(preview);

    await expect(loadRecipeScalePreview(RECIPE_ID, multiplier)).resolves.toBe(preview);
    expect(tokenMock).toHaveBeenCalledTimes(1);
    expect(requestMock).toHaveBeenCalledTimes(1);
    expect(requestMock).toHaveBeenCalledWith(ACCESS_TOKEN, RECIPE_ID, multiplier);
  });

  it("rejects missing credentials without requesting a preview", async () => {
    jest.spyOn(tokenStorage, "getAccessToken").mockResolvedValue(null);
    const requestMock = jest.spyOn(recipesApi, "getRecipeScalePreview");

    await expect(loadRecipeScalePreview(RECIPE_ID, 2)).rejects.toThrow("No access token available");
    expect(requestMock).not.toHaveBeenCalled();
  });

  it("propagates storage failure without requesting a preview", async () => {
    const error = new Error("Secure storage unavailable");
    jest.spyOn(tokenStorage, "getAccessToken").mockRejectedValue(error);
    const requestMock = jest.spyOn(recipesApi, "getRecipeScalePreview");

    await expect(loadRecipeScalePreview(RECIPE_ID, 2)).rejects.toBe(error);
    expect(requestMock).not.toHaveBeenCalled();
  });

  it.each([
    { label: "unauthorized", error: new ApiError(401) },
    { label: "unavailable recipe", error: new ApiError(404) },
    { label: "server failure", error: new ApiError(500) },
    { label: "network failure", error: new Error("Network unavailable") },
    { label: "missing response", error: new Error("Expected a recipe scale preview response") },
  ])("propagates API helper failures unchanged: $label", async ({ error }) => {
    jest.spyOn(tokenStorage, "getAccessToken").mockResolvedValue(ACCESS_TOKEN);
    jest.spyOn(recipesApi, "getRecipeScalePreview").mockRejectedValue(error);

    await expect(loadRecipeScalePreview(RECIPE_ID, 2)).rejects.toBe(error);
  });
});
