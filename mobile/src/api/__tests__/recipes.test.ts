import { makeRecipeDetailResponse, makeRecipeSummary } from "@/test/fixtures/recipes";
import type { RecipeListResponse, RecipeUpdateRequest } from "@/types/recipe";

import * as client from "../client";
import { ApiError } from "../errors";
import { createRecipe, deleteRecipe, getRecipe, listRecipes, setRecipeFavorite, updateRecipe } from "../recipes";

const ACCESS_TOKEN = "test-access-token";
const BASE_SERVINGS = "4";
const IMAGE_URL = "https://example.com/chicken-wings";
const NETWORK_ERROR_MESSAGE = "Network unavailable";
const RECIPE_DETAIL_ERROR_MESSAGE = "Expected a recipe detail response";
const RECIPE_ID = "test_recipe_id";
const RECIPE_LIST_ERROR_MESSAGE = "Expected a recipe list response";
const RECIPE_TITLE = "Chicken Wings";
const RECIPES_PATH = "/recipes";
const TIME_MINUTES = 35;

describe("deleteRecipe", () => {
  it("deletes the specific recipe with authorization and accepts no content", async () => {
    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(undefined);

    await expect(deleteRecipe(ACCESS_TOKEN, RECIPE_ID)).resolves.toBeUndefined();
    expect(requestMock).toHaveBeenCalledTimes(1);
    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}/${RECIPE_ID}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
    });
  });

  it.each([
    { label: "unauthorized", error: new ApiError(401) },
    { label: "unavailable recipe", error: new ApiError(404) },
    { label: "server failure", error: new ApiError(500) },
    { label: "network failure", error: new Error(NETWORK_ERROR_MESSAGE) },
  ])("propagates deletion failures unchanged: $label", async ({ error }) => {
    jest.spyOn(client, "apiFetch").mockRejectedValue(error);

    await expect(deleteRecipe(ACCESS_TOKEN, RECIPE_ID)).rejects.toBe(error);
  });
});

describe("listRecipes", () => {
  it("returns recipes using the supplied access token", async () => {
    const recipe = makeRecipeSummary({
      id: RECIPE_ID,
      title: RECIPE_TITLE,
      image_url: IMAGE_URL,
      base_servings: BASE_SERVINGS,
      total_time_minutes: TIME_MINUTES,
    });
    const recipeListResponse: RecipeListResponse = {
      items: [recipe],
    };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(recipeListResponse);

    const response = await listRecipes(ACCESS_TOKEN);

    expect(response).toBe(recipeListResponse);
    expect(requestMock).toHaveBeenCalledWith(RECIPES_PATH, {
      method: "GET",
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
    });
  });

  it("returns an empty recipe list", async () => {
    const recipeListResponse: RecipeListResponse = {
      items: [],
    };

    jest.spyOn(client, "apiFetch").mockResolvedValue(recipeListResponse);

    const response = await listRecipes(ACCESS_TOKEN);

    expect(response).toBe(recipeListResponse);
  });

  it("rejects a missing recipe list response", async () => {
    jest.spyOn(client, "apiFetch").mockResolvedValue(undefined);

    await expect(listRecipes(ACCESS_TOKEN)).rejects.toThrow(RECIPE_LIST_ERROR_MESSAGE);
  });

  it.each([
    { label: "unauthorized", error: new ApiError(401) },
    { label: "network failure", error: new Error(NETWORK_ERROR_MESSAGE) },
  ])("propagates API client failures: $label", async ({ error }) => {
    jest.spyOn(client, "apiFetch").mockRejectedValue(error);

    await expect(listRecipes(ACCESS_TOKEN)).rejects.toBe(error);
  });

  it("requests recipes matching a search query", async () => {
    const recipeList: RecipeListResponse = {
      items: [makeRecipeSummary()],
    };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(recipeList);

    const result = await listRecipes(ACCESS_TOKEN, { query: "chicken soup" });

    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}?q=chicken+soup`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
      },
    });
    expect(result).toBe(recipeList);
  });

  it("requests all recipes when the search query is empty", async () => {
    const recipeList: RecipeListResponse = {
      items: [makeRecipeSummary()],
    };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(recipeList);

    await listRecipes(ACCESS_TOKEN, { query: "" });

    expect(requestMock).toHaveBeenCalledWith(RECIPES_PATH, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
      },
    });
  });

  it("encodes special characters in the search query", async () => {
    const recipeList: RecipeListResponse = {
      items: [makeRecipeSummary()],
    };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(recipeList);

    await listRecipes(ACCESS_TOKEN, { query: "mac & cheese" });

    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}?q=mac+%26+cheese`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
      },
    });
  });

  it.each([true, false])("requests recipes with the favorite filter %s", async (favorite) => {
    const recipeList: RecipeListResponse = {
      items: [makeRecipeSummary()],
    };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(recipeList);

    const result = await listRecipes(ACCESS_TOKEN, { favorite });

    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}?favorite=${favorite}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
      },
    });
    expect(result).toBe(recipeList);
  });

  it("combines search, filters, and sorting", async () => {
    const favoriteRecipe = makeRecipeSummary({
      id: "favorite-recipe-id",
      title: "Chicken Soup Recipe",
      is_favorite: true,
    });
    const recipeList: RecipeListResponse = {
      items: [favoriteRecipe],
    };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(recipeList);

    const result = await listRecipes(ACCESS_TOKEN, {
      query: "chicken soup",
      favorite: true,
      sort: "time",
      maxTotalTime: 30,
    });

    const urlString = `${RECIPES_PATH}?q=chicken+soup&favorite=true&sort=time&max_total_time=30`;
    expect(requestMock).toHaveBeenCalledWith(urlString, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
      },
    });
    expect(result).toBe(recipeList);
  });

  it.each(["recent", "title", "time"] as const)("requests recipes sorted by %s", async (sort) => {
    const recipeList: RecipeListResponse = {
      items: [makeRecipeSummary()],
    };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(recipeList);

    await listRecipes(ACCESS_TOKEN, { sort });

    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}?sort=${sort}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
      },
    });
  });

  it.each([30, 0])("requests recipes within the maximum total time of %s", async (maxTotalTime) => {
    const recipeList: RecipeListResponse = {
      items: [makeRecipeSummary()],
    };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(recipeList);

    await listRecipes(ACCESS_TOKEN, { maxTotalTime });

    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}?max_total_time=${maxTotalTime}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
      },
    });
  });
});

