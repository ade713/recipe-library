import type {
  RecipeCreateRequest,
  RecipeDetailResponse,
  RecipeListResponse,
  RecipeScaleMultiplier,
  RecipeScalePreviewResponse,
  RecipeUpdateRequest,
} from "@/types/recipe";

import { apiFetch } from "./client";

const RECIPE_DETAIL_ERROR_MESSAGE = "Expected a recipe detail response";
const RECIPE_LIST_ERROR_MESSAGE = "Expected a recipe list response";
const RECIPE_SCALE_PREVIEW_ERROR_MESSAGE = "Expected a recipe scale preview response";
const RECIPES_PATH = "/recipes";

export type ListRecipesOptions = {
  favorite?: boolean;
  maxTotalTime?: number;
  query?: string;
  sort?: "recent" | "title" | "time";
};

/** Fetch the authenticated user's recipe summaries. */
export async function listRecipes(token: string, options: ListRecipesOptions = {}): Promise<RecipeListResponse> {
  const { query, favorite, sort, maxTotalTime } = options;
  const params = new URLSearchParams();
  if (query !== undefined && query.length > 0) {
    params.set("q", query);
  }
  if (favorite !== undefined) {
    params.set("favorite", String(favorite));
  }
  if (sort !== undefined) {
    params.set("sort", sort);
  }
  if (maxTotalTime !== undefined) {
    params.set("max_total_time", String(maxTotalTime));
  }

  const queryString = params.toString();
  const fetchUrl = queryString.length > 0 ? `${RECIPES_PATH}?${queryString}` : RECIPES_PATH;

  const response = await apiFetch<RecipeListResponse>(fetchUrl, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (response === undefined) {
    throw new Error(RECIPE_LIST_ERROR_MESSAGE);
  }

  return response;
}

/** Fetch the authenticated user's recipe detail. */
export async function getRecipe(token: string, recipeId: string): Promise<RecipeDetailResponse> {
  const response = await apiFetch<RecipeDetailResponse>(`${RECIPES_PATH}/${recipeId}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (response === undefined) {
    throw new Error(RECIPE_DETAIL_ERROR_MESSAGE);
  }

  return response;
}

/** Preview ingredient scaling using the supplied access token. */
export async function getRecipeScalePreview(
  token: string,
  recipeId: string,
  multiplier: RecipeScaleMultiplier,
): Promise<RecipeScalePreviewResponse> {
  const response = await apiFetch<RecipeScalePreviewResponse>(
    `${RECIPES_PATH}/${recipeId}/scale-preview?multiplier=${multiplier}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (response === undefined) {
    throw new Error(RECIPE_SCALE_PREVIEW_ERROR_MESSAGE);
  }

  return response;
}

/** Set the favorite status of a recipe. */
export async function setRecipeFavorite(
  token: string,
  recipeId: string,
  isFavorite: boolean,
): Promise<RecipeDetailResponse> {
  const response = await apiFetch<RecipeDetailResponse>(`${RECIPES_PATH}/${recipeId}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ is_favorite: isFavorite }),
  });

  if (response === undefined) {
    throw new Error(RECIPE_DETAIL_ERROR_MESSAGE);
  }

  return response;
}

/** Create a recipe for the authenticated user */
export async function createRecipe(token: string, payload: RecipeCreateRequest): Promise<RecipeDetailResponse> {
  const response = await apiFetch<RecipeDetailResponse>(RECIPES_PATH, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  if (response === undefined) {
    throw new Error(RECIPE_DETAIL_ERROR_MESSAGE);
  }

  return response;
}

/** Update the supplied fields of an authenticated user's recipe. */
export async function updateRecipe(
  token: string,
  recipeId: string,
  payload: RecipeUpdateRequest,
): Promise<RecipeDetailResponse> {
  const response = await apiFetch<RecipeDetailResponse>(`${RECIPES_PATH}/${recipeId}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  if (response === undefined) {
    throw new Error(RECIPE_DETAIL_ERROR_MESSAGE);
  }

  return response;
}

/** Delete a recipe using the supplied access token. */
export async function deleteRecipe(token: string, recipeId: string): Promise<void> {
  await apiFetch<void>(`${RECIPES_PATH}/${recipeId}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}
