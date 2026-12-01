import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { makeRecipeDetailResponse } from "@/test/fixtures/recipes";
import * as noteService from "@/notes/note-service";

import { RecipeDetailScreen } from "../recipe-detail-screen";
import * as recipeService from "../recipe-service";

const ADD_FAVORITE_LABEL = "Add to favorites";
const ADD_NOTE_LABEL = "Add note";
const CANCEL_LABEL = "Cancel";
const CONFIRMATION_MESSAGE = "Delete this recipe and its personal notes? This cannot be undone.";
const DELETE_LABEL = "Delete recipe";
const DELETE_NOTE_1_LABEL = "Delete note 1";
const DELETE_NOTE_LABEL = "Delete note";
const EDIT_NOTE_1_LABEL = "Edit note 1";
const EDIT_RECIPE_LABEL = "Edit recipe";
const PERSONAL_NOTE_LABEL = "Personal note";
const RECIPE_ID = "recipe-one";
const SAVE_NOTE_LABEL = "Save note";
const UNSAVED_NOTE_TEXT = "Unsaved note";

const NOTE_1 = { id: "note-one", note: "Use herbs." };

const unavailableError = () => new Error("Unavailable");
const renderDetail = async () => {
  const recipe = makeRecipeDetailResponse({ id: RECIPE_ID, is_favorite: false });

  const loadMock = jest.spyOn(recipeService, "loadRecipe").mockResolvedValue(recipe);
  const removeMock = jest.spyOn(recipeService, "removeRecipe").mockResolvedValue(undefined);
  const onDeleted = jest.fn();
  const onEdit = jest.fn();

  await render(<RecipeDetailScreen recipeId={RECIPE_ID} onDeleted={onDeleted} onEdit={onEdit} />);

  await screen.findByRole("button", { name: DELETE_LABEL });

  return { loadMock, removeMock, onDeleted, onEdit };
};