describe("getRecipe", () => {
  it("rejects a missing recipe detail response", async () => {
    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(undefined);

    await expect(getRecipe(ACCESS_TOKEN, RECIPE_ID)).rejects.toThrow(RECIPE_DETAIL_ERROR_MESSAGE);

    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}/${RECIPE_ID}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
      },
    });
  });

  it("returns the requested recipe detail", async () => {
    const recipe = makeRecipeDetailResponse({
      id: RECIPE_ID,
      title: RECIPE_TITLE,
      image_url: IMAGE_URL,
      base_servings: BASE_SERVINGS,
      total_time_minutes: TIME_MINUTES,
    });

    jest.spyOn(client, "apiFetch").mockResolvedValue(recipe);

    const result = await getRecipe(ACCESS_TOKEN, RECIPE_ID);

    expect(result).toBe(recipe);
  });

  it.each([
    { label: "unauthorized", error: new ApiError(401) },
    { label: "not found", error: new ApiError(404) },
    { label: "network failure", error: new Error(NETWORK_ERROR_MESSAGE) },
  ])("propagates API client failures: $label", async ({ error }) => {
    jest.spyOn(client, "apiFetch").mockRejectedValue(error);

    await expect(getRecipe(ACCESS_TOKEN, RECIPE_ID)).rejects.toBe(error);
  });
});

describe("setRecipeFavorite", () => {
  it.each([true, false])("sets recipe favorite status to %s and returns the updated recipe", async (isFavorite) => {
    const recipe = makeRecipeDetailResponse({
      is_favorite: isFavorite,
    });

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(recipe);

    const result = await setRecipeFavorite(ACCESS_TOKEN, RECIPE_ID, isFavorite);

    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}/${RECIPE_ID}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
      },
      body: JSON.stringify({ is_favorite: isFavorite }),
    });
    expect(result).toBe(recipe);
  });

  it("rejects an empty favorite update response", async () => {
    jest.spyOn(client, "apiFetch").mockResolvedValue(undefined);

    await expect(setRecipeFavorite(ACCESS_TOKEN, RECIPE_ID, true)).rejects.toThrow(RECIPE_DETAIL_ERROR_MESSAGE);
  });

  it.each([
    { label: "unauthorized", error: new ApiError(401) },
    { label: "network failure", error: new Error(NETWORK_ERROR_MESSAGE) },
  ])("propagates favorite update failure: $label", async ({ error }) => {
    jest.spyOn(client, "apiFetch").mockRejectedValue(error);

    await expect(setRecipeFavorite(ACCESS_TOKEN, RECIPE_ID, true)).rejects.toBe(error);
  });
});

