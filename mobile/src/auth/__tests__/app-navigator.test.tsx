import { act, fireEvent, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { renderRouter, screen } from "expo-router/testing-library";
import { Text } from "react-native";
import type { ReactElement } from "react";

import { ApiError } from "@/api/errors";
import { makeRecipeDetailResponse, makeRecipeSummary } from "@/test/fixtures/recipes";
import { makeUserResponse } from "@/test/fixtures/users";
import * as importService from "@/imports/import-service";
import * as noteService from "@/notes/note-service";
import * as recipeService from "@/recipes/recipe-service";
import * as tagService from "@/tags/tag-service";
import type { TagResponse } from "@/types/tag";

import { LoginScreen } from "../login-screen";
import { RegisterScreen } from "../register-screen";
import * as auth from "../../api/auth";
import * as session from "../session";
import EditRecipeRoute from "../../../app/recipes/[id]/edit";
import ImportRecipeRoute from "../../../app/import";
import NewRecipeScreen from "../../../app/recipes/new";
import RecipeDetailRoute from "../../../app/recipes/[id]";
import RecipeLibraryScreen from "../../../app/index";
import RootLayout from "../../../app/_layout";

const CREATE_ACCOUNT_TEXT = "Create account";
const CREATE_RECIPE_PATH = "/recipes/new";
const CREATE_RECIPE_TEXT = "Create recipe route";
const DELETE_RECIPE_LABEL = "Delete recipe";
const EMAIL = "test@example.com";
const EMPTY_TEXT = "";
const FAVORITE_TEXT = "Favorite";
const IMPORT_PATH = "/import";
const IMPORT_RECIPE_LABEL = "Import recipe";
const INDEX_PATH = "/";
const LIBRARY_TEXT = "Library route";
const LOADING_RECIPE_TEXT = "Loading recipe...";
const LOGIN_PATH = "/login";
const LOGIN_TEXT = "Login route";
const PASSWORD = "testPassword1";
const PREVIEW_RECIPE_LABEL = "Preview recipe";
const PRIVATE_ERROR_MESSAGE = "Private failure";
const RECIPE_DETAIL_PATH = "/recipes/recipe-1";
const RECIPE_DETAIL_TEXT = "Recipe detail route";
const RECIPE_ID = "recipe-1";
const RECIPE_LIBRARY_TEXT = "Your recipe library.";
const RECIPE_TITLE = "Chicken Soup";
const RECIPE_TITLE_LABEL = "Recipe title";
const RECIPE_URL = "https://example.com/soup";
const RECIPE_URL_LABEL = "Recipe URL";
const REGISTER_PATH = "/register";
const REGISTER_TEXT = "Registration route";
const SAVE_CHANGES_LABEL = "Save changes";
const SAVE_RECIPE_TEXT = "Save recipe";
const SEARCH_TAGS_LABEL = "Search tags";
const SIGN_IN_TEXT = "Sign in";
const TAG_ID = "tag-dinner";
const TAG_ID_2 = "tag-quick";
const TAG_ID_3 = "tag-breakfast";
const TAG_NAME = "Dinner";
const TAG_NAME_2 = "Quick";
const TAG_NAME_3 = "Breakfast";
const TAGS_EMPTY_MESSAGE = "No tags yet.";
const TAGS_LOADING_MESSAGE = "Loading tags...";
const TAGS_SEARCH_EMPTY_MESSAGE = "No matching tags.";

type RouteOptions = {
  createRecipe?: () => ReactElement;
  detail?: () => ReactElement | null;
  editRecipe?: () => ReactElement | null;
  importRecipe?: () => ReactElement | null;
  index?: () => ReactElement;
  login?: () => ReactElement;
  register?: () => ReactElement;
};

const renderRouteNavigation = async (
  initialUrl: string,
  {
    createRecipe = () => <Text>{CREATE_RECIPE_TEXT}</Text>,
    detail = () => <Text>{RECIPE_DETAIL_TEXT}</Text>,
    editRecipe = EditRecipeRoute,
    importRecipe = ImportRecipeRoute,
    index = () => <Text>{LIBRARY_TEXT}</Text>,
    login = () => <Text>{LOGIN_TEXT}</Text>,
    register = () => <Text>{REGISTER_TEXT}</Text>,
  }: RouteOptions = {},
) => {
  const navigation = renderRouter(
    {
      _layout: RootLayout,
      "recipes/new/index": createRecipe,
      import: importRecipe,
      index,
      login,
      register,
      "recipes/[id]": detail,
      "recipes/[id]/edit": editRecipe,
    },
    { initialUrl },
  );

  await navigation;

  return { navigation };
};

describe("AppNavigator", () => {
  it("returns to the refreshed library after deletion without keeping detail in history", async () => {
    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    const listMock = jest.spyOn(recipeService, "loadRecipes").mockResolvedValue({
      items: [makeRecipeSummary({ id: RECIPE_ID, title: RECIPE_TITLE })],
    });
    jest
      .spyOn(recipeService, "loadRecipe")
      .mockResolvedValue(makeRecipeDetailResponse({ id: RECIPE_ID, title: RECIPE_TITLE }));
    const removeMock = jest.spyOn(recipeService, "removeRecipe").mockImplementation(async () => {
      listMock.mockResolvedValue({ items: [] });
    });

    const { navigation } = await renderRouteNavigation(INDEX_PATH, {
      index: RecipeLibraryScreen,
      detail: RecipeDetailRoute,
    });

    await screen.findByText(RECIPE_TITLE);
    await act(async () => {
      router.push(RECIPE_DETAIL_PATH);
    });
    await fireEvent.press(await screen.findByRole("button", { name: DELETE_RECIPE_LABEL }));
    await fireEvent.press(screen.getByRole("button", { name: DELETE_RECIPE_LABEL }));

    await waitFor(() => expect(navigation.getPathname()).toBe(INDEX_PATH));
    await waitFor(() => expect(listMock.mock.calls.length).toBeGreaterThan(1));
    await waitFor(() => expect(screen.queryByText(RECIPE_TITLE)).toBeNull());
    expect(removeMock).toHaveBeenCalledTimes(1);
    expect(removeMock).toHaveBeenCalledWith(RECIPE_ID);
    expect(router.canGoBack()).toBe(false);
  });

  it("returns directly opened detail to the library after deletion", async () => {
    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest
      .spyOn(recipeService, "loadRecipe")
      .mockResolvedValue(makeRecipeDetailResponse({ id: RECIPE_ID, title: RECIPE_TITLE }));
    const removeMock = jest.spyOn(recipeService, "removeRecipe").mockResolvedValue(undefined);

    const { navigation } = await renderRouteNavigation(RECIPE_DETAIL_PATH, { detail: RecipeDetailRoute });

    await fireEvent.press(await screen.findByRole("button", { name: DELETE_RECIPE_LABEL }));
    await fireEvent.press(screen.getByRole("button", { name: DELETE_RECIPE_LABEL }));

    expect(await screen.findByText(LIBRARY_TEXT)).toBeTruthy();
    expect(navigation.getPathname()).toBe(INDEX_PATH);
    expect(removeMock).toHaveBeenCalledWith(RECIPE_ID);
    expect(router.canGoBack()).toBe(false);
  });

  it("stays on detail after deletion failure and returns to the library only after retry succeeds", async () => {
    const deleteRecipeErrorMessage = "Unable to delete recipe. Please try again.";

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest
      .spyOn(recipeService, "loadRecipe")
      .mockResolvedValue(makeRecipeDetailResponse({ id: RECIPE_ID, title: RECIPE_TITLE }));
    const removeMock = jest
      .spyOn(recipeService, "removeRecipe")
      .mockRejectedValueOnce(new Error(PRIVATE_ERROR_MESSAGE))
      .mockResolvedValueOnce(undefined);

    const { navigation } = await renderRouteNavigation(RECIPE_DETAIL_PATH, { detail: RecipeDetailRoute });

    await fireEvent.press(await screen.findByRole("button", { name: DELETE_RECIPE_LABEL }));
    await fireEvent.press(screen.getByRole("button", { name: DELETE_RECIPE_LABEL }));

    expect(await screen.findByText(deleteRecipeErrorMessage)).toBeTruthy();
    expect(navigation.getPathname()).toBe(RECIPE_DETAIL_PATH);
    expect(screen.queryByText(PRIVATE_ERROR_MESSAGE)).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: DELETE_RECIPE_LABEL }));
    expect(await screen.findByText(LIBRARY_TEXT)).toBeTruthy();
    expect(navigation.getPathname()).toBe(INDEX_PATH);
    expect(removeMock).toHaveBeenCalledTimes(2);
  });

  it("replaces the saved import editor with detail and returns directly to the library", async () => {
    const importId = "reviewed-import";
    const importedTitle = "Imported soup";
    const saved = makeRecipeDetailResponse({ id: RECIPE_ID, title: RECIPE_TITLE });
    const { id, ...draft } = makeRecipeDetailResponse({ title: importedTitle, source_url: RECIPE_URL });

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    const listMock = jest
      .spyOn(recipeService, "loadRecipes")
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValue({ items: [makeRecipeSummary({ id: RECIPE_ID, title: RECIPE_TITLE })] });
    const detailMock = jest.spyOn(recipeService, "loadRecipe").mockResolvedValue(saved);
    jest.spyOn(importService, "loadImportPreview").mockResolvedValue({
      import_id: importId,
      status: "success",
      parser_used: "recipe-scrapers",
      draft,
      warnings: [],
      existing_recipe_id: null,
      next_actions: [],
    });
    const saveMock = jest.spyOn(importService, "saveImportDraft").mockResolvedValue(saved);

    await renderRouteNavigation(INDEX_PATH, { index: RecipeLibraryScreen, detail: RecipeDetailRoute });

    await fireEvent.press(await screen.findByRole("button", { name: IMPORT_RECIPE_LABEL }));
    await fireEvent.changeText(await screen.findByLabelText(RECIPE_URL_LABEL), RECIPE_URL);
    await fireEvent.press(screen.getByRole("button", { name: PREVIEW_RECIPE_LABEL }));
    await screen.findByDisplayValue(importedTitle);
    await fireEvent.changeText(screen.getByLabelText(RECIPE_TITLE_LABEL), RECIPE_TITLE);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_RECIPE_TEXT }));

    expect(await screen.findByText(RECIPE_TITLE)).toBeTruthy();
    expect(detailMock).toHaveBeenCalledWith(RECIPE_ID);
    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(saveMock).toHaveBeenCalledWith(importId, expect.objectContaining({ title: RECIPE_TITLE }));

    await act(async () => {
      router.back();
    });
    expect(await screen.findByText(RECIPE_LIBRARY_TEXT)).toBeTruthy();
    expect(await screen.findByText(RECIPE_TITLE)).toBeTruthy();
    expect(screen.queryByLabelText(RECIPE_URL_LABEL)).toBeNull();
    expect(screen.queryByRole("button", { name: SAVE_RECIPE_TEXT })).toBeNull();
    expect(listMock).toHaveBeenCalledTimes(2);
  });

  it("opens the duplicate recipe from import and preserves the preview on Back", async () => {
    const openExistingRecipeLabel = "Open existing recipe";

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    const loadMock = jest
      .spyOn(recipeService, "loadRecipe")
      .mockResolvedValue(makeRecipeDetailResponse({ id: RECIPE_ID, title: RECIPE_TITLE }));
    const previewMock = jest.spyOn(importService, "loadImportPreview").mockResolvedValue({
      import_id: "import-one",
      status: "duplicate",
      parser_used: null,
      draft: null,
      warnings: [],
      existing_recipe_id: RECIPE_ID,
      next_actions: ["open_existing", "import_as_copy"],
    });

    await renderRouteNavigation(IMPORT_PATH, { detail: RecipeDetailRoute });

    await fireEvent.changeText(await screen.findByLabelText(RECIPE_URL_LABEL), RECIPE_URL);
    await fireEvent.press(screen.getByRole("button", { name: PREVIEW_RECIPE_LABEL }));
    await fireEvent.press(await screen.findByRole("button", { name: openExistingRecipeLabel }));
    expect(await screen.findByText(RECIPE_TITLE)).toBeTruthy();
    expect(loadMock).toHaveBeenCalledWith(RECIPE_ID);

    await act(async () => {
      router.back();
    });
    expect(await screen.findByLabelText(RECIPE_URL_LABEL)).toHaveDisplayValue(RECIPE_URL);
    expect(screen.getByRole("button", { name: openExistingRecipeLabel })).toBeTruthy();
    expect(previewMock).toHaveBeenCalledTimes(1);
  });

  it("opens manual creation from a failed import and preserves the preview on Back", async () => {
    const enterManuallyLabel = "Enter manually";

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    const previewMock = jest.spyOn(importService, "loadImportPreview").mockResolvedValue({
      import_id: "import-one",
      status: "failed",
      parser_used: null,
      draft: null,
      warnings: [],
      existing_recipe_id: null,
      next_actions: ["enter_manually", "open_source_url"],
    });

    await renderRouteNavigation(IMPORT_PATH, { createRecipe: NewRecipeScreen });

    await fireEvent.changeText(await screen.findByLabelText(RECIPE_URL_LABEL), RECIPE_URL);
    await fireEvent.press(screen.getByRole("button", { name: PREVIEW_RECIPE_LABEL }));
    await fireEvent.press(await screen.findByRole("button", { name: enterManuallyLabel }));
    expect(await screen.findByLabelText(RECIPE_TITLE_LABEL)).toHaveDisplayValue(EMPTY_TEXT);
    expect(screen.getByRole("button", { name: SAVE_RECIPE_TEXT })).toBeTruthy();

    await act(async () => {
      router.back();
    });
    expect(await screen.findByLabelText(RECIPE_URL_LABEL)).toHaveDisplayValue(RECIPE_URL);
    expect(screen.getByRole("button", { name: enterManuallyLabel })).toBeTruthy();
    expect(previewMock).toHaveBeenCalledTimes(1);
  });

  it("opens import from the library, requests a preview, and returns with Back", async () => {
    const warning = "Recipe data could not be parsed.";

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest.spyOn(recipeService, "loadRecipes").mockResolvedValue({ items: [] });
    const previewMock = jest.spyOn(importService, "loadImportPreview").mockResolvedValue({
      import_id: "import-one",
      status: "failed",
      parser_used: null,
      draft: null,
      warnings: [warning],
      existing_recipe_id: null,
      next_actions: ["enter_manually", "open_source_url"],
    });

    await renderRouteNavigation(INDEX_PATH, { index: RecipeLibraryScreen });

    await fireEvent.press(await screen.findByRole("button", { name: IMPORT_RECIPE_LABEL }));
    expect(previewMock).not.toHaveBeenCalled();

    await fireEvent.changeText(await screen.findByLabelText(RECIPE_URL_LABEL), RECIPE_URL);
    await fireEvent.press(screen.getByRole("button", { name: PREVIEW_RECIPE_LABEL }));
    expect(await screen.findByText(warning)).toBeTruthy();
    expect(previewMock).toHaveBeenCalledWith({ url: RECIPE_URL });

    await act(async () => {
      router.back();
    });
    expect(await screen.findByText(RECIPE_LIBRARY_TEXT)).toBeTruthy();
    expect(screen.queryByLabelText(RECIPE_URL_LABEL)).toBeNull();
  });

  it("redirects signed-out users from import to login without requesting a preview", async () => {
    jest.spyOn(session, "restoreSession").mockResolvedValue(null);
    const previewMock = jest.spyOn(importService, "loadImportPreview");

    await renderRouteNavigation(IMPORT_PATH);

    expect(await screen.findByText(LOGIN_TEXT)).toBeTruthy();
    expect(screen.queryByLabelText(RECIPE_URL_LABEL)).toBeNull();
    expect(previewMock).not.toHaveBeenCalled();
  });

  beforeEach(() => {
    jest.spyOn(noteService, "loadNotes").mockResolvedValue([]);
    jest.spyOn(tagService, "loadTags").mockResolvedValue({ items: [] });
  });

  afterEach(() => jest.useRealTimers());

  it("redirects signed-out users from the library to login", async () => {
    jest.spyOn(session, "restoreSession").mockResolvedValue(null);

    await renderRouteNavigation(INDEX_PATH);

    expect(await screen.findByText(LOGIN_TEXT)).toBeTruthy();
    expect(screen.queryByText(LIBRARY_TEXT)).toBeNull();
  });

  it("redirects authenticated users from login to the library", async () => {
    const user = makeUserResponse();

    jest.spyOn(session, "restoreSession").mockResolvedValue(user);

    await renderRouteNavigation(LOGIN_PATH);

    expect(await screen.findByText(LIBRARY_TEXT)).toBeTruthy();
    expect(screen.queryByText(LOGIN_TEXT)).toBeNull();
  });

  it("opens the library after successful sign-in", async () => {
    const user = makeUserResponse();

    jest.spyOn(session, "restoreSession").mockResolvedValue(null);
    jest.spyOn(session, "signIn").mockResolvedValue(user);

    await renderRouteNavigation(LOGIN_PATH, {
      login: LoginScreen,
    });

    await fireEvent.changeText(await screen.findByLabelText("Email"), EMAIL);
    await fireEvent.changeText(screen.getByLabelText("Password"), PASSWORD);
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText(LIBRARY_TEXT)).toBeTruthy();
    expect(screen.queryByLabelText("Email")).toBeNull();
  });

  it("opens login after signing out from the library", async () => {
    const user = makeUserResponse();

    jest.spyOn(session, "restoreSession").mockResolvedValue(user);
    jest.spyOn(recipeService, "loadRecipes").mockResolvedValue({ items: [] });
    const signOutMock = jest.spyOn(session, "signOut").mockResolvedValue(undefined);

    await renderRouteNavigation(INDEX_PATH, {
      index: RecipeLibraryScreen,
    });

    await fireEvent.press(await screen.findByRole("button", { name: "Sign out" }));
    expect(await screen.findByText(LOGIN_TEXT)).toBeTruthy();
    expect(screen.queryByText(RECIPE_LIBRARY_TEXT)).toBeNull();
    expect(signOutMock).toHaveBeenCalledTimes(1);
  });

  it("opens registration from the login screen", async () => {
    jest.spyOn(session, "restoreSession").mockResolvedValue(null);

    await renderRouteNavigation(LOGIN_PATH, {
      login: LoginScreen,
    });

    await fireEvent.press(await screen.findByRole("link", { name: CREATE_ACCOUNT_TEXT }));

    expect(await screen.findByText(REGISTER_TEXT)).toBeTruthy();
  });

  it("returns to login after successful registration", async () => {
    const user = makeUserResponse();

    jest.spyOn(session, "restoreSession").mockResolvedValue(null);
    jest.spyOn(auth, "register").mockResolvedValue(user);

    await renderRouteNavigation(REGISTER_PATH, {
      register: RegisterScreen,
    });

    await fireEvent.changeText(await screen.findByLabelText("Email"), EMAIL);
    await fireEvent.changeText(screen.getByLabelText("Password"), PASSWORD);
    await fireEvent.press(screen.getByRole("button", { name: CREATE_ACCOUNT_TEXT }));

    await fireEvent.press(await screen.findByRole("link", { name: SIGN_IN_TEXT }));

    expect(await screen.findByText(LOGIN_TEXT)).toBeTruthy();
    expect(screen.queryByText(LIBRARY_TEXT)).toBeNull();
  });

  it("redirects signed-out users from recipe detail to login", async () => {
    jest.spyOn(session, "restoreSession").mockResolvedValue(null);

    await renderRouteNavigation(RECIPE_DETAIL_PATH);

    expect(await screen.findByText(LOGIN_TEXT)).toBeTruthy();
    expect(screen.queryByText(RECIPE_DETAIL_TEXT)).toBeNull();
  });

  it("allows authenticated users to open recipe detail", async () => {
    const user = makeUserResponse();

    jest.spyOn(session, "restoreSession").mockResolvedValue(user);

    await renderRouteNavigation(RECIPE_DETAIL_PATH);

    expect(await screen.findByText(RECIPE_DETAIL_TEXT)).toBeTruthy();
    expect(screen.queryByText(LOGIN_TEXT)).toBeNull();
  });

  it("opens recipe detail from the library", async () => {
    const user = makeUserResponse();
    const recipe = makeRecipeSummary({
      id: RECIPE_ID,
      title: "Tomato Soup",
    });

    jest.spyOn(session, "restoreSession").mockResolvedValue(user);
    jest.spyOn(recipeService, "loadRecipes").mockResolvedValue({
      items: [recipe],
    });

    await renderRouteNavigation(INDEX_PATH, {
      index: RecipeLibraryScreen,
    });

    await fireEvent.press(await screen.findByRole("button", { name: `Open ${recipe.title}` }));

    expect(await screen.findByText(RECIPE_DETAIL_TEXT)).toBeTruthy();
  });

  it("loads recipe detail using the route ID", async () => {
    const user = makeUserResponse();

    jest.spyOn(session, "restoreSession").mockResolvedValue(user);
    const loadMock = jest.spyOn(recipeService, "loadRecipe").mockImplementation(() => new Promise(() => {}));

    await renderRouteNavigation(RECIPE_DETAIL_PATH, {
      detail: RecipeDetailRoute,
    });

    expect(await screen.findByText(LOADING_RECIPE_TEXT)).toBeTruthy();
    expect(loadMock).toHaveBeenCalledWith(RECIPE_ID);
  });

  it("refreshes recipe favorites when returning to the library", async () => {
    const user = makeUserResponse();
    const recipe = makeRecipeSummary();
    const favoriteRecipe = makeRecipeSummary({
      is_favorite: true,
    });

    jest.spyOn(session, "restoreSession").mockResolvedValue(user);
    jest
      .spyOn(recipeService, "loadRecipes")
      .mockResolvedValueOnce({
        items: [recipe],
      })
      .mockResolvedValue({
        items: [favoriteRecipe],
      });

    await renderRouteNavigation(INDEX_PATH, {
      index: RecipeLibraryScreen,
    });

    const recipeButton = await screen.findByRole("button", { name: `Open ${recipe.title}` });

    expect(screen.queryByText(FAVORITE_TEXT)).toBeNull();

    await fireEvent.press(recipeButton);

    expect(await screen.findByText(RECIPE_DETAIL_TEXT)).toBeTruthy();

    await act(async () => {
      router.back();
    });

    expect(await screen.findByText(FAVORITE_TEXT)).toBeTruthy();
  });

  it("preserves submitted search, filters, and sorting when returning to the library", async () => {
    const searchRecipesText = "Search recipes";
    const searchQuery = "chicken";
    const searchButtonText = "Search";
    const favoritesButtonTitle = "Favorites";
    const sortTitle = "title";
    const sortTitleAZButtonTitle = "Title A–Z";
    const filterMaxTotalTimeTitle = "30 min or less";
    const totalTime = 30;
    const user = makeUserResponse();
    const recipe = makeRecipeSummary();
    const otherRecipe = makeRecipeSummary({
      id: "other-recipe-id",
      title: "Other Good Recipe",
    });
    const favoriteRecipe = makeRecipeSummary({
      id: "favorite-recipe-id",
      title: "Favorite Chicken Recipe",
      is_favorite: true,
      total_time_minutes: totalTime,
    });

    jest.spyOn(session, "restoreSession").mockResolvedValue(user);
    const recipesMock = jest
      .spyOn(recipeService, "loadRecipes")
      .mockResolvedValueOnce({
        items: [recipe, otherRecipe, favoriteRecipe],
      })
      .mockResolvedValueOnce({
        items: [favoriteRecipe],
      })
      .mockResolvedValueOnce({
        items: [favoriteRecipe],
      })
      .mockResolvedValueOnce({
        items: [favoriteRecipe],
      })
      .mockResolvedValueOnce({
        items: [favoriteRecipe],
      })
      .mockResolvedValueOnce({
        items: [favoriteRecipe],
      });

    await renderRouteNavigation(INDEX_PATH, {
      index: RecipeLibraryScreen,
    });

    await fireEvent.press(screen.getByRole("button", { name: favoritesButtonTitle }));
    await screen.findByText(favoriteRecipe.title);
    await fireEvent.press(screen.getByRole("button", { name: `Sort by: ${sortTitleAZButtonTitle}` }));
    await screen.findByText(favoriteRecipe.title);
    await fireEvent.press(screen.getByRole("button", { name: filterMaxTotalTimeTitle }));
    await screen.findByText(favoriteRecipe.title);
    await fireEvent.changeText(await screen.findByLabelText(searchRecipesText), searchQuery);
    await fireEvent.press(await screen.findByRole("button", { name: searchButtonText }));
    await screen.findByText(favoriteRecipe.title);
    await fireEvent.changeText(await screen.findByLabelText(searchRecipesText), "soup");

    await fireEvent.press(screen.getByRole("button", { name: `Open ${favoriteRecipe.title}` }));
    await screen.findByText(RECIPE_DETAIL_TEXT);

    await act(async () => {
      router.back();
    });

    await waitFor(() => {
      expect(recipesMock).toHaveBeenCalledTimes(6);
    });

    expect(recipesMock).toHaveBeenLastCalledWith({
      query: searchQuery,
      favorite: true,
      sort: sortTitle,
      maxTotalTime: totalTime,
    });
  });

  it("opens recipe creation from the library", async () => {
    const createRecipeButtonText = "Create recipe";
    const user = makeUserResponse();

    jest.spyOn(session, "restoreSession").mockResolvedValue(user);
    jest.spyOn(recipeService, "loadRecipes").mockResolvedValue({
      items: [],
    });

    await renderRouteNavigation(INDEX_PATH, {
      index: RecipeLibraryScreen,
    });

    await fireEvent.press(await screen.findByRole("button", { name: createRecipeButtonText }));

    expect(await screen.findByText(CREATE_RECIPE_TEXT)).toBeTruthy();
  });

  it("redirects signed-out users from recipe creation to login", async () => {
    jest.spyOn(session, "restoreSession").mockResolvedValue(null);

    await renderRouteNavigation(CREATE_RECIPE_PATH);

    expect(await screen.findByText(LOGIN_TEXT)).toBeTruthy();
    expect(screen.queryByText(CREATE_RECIPE_TEXT)).toBeNull();
  });

  it("keeps recipe entry available while tags load", async () => {
    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest.spyOn(tagService, "loadTags").mockImplementation(() => new Promise(() => {}));

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });

    expect(await screen.findByText(TAGS_LOADING_MESSAGE)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText(RECIPE_TITLE_LABEL), RECIPE_TITLE);

    expect(screen.getByLabelText(RECIPE_TITLE_LABEL)).toHaveDisplayValue(RECIPE_TITLE);
    expect(screen.getByRole("button", { name: SAVE_RECIPE_TEXT })).toBeEnabled();
  });

  it("shows an empty tag state without blocking recipe entry", async () => {
    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });

    expect(await screen.findByText(TAGS_EMPTY_MESSAGE)).toBeTruthy();
    expect(screen.queryByText(TAGS_LOADING_MESSAGE)).toBeNull();
    expect(screen.getByRole("button", { name: SAVE_RECIPE_TEXT })).toBeEnabled();
  });

  it("retries tag loading without losing entered recipe text", async () => {
    const tagsPrivateErrorMessage = "Private tag error";
    const tagsLoadingErrorMessage = "Unable to load tags.";
    const tagRetryButtonLabel = "Retry tags";

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    const loadMock = jest
      .spyOn(tagService, "loadTags")
      .mockRejectedValueOnce(new Error(tagsPrivateErrorMessage))
      .mockResolvedValueOnce({ items: [{ id: TAG_ID, name: TAG_NAME }] });

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });

    expect(await screen.findByText(tagsLoadingErrorMessage)).toBeTruthy();
    expect(screen.queryByText(tagsPrivateErrorMessage)).toBeNull();
    await fireEvent.changeText(screen.getByLabelText(RECIPE_TITLE_LABEL), RECIPE_TITLE);
    expect(screen.getByRole("button", { name: SAVE_RECIPE_TEXT })).toBeEnabled();
    await fireEvent.press(screen.getByRole("button", { name: tagRetryButtonLabel }));

    await fireEvent.changeText(await screen.findByLabelText(SEARCH_TAGS_LABEL), TAG_NAME);
    expect(await screen.findByText(TAG_NAME)).toBeTruthy();
    expect(screen.getByLabelText(RECIPE_TITLE_LABEL)).toHaveDisplayValue(RECIPE_TITLE);
    expect(screen.queryByText(tagsLoadingErrorMessage)).toBeNull();
    expect(loadMock).toHaveBeenCalledTimes(2);
  });

  it("searches tags without showing the full list for a blank query", async () => {
    const dinnerTag = { id: TAG_ID, name: TAG_NAME };
    const quickTag = { id: TAG_ID_2, name: TAG_NAME_2 };
    const searchTerm = "  DIN  ";
    const blankSearchTerm = "   ";

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest.spyOn(tagService, "loadTags").mockResolvedValue({ items: [dinnerTag, quickTag] });

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });
    const search = await screen.findByLabelText(SEARCH_TAGS_LABEL);

    expect(screen.queryByText(dinnerTag.name)).toBeNull();
    expect(screen.queryByText(quickTag.name)).toBeNull();

    await fireEvent.changeText(search, searchTerm);

    expect(search).toHaveDisplayValue(searchTerm);
    expect(screen.getByText(dinnerTag.name)).toBeTruthy();
    expect(screen.queryByText(quickTag.name)).toBeNull();

    await fireEvent.changeText(search, blankSearchTerm);

    expect(screen.queryByText(dinnerTag.name)).toBeNull();
    expect(screen.queryByText(TAGS_SEARCH_EMPTY_MESSAGE)).toBeNull();
  });

  it("distinguishes an unmatched search from having no available tags", async () => {
    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest.spyOn(tagService, "loadTags").mockResolvedValue({ items: [{ id: TAG_ID, name: TAG_NAME }] });

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });

    const search = await screen.findByLabelText(SEARCH_TAGS_LABEL);
    await fireEvent.changeText(search, TAG_NAME_3);

    expect(screen.getByText(TAGS_SEARCH_EMPTY_MESSAGE)).toBeTruthy();
    expect(screen.queryByText(TAGS_EMPTY_MESSAGE)).toBeNull();

    await fireEvent.changeText(search, TAG_NAME);
    expect(screen.getByText(TAG_NAME)).toBeTruthy();
    expect(screen.queryByText(TAGS_SEARCH_EMPTY_MESSAGE)).toBeNull();
  });

  it("limits suggestions after filtering so later tags remain searchable", async () => {
    const tags = Array.from({ length: 8 }, (_, index) => ({
      id: `tag-${index + 1}`,
      name: `Dinner ${index + 1}`,
    }));

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest.spyOn(tagService, "loadTags").mockResolvedValue({ items: tags });

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });

    const search = await screen.findByLabelText(SEARCH_TAGS_LABEL);
    await fireEvent.changeText(search, TAG_NAME);

    for (const tag of tags.slice(0, 5)) {
      expect(screen.getByText(tag.name)).toBeTruthy();
    }
    for (const tag of tags.slice(5)) {
      expect(screen.queryByText(tag.name)).toBeNull();
    }

    await fireEvent.changeText(search, "Dinner 8");

    expect(screen.getByText("Dinner 8")).toBeTruthy();
    expect(screen.queryByText("Dinner 1")).toBeNull();
  });

  it("selects multiple tags, clears search, and removes only the chosen chip", async () => {
    const quickTag = { id: TAG_ID_2, name: TAG_NAME_2 };
    const selectDinnerLabel = `Select tag ${TAG_NAME}`;
    const removeDinnerLabel = `Remove tag ${TAG_NAME}`;
    const selectQuickLabel = `Select tag ${quickTag.name}`;
    const removeQuickLabel = `Remove tag ${quickTag.name}`;

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest.spyOn(tagService, "loadTags").mockResolvedValue({
      items: [{ id: TAG_ID, name: TAG_NAME }, quickTag],
    });

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });

    const search = await screen.findByLabelText(SEARCH_TAGS_LABEL);
    await fireEvent.changeText(search, TAG_NAME);
    await fireEvent.press(screen.getByRole("button", { name: selectDinnerLabel }));

    expect(search).toHaveDisplayValue(EMPTY_TEXT);
    expect(screen.getByRole("button", { name: removeDinnerLabel })).toBeTruthy();
    expect(screen.queryByRole("button", { name: selectDinnerLabel })).toBeNull();

    await fireEvent.changeText(search, TAG_NAME);
    expect(screen.queryByRole("button", { name: selectDinnerLabel })).toBeNull();
    expect(screen.getAllByRole("button", { name: removeDinnerLabel })).toHaveLength(1);

    await fireEvent.changeText(search, quickTag.name);
    await fireEvent.press(screen.getByRole("button", { name: selectQuickLabel }));
    expect(search).toHaveDisplayValue(EMPTY_TEXT);
    expect(screen.getByRole("button", { name: removeDinnerLabel })).toBeTruthy();
    expect(screen.getByRole("button", { name: removeQuickLabel })).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: removeDinnerLabel }));
    expect(screen.queryByRole("button", { name: removeDinnerLabel })).toBeNull();
    expect(screen.getByRole("button", { name: removeQuickLabel })).toBeTruthy();

    await fireEvent.changeText(search, TAG_NAME);
    expect(screen.getByRole("button", { name: selectDinnerLabel })).toBeTruthy();
  });

  it("excludes selected tags before limiting suggestions", async () => {
    const tags = Array.from({ length: 6 }, (_, index) => ({
      id: `tag-${index + 1}`,
      name: `Dinner ${index + 1}`,
    }));

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest.spyOn(tagService, "loadTags").mockResolvedValue({ items: tags });

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });

    const search = await screen.findByLabelText(SEARCH_TAGS_LABEL);
    await fireEvent.changeText(search, "Dinner");
    await fireEvent.press(screen.getByRole("button", { name: "Select tag Dinner 1" }));
    await fireEvent.changeText(search, "Dinner");

    expect(screen.queryByRole("button", { name: "Select tag Dinner 1" })).toBeNull();
    for (const tag of tags.slice(1)) {
      expect(screen.getByRole("button", { name: `Select tag ${tag.name}` })).toBeTruthy();
    }
  });

  it("offers a trimmed create action even when the user has no tags", async () => {
    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });

    expect(await screen.findByText(TAGS_EMPTY_MESSAGE)).toBeTruthy();
    const search = await screen.findByLabelText(SEARCH_TAGS_LABEL);
    expect(screen.queryByRole("button", { name: /^Create tag / })).toBeNull();

    await fireEvent.changeText(search, `  ${TAG_NAME_3}  `);
    expect(search).toHaveDisplayValue(`  ${TAG_NAME_3}  `);
    expect(screen.getByRole("button", { name: `Create tag ${TAG_NAME_3}` })).toBeEnabled();

    await fireEvent.changeText(search, "   ");
    expect(screen.queryByRole("button", { name: /^Create tag / })).toBeNull();
  });

  it("hides creation for exact existing names, including selected tags, but allows partial matches", async () => {
    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest.spyOn(tagService, "loadTags").mockResolvedValue({ items: [{ id: TAG_ID, name: TAG_NAME }] });

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });

    const search = await screen.findByLabelText(SEARCH_TAGS_LABEL);
    await fireEvent.changeText(search, "  dinner  ");
    expect(screen.queryByRole("button", { name: /^Create tag / })).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: `Select tag ${TAG_NAME}` }));
    await fireEvent.changeText(search, TAG_NAME);
    expect(screen.queryByRole("button", { name: /^Create tag / })).toBeNull();

    await fireEvent.changeText(search, "Din");
    expect(screen.getByRole("button", { name: "Create tag Din" })).toBeEnabled();
  });

  it("enforces the tag name limit on trimmed text and clears feedback after correction", async () => {
    const validName = "a".repeat(50);
    const tooLongName = "a".repeat(51);
    const lengthError = "Tag names must be 50 characters or fewer.";

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });

    const search = await screen.findByLabelText(SEARCH_TAGS_LABEL);
    await fireEvent.changeText(search, tooLongName);
    expect(screen.getByText(lengthError)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Create tag / })).toBeNull();
    expect(screen.getByRole("button", { name: SAVE_RECIPE_TEXT })).toBeEnabled();

    await fireEvent.changeText(search, `  ${validName}  `);
    expect(screen.queryByText(lengthError)).toBeNull();
    expect(screen.getByRole("button", { name: `Create tag ${validName}` })).toBeEnabled();
  });

  it("creates a trimmed tag once, selects the returned tag, and includes it when saving", async () => {
    const savedTag: TagResponse = { id: TAG_ID_3, name: TAG_NAME_3 };
    const creatingTagMessage = "Creating tag...";
    let resolveCreation!: (tag: TagResponse) => void;
    const pendingCreation = new Promise<TagResponse>((resolve) => {
      resolveCreation = resolve;
    });

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    const createMock = jest.spyOn(tagService, "saveTag").mockReturnValue(pendingCreation);
    const saveMock = jest.spyOn(recipeService, "saveRecipe").mockResolvedValue(makeRecipeDetailResponse());

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });

    const search = await screen.findByLabelText(SEARCH_TAGS_LABEL);
    await fireEvent.changeText(screen.getByLabelText(RECIPE_TITLE_LABEL), RECIPE_TITLE);
    await fireEvent.changeText(search, `  ${TAG_NAME_3}  `);
    await fireEvent.press(screen.getByRole("button", { name: `Create tag ${TAG_NAME_3}` }));

    expect(createMock).toHaveBeenCalledWith(TAG_NAME_3);
    expect(screen.getByText(creatingTagMessage)).toBeTruthy();
    expect(screen.getByRole("button", { name: `Create tag ${TAG_NAME_3}` })).toBeDisabled();
    expect(search).toHaveProp("editable", false);
    expect(screen.getByRole("button", { name: SAVE_RECIPE_TEXT })).toBeDisabled();

    await fireEvent.press(screen.getByRole("button", { name: SAVE_RECIPE_TEXT }));
    expect(saveMock).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: `Create tag ${TAG_NAME_3}` }));
    expect(createMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveCreation(savedTag);
    });
    expect(await screen.findByRole("button", { name: `Remove tag ${TAG_NAME_3}` })).toBeTruthy();
    expect(search).toHaveDisplayValue(EMPTY_TEXT);
    expect(screen.queryByText(creatingTagMessage)).toBeNull();
    expect(screen.getByRole("button", { name: SAVE_RECIPE_TEXT })).toBeEnabled();
    expect(screen.queryByText(TAGS_EMPTY_MESSAGE)).toBeNull();
    expect(screen.getByLabelText(RECIPE_TITLE_LABEL)).toHaveDisplayValue(RECIPE_TITLE);

    await fireEvent.press(screen.getByRole("button", { name: SAVE_RECIPE_TEXT }));
    expect(saveMock).toHaveBeenCalledWith(expect.objectContaining({ tags: [TAG_NAME_3] }));
    expect(await screen.findByText(RECIPE_DETAIL_TEXT)).toBeTruthy();
  });

  it.each([
    {
      label: "network failure",
      error: new Error(PRIVATE_ERROR_MESSAGE),
      message: "Unable to create tag. Please try again.",
    },
    { label: "duplicate name", error: new ApiError(409), message: "A tag with this name already exists." },
  ])("preserves the draft after tag creation fails and allows retry: $label", async ({ error, message }) => {
    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest.spyOn(tagService, "loadTags").mockResolvedValue({ items: [{ id: TAG_ID, name: TAG_NAME }] });
    const createMock = jest
      .spyOn(tagService, "saveTag")
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce({ id: TAG_ID_3, name: TAG_NAME_3 });

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });

    const search = await screen.findByLabelText(SEARCH_TAGS_LABEL);
    await fireEvent.changeText(screen.getByLabelText(RECIPE_TITLE_LABEL), RECIPE_TITLE);
    await fireEvent.changeText(search, TAG_NAME);
    await fireEvent.press(screen.getByRole("button", { name: `Select tag ${TAG_NAME}` }));
    await fireEvent.changeText(search, TAG_NAME_3);
    await fireEvent.press(screen.getByRole("button", { name: `Create tag ${TAG_NAME_3}` }));

    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByRole("button", { name: SAVE_RECIPE_TEXT })).toBeEnabled();
    expect(screen.queryByText(error.message)).toBeNull();
    expect(search).toHaveDisplayValue(TAG_NAME_3);
    expect(screen.getByLabelText(RECIPE_TITLE_LABEL)).toHaveDisplayValue(RECIPE_TITLE);
    expect(screen.getByRole("button", { name: `Remove tag ${TAG_NAME}` })).toBeTruthy();
    expect(screen.getByRole("button", { name: `Create tag ${TAG_NAME_3}` })).toBeEnabled();

    await fireEvent.changeText(search, `${TAG_NAME_3} edited`);
    expect(screen.queryByText(message)).toBeNull();

    await fireEvent.changeText(search, TAG_NAME_3);
    await fireEvent.press(screen.getByRole("button", { name: `Create tag ${TAG_NAME_3}` }));
    expect(await screen.findByRole("button", { name: `Remove tag ${TAG_NAME_3}` })).toBeTruthy();
    expect(screen.getByRole("button", { name: `Remove tag ${TAG_NAME}` })).toBeTruthy();
    expect(screen.queryByText(message)).toBeNull();
    expect(createMock).toHaveBeenCalledTimes(2);
  });

  it("submits selected tag names while excluding removed tags and unselected search text", async () => {
    const quickTag = { id: TAG_ID_2, name: TAG_NAME_2 };
    const recipe = makeRecipeDetailResponse();

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest.spyOn(tagService, "loadTags").mockResolvedValue({
      items: [{ id: TAG_ID, name: TAG_NAME }, quickTag],
    });
    const saveMock = jest.spyOn(recipeService, "saveRecipe").mockResolvedValue(recipe);

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });
    const search = await screen.findByLabelText(SEARCH_TAGS_LABEL);
    for (const name of [TAG_NAME, quickTag.name]) {
      await fireEvent.changeText(search, name);
      await fireEvent.press(screen.getByRole("button", { name: `Select tag ${name}` }));
    }
    await fireEvent.press(screen.getByRole("button", { name: `Remove tag ${TAG_NAME}` }));
    await fireEvent.changeText(search, TAG_NAME);
    await fireEvent.changeText(screen.getByLabelText(RECIPE_TITLE_LABEL), RECIPE_TITLE);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_RECIPE_TEXT }));

    expect(saveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: RECIPE_TITLE,
        tags: [quickTag.name],
      }),
    );
    expect(await screen.findByText(RECIPE_DETAIL_TEXT)).toBeTruthy();
  });

  it("preserves selected tags and recipe text after a failed save and resubmits them", async () => {
    const saveErrorMessage = "Unable to save recipe. Please try again.";
    const recipe = makeRecipeDetailResponse();

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest.spyOn(tagService, "loadTags").mockResolvedValue({ items: [{ id: TAG_ID, name: TAG_NAME }] });
    const saveMock = jest
      .spyOn(recipeService, "saveRecipe")
      .mockRejectedValueOnce(new Error("Network failure"))
      .mockResolvedValueOnce(recipe);

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });
    const search = await screen.findByLabelText(SEARCH_TAGS_LABEL);
    await fireEvent.changeText(search, TAG_NAME);
    await fireEvent.press(screen.getByRole("button", { name: `Select tag ${TAG_NAME}` }));
    await fireEvent.changeText(screen.getByLabelText(RECIPE_TITLE_LABEL), RECIPE_TITLE);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_RECIPE_TEXT }));
    await screen.findByText(saveErrorMessage);

    expect(screen.getByRole("button", { name: `Remove tag ${TAG_NAME}` })).toBeTruthy();
    expect(screen.getByLabelText(RECIPE_TITLE_LABEL)).toHaveDisplayValue(RECIPE_TITLE);
    expect(saveMock).toHaveBeenNthCalledWith(1, expect.objectContaining({ tags: [TAG_NAME] }));

    await fireEvent.press(screen.getByRole("button", { name: SAVE_RECIPE_TEXT }));
    expect(saveMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        title: RECIPE_TITLE,
        tags: [TAG_NAME],
      }),
    );
    expect(await screen.findByText(RECIPE_DETAIL_TEXT)).toBeTruthy();
  });

  it("saves a new recipe and opens its detail screen", async () => {
    const description = "A comforting recipe.\nServe with friends.";
    const sourceUrl = "https://example.com/recipe?lang=en#ingredients";
    const imageUrl = "https://images.example.com/soup?size=large";
    const recipe = makeRecipeDetailResponse({ title: RECIPE_TITLE, description });
    const ingredientLabel = "Ingredient 1";
    const ingredient1 = "2 cups flour";
    const stepLabel = "Step 1";
    const step1 = "Mix the ingredients.";
    const tipLabel = "Tip 1";
    const tip1 = "Serve warm";
    const user = makeUserResponse();

    jest.spyOn(session, "restoreSession").mockResolvedValue(user);
    const saveMock = jest.spyOn(recipeService, "saveRecipe").mockResolvedValue(recipe);

    const { navigation } = await renderRouteNavigation(CREATE_RECIPE_PATH, {
      createRecipe: NewRecipeScreen,
    });

    await fireEvent.changeText(await screen.findByLabelText(RECIPE_TITLE_LABEL), recipe.title);
    await fireEvent.changeText(screen.getByLabelText(ingredientLabel), ingredient1);
    await fireEvent.changeText(screen.getByLabelText(stepLabel), step1);
    await fireEvent.changeText(screen.getByLabelText(tipLabel), tip1);
    await fireEvent.changeText(screen.getByLabelText("Prep time (minutes)"), "10");
    await fireEvent.changeText(screen.getByLabelText("Cook time (minutes)"), "0");
    await fireEvent.changeText(screen.getByLabelText("Total time (minutes)"), "30");
    await fireEvent.changeText(screen.getByLabelText("Servings or yield quantity"), "1.5");
    await fireEvent.changeText(screen.getByLabelText("Yield unit (optional)"), "loaves");
    await fireEvent.changeText(screen.getByLabelText("Description (optional)"), description);
    await fireEvent.changeText(screen.getByLabelText("Original recipe URL (optional)"), sourceUrl);
    await fireEvent.changeText(screen.getByLabelText("Image URL (optional)"), imageUrl);
    await fireEvent(screen.getByRole("switch", { name: "Favorite" }), "valueChange", true);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_RECIPE_TEXT }));

    expect(saveMock).toHaveBeenCalledWith({
      title: recipe.title,
      tags: [],
      description,
      source_url: sourceUrl,
      image_url: imageUrl,
      is_favorite: true,
      ingredients: [{ position: 1, original_text: ingredient1 }],
      steps: [{ position: 1, instruction: step1 }],
      tips: [{ position: 1, tip: tip1 }],
      prep_time_minutes: 10,
      cook_time_minutes: 0,
      total_time_minutes: 30,
      base_servings: 1.5,
      servings_unit: "loaves",
    });
    expect(await screen.findByText(RECIPE_DETAIL_TEXT)).toBeTruthy();
    expect(navigation.getPathname()).toBe(`/recipes/${recipe.id}`);
  });

  it("stays on recipe creation when saving fails", async () => {
    const NETWORK_ERROR_MESSAGE = "Network failure";
    const user = makeUserResponse();
    const error = new Error(NETWORK_ERROR_MESSAGE);
    const saveErrorMessage = "Unable to save recipe. Please try again.";

    jest.spyOn(session, "restoreSession").mockResolvedValue(user);
    jest.spyOn(recipeService, "saveRecipe").mockRejectedValue(error);

    const { navigation } = await renderRouteNavigation(CREATE_RECIPE_PATH, {
      createRecipe: NewRecipeScreen,
    });

    await fireEvent.changeText(await screen.findByLabelText(RECIPE_TITLE_LABEL), RECIPE_TITLE);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_RECIPE_TEXT }));

    await screen.findByText(saveErrorMessage);

    expect(navigation.getPathname()).toBe(CREATE_RECIPE_PATH);
  });

  it("protects the edit route from signed-out users", async () => {
    jest.spyOn(session, "restoreSession").mockResolvedValue(null);
    const loadMock = jest.spyOn(recipeService, "loadRecipe");

    const { navigation } = await renderRouteNavigation(`/recipes/${RECIPE_ID}/edit`);

    expect(await screen.findByText(LOGIN_TEXT)).toBeTruthy();
    expect(navigation.getPathname()).toBe(LOGIN_PATH);
    expect(loadMock).not.toHaveBeenCalled();
  });

  it("opens the selected recipe editor from detail and shows the saved title afterward", async () => {
    const editedTitle = "Updated soup";
    const editRecipeButtonLabel = "Edit recipe";
    const recipe = makeRecipeDetailResponse({ id: RECIPE_ID, title: RECIPE_TITLE });
    const updated = makeRecipeDetailResponse({ id: RECIPE_ID, title: editedTitle });

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    const loadMock = jest.spyOn(recipeService, "loadRecipe").mockResolvedValue(recipe);
    const saveMock = jest.spyOn(recipeService, "saveRecipeChanges").mockImplementation(async () => {
      loadMock.mockResolvedValue(updated);
      return updated;
    });

    const { navigation } = await renderRouteNavigation(INDEX_PATH, { detail: RecipeDetailRoute });

    await screen.findByText(LIBRARY_TEXT);
    await act(async () => {
      router.push(RECIPE_DETAIL_PATH);
    });

    await screen.findByText(RECIPE_TITLE);
    await fireEvent.press(screen.getByRole("button", { name: editRecipeButtonLabel }));

    expect(await screen.findByLabelText(RECIPE_TITLE_LABEL)).toHaveDisplayValue(RECIPE_TITLE);
    expect(navigation.getPathname()).toBe(`/recipes/${RECIPE_ID}/edit`);

    await fireEvent.changeText(screen.getByLabelText(RECIPE_TITLE_LABEL), `  ${editedTitle}  `);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_CHANGES_LABEL }));

    expect(await screen.findByText(updated.title)).toBeTruthy();
    expect(navigation.getPathname()).toBe(RECIPE_DETAIL_PATH);
    expect(saveMock).toHaveBeenCalledWith(RECIPE_ID, {
      title: updated.title,
      description: null,
      prep_time_minutes: null,
      cook_time_minutes: null,
      total_time_minutes: null,
      base_servings: null,
      servings_unit: null,
      image_url: null,
      is_favorite: false,
      ingredients: [],
      steps: [],
      tips: [],
      tags: [],
    });

    await act(async () => {
      router.back();
    });
    expect(await screen.findByText(LIBRARY_TEXT)).toBeTruthy();
    expect(navigation.getPathname()).toBe(INDEX_PATH);
  });

  it("stays on edit with entered text after a failed save", async () => {
    const unsavedTitle = "Unsaved title";
    const editPath = `/recipes/${RECIPE_ID}/edit`;
    const saveErrorMessage = "Unable to save changes. Please try again.";

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest.spyOn(recipeService, "loadRecipe").mockResolvedValue(makeRecipeDetailResponse({ id: RECIPE_ID }));
    jest.spyOn(recipeService, "saveRecipeChanges").mockRejectedValue(new Error(PRIVATE_ERROR_MESSAGE));

    const { navigation } = await renderRouteNavigation(editPath);

    await fireEvent.changeText(await screen.findByLabelText(RECIPE_TITLE_LABEL), unsavedTitle);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_CHANGES_LABEL }));

    expect(await screen.findByText(saveErrorMessage)).toBeTruthy();
    expect(screen.getByLabelText(RECIPE_TITLE_LABEL)).toHaveDisplayValue(unsavedTitle);
    expect(navigation.getPathname()).toBe(editPath);
  });

  it("returns to detail after saving when edit was opened directly", async () => {
    const updated = makeRecipeDetailResponse({ id: RECIPE_ID, title: "Direct edit saved" });

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    const loadMock = jest
      .spyOn(recipeService, "loadRecipe")
      .mockResolvedValue(makeRecipeDetailResponse({ id: RECIPE_ID }));
    jest.spyOn(recipeService, "saveRecipeChanges").mockImplementation(async () => {
      loadMock.mockResolvedValue(updated);
      return updated;
    });

    const { navigation } = await renderRouteNavigation(`/recipes/${RECIPE_ID}/edit`, { detail: RecipeDetailRoute });

    await fireEvent.changeText(await screen.findByLabelText(RECIPE_TITLE_LABEL), updated.title);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_CHANGES_LABEL }));

    expect(await screen.findByText(updated.title)).toBeTruthy();
    expect(navigation.getPathname()).toBe(RECIPE_DETAIL_PATH);
  });

  it("locks creation-screen tag controls during recipe saving and restores them after failure", async () => {
    let rejectSave!: (error: Error) => void;
    const pendingSave = new Promise<ReturnType<typeof makeRecipeDetailResponse>>((_, reject) => {
      rejectSave = reject;
    });
    const searchTerm = "Qui";

    jest.spyOn(session, "restoreSession").mockResolvedValue(makeUserResponse());
    jest.spyOn(tagService, "loadTags").mockResolvedValue({
      items: [
        { id: TAG_ID, name: TAG_NAME },
        { id: TAG_ID_2, name: TAG_NAME_2 },
      ],
    });
    const createMock = jest.spyOn(tagService, "saveTag").mockResolvedValue({ id: TAG_ID_3, name: searchTerm });
    const saveMock = jest
      .spyOn(recipeService, "saveRecipe")
      .mockReturnValueOnce(pendingSave)
      .mockResolvedValueOnce(makeRecipeDetailResponse({ id: RECIPE_ID }));

    await renderRouteNavigation(CREATE_RECIPE_PATH, { createRecipe: NewRecipeScreen });

    const search = await screen.findByLabelText(SEARCH_TAGS_LABEL);
    await fireEvent.changeText(screen.getByLabelText(RECIPE_TITLE_LABEL), RECIPE_TITLE);
    await fireEvent.changeText(search, TAG_NAME);
    await fireEvent.press(screen.getByRole("button", { name: `Select tag ${TAG_NAME}` }));
    await fireEvent.changeText(search, searchTerm);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_RECIPE_TEXT }));
    expect(search).toHaveProp("editable", false);
    expect(screen.getByRole("button", { name: `Remove tag ${TAG_NAME}` })).toBeDisabled();
    expect(screen.getByRole("button", { name: `Select tag ${TAG_NAME_2}` })).toBeDisabled();
    expect(screen.getByRole("button", { name: `Create tag ${searchTerm}` })).toBeDisabled();

    await fireEvent.press(screen.getByRole("button", { name: `Remove tag ${TAG_NAME}` }));
    await fireEvent.press(screen.getByRole("button", { name: `Select tag ${TAG_NAME_2}` }));
    await fireEvent.press(screen.getByRole("button", { name: `Create tag ${searchTerm}` }));
    expect(createMock).not.toHaveBeenCalled();
    expect(saveMock).toHaveBeenCalledWith(expect.objectContaining({ tags: [TAG_NAME] }));

    await act(async () => {
      rejectSave(new Error(PRIVATE_ERROR_MESSAGE));
    });
    expect(search).toHaveProp("editable", true);
    expect(search).toHaveDisplayValue(searchTerm);
    expect(screen.getByLabelText(RECIPE_TITLE_LABEL)).toHaveDisplayValue(RECIPE_TITLE);
    expect(screen.getByRole("button", { name: `Remove tag ${TAG_NAME}` })).toBeEnabled();
    expect(screen.getByRole("button", { name: `Select tag ${TAG_NAME_2}` })).toBeEnabled();
    expect(screen.getByRole("button", { name: `Create tag ${searchTerm}` })).toBeEnabled();

    await fireEvent.press(screen.getByRole("button", { name: `Select tag ${TAG_NAME_2}` }));
    await fireEvent.press(screen.getByRole("button", { name: SAVE_RECIPE_TEXT }));
    expect(saveMock).toHaveBeenNthCalledWith(2, expect.objectContaining({ tags: [TAG_NAME, TAG_NAME_2] }));
    expect(await screen.findByText(RECIPE_DETAIL_TEXT)).toBeTruthy();
  });
});
