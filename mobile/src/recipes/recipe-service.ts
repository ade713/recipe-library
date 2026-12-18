import {
  createRecipe,
  deleteRecipe,
  getRecipe,
  getRecipeScalePreview,
  listRecipes,
  setRecipeFavorite,
  updateRecipe,
} from "@/api/recipes";
import type { ListRecipesOptions } from "@/api/recipes";
import { getAccessToken } from "@/auth/token-storage";

import type {
  RecipeCreateRequest,
  RecipeDetailResponse,
  RecipeListResponse,
  RecipeScaleMultiplier,
  RecipeScalePreviewResponse,
  RecipeUpdateRequest,
} from "@/types/recipe";

const TOKEN_ERROR_MESSAGE = "No access token available";

/** Load recipe summaries using the stored access token. */
export async function loadRecipes(options: ListRecipesOptions = {}): Promise<RecipeListResponse> {
  const accessToken = await getAccessToken();

  if (accessToken === null) {
    throw new Error(TOKEN_ERROR_MESSAGE);
  }

  return listRecipes(accessToken, options);
}

/** Load a single recipe using the stored access token. */
export async function loadRecipe(recipeId: string): Promise<RecipeDetailResponse> {
  const accessToken = await getAccessToken();

  if (accessToken === null) {
    throw new Error(TOKEN_ERROR_MESSAGE);
  }

  return getRecipe(accessToken, recipeId);
}

/** Load a recipe scaling preview using the stored access token. */
export async function loadRecipeScalePreview(
  recipeId: string,
  multiplier: RecipeScaleMultiplier,
): Promise<RecipeScalePreviewResponse> {
  const accessToken = await getAccessToken();

  if (accessToken === null) {
    throw new Error(TOKEN_ERROR_MESSAGE);
  }

  return getRecipeScalePreview(accessToken, recipeId, multiplier);
}

/** Update the favorite status of a recipe using the stored access token. */
export async function updateRecipeFavorite(recipeId: string, isFavorite: boolean): Promise<RecipeDetailResponse> {
  const accessToken = await getAccessToken();

  if (accessToken === null) {
    throw new Error(TOKEN_ERROR_MESSAGE);
  }

  return setRecipeFavorite(accessToken, recipeId, isFavorite);
}

/** Save a new recipe using the stored access token. */
export async function saveRecipe(payload: RecipeCreateRequest): Promise<RecipeDetailResponse> {
  const accessToken = await getAccessToken();

  if (accessToken === null) {
    throw new Error(TOKEN_ERROR_MESSAGE);
  }

  return createRecipe(accessToken, payload);
}

/** Save changes to an existing recipe using the stored access token. */
export async function saveRecipeChanges(recipeId: string, payload: RecipeUpdateRequest): Promise<RecipeDetailResponse> {
  const accessToken = await getAccessToken();

  if (accessToken === null) {
    throw new Error(TOKEN_ERROR_MESSAGE);
  }

  return updateRecipe(accessToken, recipeId, payload);
}

/** Delete a recipe using the stored access token. */
export async function removeRecipe(recipeId: string): Promise<void> {
  const accessToken = await getAccessToken();

  if (accessToken === null) {
    throw new Error(TOKEN_ERROR_MESSAGE);
  }

  return deleteRecipe(accessToken, recipeId);
}