describe("createRecipe", () => {
  it("creates a recipe and returns the saved recipe", async () => {
    const ingredient = "2 cups flour";
    const step = "Mix the ingredients.";
    const tip = "Serve warm.";
    const payload = {
      title: RECIPE_TITLE,
      tags: ["Dinner", "Quick"],
      description: "A comforting recipe.\nServe with friends.",
      source_url: "https://example.com/recipe?lang=en#ingredients",
      image_url: "https://images.example.com/soup?size=large",
      is_favorite: true,
      ingredients: [{ position: 1, original_text: ingredient }],
      steps: [{ position: 1, instruction: step }],
      tips: [{ position: 1, tip: tip }],
      prep_time_minutes: 10,
      cook_time_minutes: 0,
      total_time_minutes: 30,
      base_servings: 1.5,
      servings_unit: "loaves",
    };
    const recipe = makeRecipeDetailResponse();

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(recipe);

    const result = await createRecipe(ACCESS_TOKEN, payload);

    expect(requestMock).toHaveBeenCalledWith(RECIPES_PATH, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
      },
      body: JSON.stringify(payload),
    });
    expect(result).toBe(recipe);
  });

  it("rejects an empty recipe creation response", async () => {
    const payload = {
      title: RECIPE_TITLE,
    };

    jest.spyOn(client, "apiFetch").mockResolvedValue(undefined);

    await expect(createRecipe(ACCESS_TOKEN, payload)).rejects.toThrow(RECIPE_DETAIL_ERROR_MESSAGE);
  });
});