describe("RecipeDetailScreen deletion", () => {
  beforeEach(() => {
    jest.spyOn(noteService, "loadNotes").mockResolvedValue([]);
  });

  it("keeps deletion locked until both overlapping note mutations finish", async () => {
    const createdNote = { id: "note-two", note: "New note" };

    jest.mocked(noteService.loadNotes).mockResolvedValue([NOTE_1]);
    let resolveCreate!: (value: typeof createdNote) => void;
    let resolveUpdate!: (value: typeof NOTE_1) => void;
    jest.spyOn(noteService, "saveNote").mockReturnValueOnce(
      new Promise((resolve) => {
        resolveCreate = resolve;
      }),
    );
    jest.spyOn(noteService, "saveNoteChanges").mockReturnValueOnce(
      new Promise((resolve) => {
        resolveUpdate = resolve;
      }),
    );

    const { removeMock } = await renderDetail();

    await fireEvent.changeText(await screen.findByLabelText(PERSONAL_NOTE_LABEL), createdNote.note);
    try {
      await fireEvent.press(screen.getByRole("button", { name: ADD_NOTE_LABEL }));
      await fireEvent.press(screen.getByRole("button", { name: EDIT_NOTE_1_LABEL }));
      await fireEvent.press(screen.getByRole("button", { name: SAVE_NOTE_LABEL }));
      expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeDisabled();

      await act(async () => {
        resolveCreate(createdNote);
      });
      expect(await screen.findByText(createdNote.note)).toBeTruthy();
      expect(screen.getByRole("button", { name: SAVE_NOTE_LABEL })).toBeDisabled();
      expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeDisabled();

      await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
      expect(screen.queryByText(CONFIRMATION_MESSAGE)).toBeNull();
      expect(removeMock).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        resolveCreate(createdNote);
        resolveUpdate(NOTE_1);
      });
    }
    expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeEnabled();
    expect(screen.getByText(NOTE_1.note)).toBeTruthy();
    expect(screen.getByText(createdNote.note)).toBeTruthy();
  });

  it("does not unlock deletion when favorite saving finishes before a note request", async () => {
    const removeFavoriteLabel = "Remove from favorites";

    let resolveNote!: (value: typeof NOTE_1) => void;
    jest.spyOn(noteService, "saveNote").mockReturnValueOnce(
      new Promise((resolve) => {
        resolveNote = resolve;
      }),
    );
    jest
      .spyOn(recipeService, "updateRecipeFavorite")
      .mockResolvedValue(makeRecipeDetailResponse({ id: RECIPE_ID, is_favorite: true }));

    const { removeMock } = await renderDetail();

    await fireEvent.changeText(await screen.findByLabelText(PERSONAL_NOTE_LABEL), NOTE_1.note);
    try {
      await fireEvent.press(screen.getByRole("button", { name: ADD_NOTE_LABEL }));
      await fireEvent.press(screen.getByRole("button", { name: ADD_FAVORITE_LABEL }));
      expect(await screen.findByRole("button", { name: removeFavoriteLabel })).toBeEnabled();
      expect(screen.getByRole("button", { name: ADD_NOTE_LABEL })).toBeDisabled();
      expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeDisabled();

      await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
      expect(removeMock).not.toHaveBeenCalled();
      expect(screen.queryByText(CONFIRMATION_MESSAGE)).toBeNull();
    } finally {
      await act(async () => {
        resolveNote(NOTE_1);
      });
    }
    expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeEnabled();
  });

  it.each(["editing", "confirming note deletion"])("preserves an open note control while %s", async (mode) => {
    const editNoteLabel = "Edit personal note";
    const deleteConfirmationMessage = "Delete this note? This cannot be undone.";
    const unsavedEditText = "Unsaved edit";

    jest.mocked(noteService.loadNotes).mockResolvedValue([NOTE_1]);

    await renderDetail();

    await screen.findByRole("button", { name: EDIT_NOTE_1_LABEL });
    if (mode === "editing") {
      await fireEvent.press(screen.getByRole("button", { name: EDIT_NOTE_1_LABEL }));
      await fireEvent.changeText(screen.getByLabelText(editNoteLabel), unsavedEditText);
    } else {
      await fireEvent.press(screen.getByRole("button", { name: DELETE_NOTE_1_LABEL }));
    }
    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
    const noteAction = mode === "editing" ? SAVE_NOTE_LABEL : DELETE_NOTE_LABEL;
    expect(screen.getByRole("button", { name: noteAction })).toBeDisabled();

    // Recipe confirmation precedes the still-mounted note control in the screen.
    const [recipeCancel, noteCancel] = screen.getAllByRole("button", { name: CANCEL_LABEL });
    expect(recipeCancel).toBeEnabled();
    expect(noteCancel).toBeDisabled();

    if (mode === "editing") {
      expect(screen.getByLabelText(editNoteLabel)).toBeDisabled();
      expect(screen.getByLabelText(editNoteLabel)).toHaveDisplayValue(unsavedEditText);
    }

    await fireEvent.press(recipeCancel);
    expect(screen.getByRole("button", { name: noteAction })).toBeEnabled();
    expect(screen.getByRole("button", { name: CANCEL_LABEL })).toBeEnabled();
    if (mode === "editing") {
      expect(screen.getByLabelText(editNoteLabel)).toHaveDisplayValue(unsavedEditText);
      expect(screen.getByLabelText(editNoteLabel)).toBeEnabled();
    } else {
      expect(screen.getByText(deleteConfirmationMessage)).toBeTruthy();
    }
    expect(noteService.loadNotes).toHaveBeenCalledTimes(1);
  });

  it.each(["create", "update", "delete"] as const)(
    "blocks recipe editing and deletion during a pending note %s and unlocks after failure",
    async (operation) => {
      const note = NOTE_1;
      const noteText = "New note";

      jest.mocked(noteService.loadNotes).mockResolvedValue([note]);
      let rejectRequest!: (reason: Error) => void;
      const pending = new Promise<never>((_resolve, reject) => {
        rejectRequest = reject;
      });
      const requestMock =
        operation === "create"
          ? jest.spyOn(noteService, "saveNote").mockReturnValueOnce(pending)
          : operation === "update"
            ? jest.spyOn(noteService, "saveNoteChanges").mockReturnValueOnce(pending)
            : jest.spyOn(noteService, "removeNote").mockReturnValueOnce(pending);

      const { removeMock, onDeleted, onEdit } = await renderDetail();

      await screen.findByLabelText(PERSONAL_NOTE_LABEL);

      let action: string;
      let errorMessage: string;
      if (operation === "create") {
        await fireEvent.changeText(screen.getByLabelText(PERSONAL_NOTE_LABEL), noteText);
        action = ADD_NOTE_LABEL;
        errorMessage = "Unable to add note. Please try again.";
      } else if (operation === "update") {
        await fireEvent.press(screen.getByRole("button", { name: EDIT_NOTE_1_LABEL }));
        action = SAVE_NOTE_LABEL;
        errorMessage = "Unable to update note. Please try again.";
      } else {
        await fireEvent.press(screen.getByRole("button", { name: DELETE_NOTE_1_LABEL }));
        action = DELETE_NOTE_LABEL;
        errorMessage = "Unable to delete note. Please try again.";
      }

      try {
        await fireEvent.press(screen.getByRole("button", { name: action }));
        expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeDisabled();
        expect(screen.getByRole("button", { name: EDIT_RECIPE_LABEL })).toBeDisabled();
        expect(screen.getByRole("button", { name: ADD_FAVORITE_LABEL })).toBeEnabled();

        await fireEvent.press(screen.getByRole("button", { name: EDIT_RECIPE_LABEL }));
        await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
        expect(screen.queryByText(CONFIRMATION_MESSAGE)).toBeNull();
        expect(requestMock).toHaveBeenCalledTimes(1);
        expect(removeMock).not.toHaveBeenCalled();
        expect(onDeleted).not.toHaveBeenCalled();
        expect(onEdit).not.toHaveBeenCalled();
      } finally {
        await act(async () => {
          rejectRequest(unavailableError());
        });
      }
      expect(await screen.findByText(errorMessage)).toBeTruthy();
      expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeEnabled();
      expect(screen.getByRole("button", { name: EDIT_RECIPE_LABEL })).toBeEnabled();
    },
  );

  it("locks edit, favorite, and note actions while confirming and restores them on Cancel", async () => {
    jest.mocked(noteService.loadNotes).mockResolvedValue([NOTE_1]);
    const favoriteMock = jest.spyOn(recipeService, "updateRecipeFavorite");
    const saveNoteMock = jest.spyOn(noteService, "saveNote");

    const { onEdit } = await renderDetail();

    await fireEvent.changeText(await screen.findByLabelText(PERSONAL_NOTE_LABEL), UNSAVED_NOTE_TEXT);
    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));

    expect(screen.getByLabelText(PERSONAL_NOTE_LABEL)).toBeDisabled();
    for (const name of [
      EDIT_RECIPE_LABEL,
      ADD_FAVORITE_LABEL,
      ADD_NOTE_LABEL,
      EDIT_NOTE_1_LABEL,
      DELETE_NOTE_1_LABEL,
    ]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
      await fireEvent.press(screen.getByRole("button", { name }));
    }
    expect(onEdit).not.toHaveBeenCalled();
    expect(favoriteMock).not.toHaveBeenCalled();
    expect(saveNoteMock).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: CANCEL_LABEL }));
    expect(screen.getByLabelText(PERSONAL_NOTE_LABEL)).toHaveDisplayValue(UNSAVED_NOTE_TEXT);
    expect(screen.getByLabelText(PERSONAL_NOTE_LABEL)).toBeEnabled();
    for (const name of [
      EDIT_RECIPE_LABEL,
      ADD_FAVORITE_LABEL,
      ADD_NOTE_LABEL,
      EDIT_NOTE_1_LABEL,
      DELETE_NOTE_1_LABEL,
    ]) {
      expect(screen.getByRole("button", { name })).toBeEnabled();
    }
  });

  it("blocks notes retry while confirming deletion and allows it after Cancel", async () => {
    const retryNotesLabel = "Retry notes";

    jest.mocked(noteService.loadNotes).mockRejectedValueOnce(unavailableError());

    await renderDetail();

    await screen.findByRole("button", { name: retryNotesLabel });
    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
    expect(screen.getByRole("button", { name: retryNotesLabel })).toBeDisabled();

    await fireEvent.press(screen.getByRole("button", { name: retryNotesLabel }));
    expect(noteService.loadNotes).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole("button", { name: CANCEL_LABEL }));
    await fireEvent.press(screen.getByRole("button", { name: retryNotesLabel }));
    expect(await screen.findByLabelText(PERSONAL_NOTE_LABEL)).toBeTruthy();
    expect(noteService.loadNotes).toHaveBeenCalledTimes(2);
  });

  it("prevents opening deletion until an in-flight favorite update finishes", async () => {
    let resolveFavorite!: (recipe: ReturnType<typeof makeRecipeDetailResponse>) => void;
    jest.spyOn(recipeService, "updateRecipeFavorite").mockReturnValue(
      new Promise((resolve) => {
        resolveFavorite = resolve;
      }),
    );

    await renderDetail();

    // Deliberately do not await the event's returned save promise while inspecting pending UI.
    const pressFavorite = fireEvent.press(screen.getByRole("button", { name: ADD_FAVORITE_LABEL }));
    try {
      await waitFor(() => expect(screen.getByRole("button", { name: ADD_FAVORITE_LABEL })).toBeDisabled());
      expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeDisabled();

      await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
      expect(screen.queryByText(CONFIRMATION_MESSAGE)).toBeNull();
    } finally {
      await act(async () => {
        resolveFavorite(makeRecipeDetailResponse({ id: RECIPE_ID, is_favorite: true }));
      });
      await pressFavorite;
    }
    expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeEnabled();
  });

  it("opens confirmation without deleting and Cancel preserves creation input", async () => {
    const { loadMock, removeMock, onDeleted } = await renderDetail();

    await fireEvent.changeText(await screen.findByLabelText(PERSONAL_NOTE_LABEL), UNSAVED_NOTE_TEXT);
    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));

    expect(screen.getByText(CONFIRMATION_MESSAGE)).toBeTruthy();
    expect(removeMock).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: CANCEL_LABEL }));
    expect(screen.queryByText(CONFIRMATION_MESSAGE)).toBeNull();
    expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeEnabled();
    expect(screen.getByLabelText(PERSONAL_NOTE_LABEL)).toHaveDisplayValue(UNSAVED_NOTE_TEXT);
    expect(loadMock).toHaveBeenCalledTimes(1);
    expect(removeMock).not.toHaveBeenCalled();
  });

  it("deletes the loaded recipe and notifies the parent after success without refetching", async () => {
    const { loadMock, removeMock, onDeleted } = await renderDetail();

    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(onDeleted).toHaveBeenCalledWith();
    expect(removeMock).toHaveBeenCalledTimes(1);
    expect(removeMock).toHaveBeenCalledWith(RECIPE_ID);
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it("does not notify the parent after failure and allows retry", async () => {
    const deleteErrorMessage = "Unable to delete recipe. Please try again.";
    const privateErrorMessage = "Private failure";

    const { removeMock, onDeleted } = await renderDetail();

    removeMock.mockRejectedValueOnce(new Error(privateErrorMessage));

    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));

    expect(await screen.findByText(deleteErrorMessage)).toBeTruthy();
    expect(screen.queryByText(privateErrorMessage)).toBeNull();
    expect(screen.getByText(CONFIRMATION_MESSAGE)).toBeTruthy();
    expect(onDeleted).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(removeMock).toHaveBeenCalledTimes(2);
    expect(removeMock).toHaveBeenLastCalledWith(RECIPE_ID);
  });

  it("does not offer deletion without a parent success callback", async () => {
    const recipe = makeRecipeDetailResponse({ id: RECIPE_ID });

    jest.spyOn(recipeService, "loadRecipe").mockResolvedValue(recipe);

    await render(<RecipeDetailScreen recipeId={RECIPE_ID} />);

    await screen.findByText(recipe.title);

    expect(screen.queryByRole("button", { name: DELETE_LABEL })).toBeNull();
  });
});