describe("updateRecipe", () => {
  it.each([
    {
      ingredients: [
        {
          position: 1,
          original_text: "2 cups carrots",
          quantity: "2.00",
          quantity_text: "2",
          unit: "cups",
          name: "carrots",
          preparation_note: null,
          is_optional: false,
          scale_locked: true,
          parse_status: "parsed",
        },
      ],
      body: '{"ingredients":[{"position":1,"original_text":"2 cups carrots","quantity":"2.00","quantity_text":"2","unit":"cups","name":"carrots","preparation_note":null,"is_optional":false,"scale_locked":true,"parse_status":"parsed"}]}',
    },
    { ingredients: [], body: '{"ingredients":[]}' },
    { ingredients: undefined, body: "{}" },
  ])("serializes ingredient updates: $body", async ({ ingredients, body }) => {
    const payload: RecipeUpdateRequest = { ingredients };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(makeRecipeDetailResponse());

    await updateRecipe(ACCESS_TOKEN, RECIPE_ID, payload);
    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}/${RECIPE_ID}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
      body,
    });
  });

  it.each([
    {
      tips: [{ position: 1, tip: "Serve warm" }],
      body: '{"tips":[{"position":1,"tip":"Serve warm"}]}',
    },
    { tips: [], body: '{"tips":[]}' },
    { tips: undefined, body: "{}" },
  ])("serializes tip updates: $body", async ({ tips, body }) => {
    const payload: RecipeUpdateRequest = { tips };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(makeRecipeDetailResponse());

    await updateRecipe(ACCESS_TOKEN, RECIPE_ID, payload);
    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}/${RECIPE_ID}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
      body,
    });
  });

  it.each([
    {
      steps: [{ position: 1, instruction: "Simmer gently", section_title: "Cooking" }],
      body: '{"steps":[{"position":1,"instruction":"Simmer gently","section_title":"Cooking"}]}',
    },
    { steps: [], body: '{"steps":[]}' },
    { steps: undefined, body: "{}" },
  ])("serializes instruction updates: $body", async ({ steps, body }) => {
    const payload: RecipeUpdateRequest = { steps };
    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(makeRecipeDetailResponse());

    await updateRecipe(ACCESS_TOKEN, RECIPE_ID, payload);
    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}/${RECIPE_ID}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
      body,
    });
  });

  it.each([
    { tags: ["Dinner"], body: '{"tags":["Dinner"]}' },
    { tags: [], body: '{"tags":[]}' },
    { tags: undefined, body: "{}" },
  ])("serializes tag updates: $body", async ({ tags, body }) => {
    const payload: RecipeUpdateRequest = { tags };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(makeRecipeDetailResponse());

    await updateRecipe(ACCESS_TOKEN, RECIPE_ID, payload);
    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}/${RECIPE_ID}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
      body,
    });
  });

  it.each([
    { isFavorite: true, body: '{"is_favorite":true}' },
    { isFavorite: false, body: '{"is_favorite":false}' },
    { isFavorite: undefined, body: "{}" },
  ])("serializes favorite updates: $body", async ({ isFavorite, body }) => {
    const payload: RecipeUpdateRequest = { is_favorite: isFavorite };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(makeRecipeDetailResponse());

    await updateRecipe(ACCESS_TOKEN, RECIPE_ID, payload);

    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}/${RECIPE_ID}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
      body,
    });
  });

  it.each([
    { imageUrl: "https://example.com/photo.jpg", body: '{"image_url":"https://example.com/photo.jpg"}' },
    { imageUrl: null, body: '{"image_url":null}' },
    { imageUrl: undefined, body: "{}" },
  ])("serializes image URL updates: $body", async ({ imageUrl, body }) => {
    const payload: RecipeUpdateRequest = { image_url: imageUrl };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(makeRecipeDetailResponse());

    await updateRecipe(ACCESS_TOKEN, RECIPE_ID, payload);

    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}/${RECIPE_ID}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
      body,
    });
  });

  it.each([
    { quantity: 1.5, unit: "loaves", body: '{"base_servings":1.5,"servings_unit":"loaves"}' },
    { quantity: 0, unit: null, body: '{"base_servings":0,"servings_unit":null}' },
    { quantity: null, unit: "loaves", body: '{"base_servings":null,"servings_unit":"loaves"}' },
    { quantity: undefined, unit: undefined, body: "{}" },
  ])("serializes servings updates: $body", async ({ quantity, unit, body }) => {
    const payload: RecipeUpdateRequest = { base_servings: quantity, servings_unit: unit };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(makeRecipeDetailResponse());

    await updateRecipe(ACCESS_TOKEN, RECIPE_ID, payload);

    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}/${RECIPE_ID}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
      body,
    });
  });

  it.each([
    { label: "values including zero", value: 0 },
    { label: "explicit clearing", value: null },
    { label: "omitted fields", value: undefined },
  ])("serializes time updates: $label", async ({ value }) => {
    const payload: RecipeUpdateRequest = {
      prep_time_minutes: value,
      cook_time_minutes: value,
      total_time_minutes: value,
    };

    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(makeRecipeDetailResponse());

    await updateRecipe(ACCESS_TOKEN, RECIPE_ID, payload);

    const expectedBody =
      value === undefined
        ? {}
        : {
            prep_time_minutes: value,
            cook_time_minutes: value,
            total_time_minutes: value,
          };
    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}/${RECIPE_ID}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
      body: JSON.stringify(expectedBody),
    });
  });

  it.each([
    { description: "First line.\nSecond line.", body: '{"description":"First line.\\nSecond line."}' },
    { description: null, body: '{"description":null}' },
    { description: undefined, body: "{}" },
  ])("serializes description updates without dropping explicit null: $description", async ({ description, body }) => {
    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(makeRecipeDetailResponse());
    const payload: RecipeUpdateRequest = { description };
    await updateRecipe(ACCESS_TOKEN, RECIPE_ID, payload);
    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}/${RECIPE_ID}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
      body,
    });
  });

  it("patches only the supplied title and returns the saved recipe", async () => {
    const payload: RecipeUpdateRequest = { title: "Updated recipe title" };
    const response = makeRecipeDetailResponse({ id: RECIPE_ID, title: payload.title });
    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(response);

    expect(await updateRecipe(ACCESS_TOKEN, RECIPE_ID, payload)).toBe(response);
    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}/${RECIPE_ID}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
      body: JSON.stringify({ title: payload.title }),
    });
  });

  it("omits an unspecified title without inserting defaults", async () => {
    const requestMock = jest.spyOn(client, "apiFetch").mockResolvedValue(makeRecipeDetailResponse());

    await updateRecipe(ACCESS_TOKEN, RECIPE_ID, { title: undefined });

    expect(requestMock).toHaveBeenCalledWith(`${RECIPES_PATH}/${RECIPE_ID}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
      body: "{}",
    });
  });

  it("rejects a missing recipe response", async () => {
    jest.spyOn(client, "apiFetch").mockResolvedValue(undefined);

    await expect(updateRecipe(ACCESS_TOKEN, RECIPE_ID, { title: RECIPE_TITLE })).rejects.toThrow(
      RECIPE_DETAIL_ERROR_MESSAGE,
    );
  });

  it.each([
    { label: "unauthorized", error: new ApiError(401) },
    { label: "not found", error: new ApiError(404) },
    { label: "invalid title", error: new ApiError(422) },
    { label: "server error", error: new ApiError(500) },
    { label: "network failure", error: new Error(NETWORK_ERROR_MESSAGE) },
  ])("propagates update failures unchanged: $label", async ({ error }) => {
    jest.spyOn(client, "apiFetch").mockRejectedValue(error);

    await expect(updateRecipe(ACCESS_TOKEN, RECIPE_ID, { title: RECIPE_TITLE })).rejects.toBe(error);
  });
});
