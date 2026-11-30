import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import type { NoteResponse } from "@/types/note";

import { RecipeNotesSection } from "../recipe-notes-section";
import * as noteService from "../note-service";

const CANCEL_LABEL = "Cancel";
const CONFIRMATION_MESSAGE = "Delete this note? This cannot be undone.";
const DELETE_ERROR_MESSAGE = "Unable to delete note. Please try again.";
const DELETE_LABEL = "Delete note";
const DELETE_NOTE_1_LABEL = "Delete note 1";
const DELETE_NOTE_2_LABEL = "Delete note 2";
const EDIT_NOTE_1_LABEL = "Edit note 1";
const EDIT_NOTE_2_LABEL = "Edit note 2";
const PERSONAL_NOTE_LABEL = "Personal note";
const RECIPE_ID = "recipe-one";
const UNSAVED_NOTE_TEXT = "Unsaved new note";

const FIRST_NOTE = { id: "note-one", note: "Use fresh herbs." };
const SECOND_NOTE = { id: "note-two", note: "Double the sauce." };

const renderSection = async (notes: NoteResponse[] = [FIRST_NOTE, SECOND_NOTE]) => {
  const loadMock = jest.spyOn(noteService, "loadNotes").mockResolvedValue(notes);
  const removeMock = jest.spyOn(noteService, "removeNote").mockResolvedValue(undefined);

  await render(<RecipeNotesSection recipeId={RECIPE_ID} />);
  await screen.findByText(FIRST_NOTE.note);

  return { loadMock, removeMock };
};

describe("RecipeNotesSection deletion", () => {
  it("keeps notes visible and blocks conflicting actions until deletion completes", async () => {
    const { loadMock, removeMock } = await renderSection();

    let resolveDelete!: () => void;
    removeMock.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveDelete = resolve;
      }),
    );
    await fireEvent.press(screen.getByRole("button", { name: DELETE_NOTE_1_LABEL }));

    try {
      await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
      expect(screen.getByText("Deleting…")).toBeTruthy();
      expect(screen.getByText(FIRST_NOTE.note)).toBeTruthy();
      expect(screen.getByText(SECOND_NOTE.note)).toBeTruthy();
      for (const name of [DELETE_LABEL, CANCEL_LABEL, EDIT_NOTE_2_LABEL, DELETE_NOTE_2_LABEL]) {
        expect(screen.getByRole("button", { name })).toBeDisabled();
        await fireEvent.press(screen.getByRole("button", { name }));
      }
      expect(removeMock).toHaveBeenCalledTimes(1);
      expect(removeMock).toHaveBeenCalledWith(RECIPE_ID, FIRST_NOTE.id);
      expect(screen.getByText(CONFIRMATION_MESSAGE)).toBeTruthy();
      expect(screen.queryByLabelText("Edit personal note")).toBeNull();
    } finally {
      await act(async () => {
        resolveDelete();
      });
    }

    await waitFor(() => expect(screen.queryByText(FIRST_NOTE.note)).toBeNull());
    expect(screen.getByText(SECOND_NOTE.note)).toBeTruthy();
    expect(screen.queryByText(CONFIRMATION_MESSAGE)).toBeNull();
    expect(screen.getByRole("button", { name: EDIT_NOTE_1_LABEL })).toBeEnabled();
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it("preserves notes and creation input after failure, then removes only the retried note", async () => {
    const privateErrorMessage = "Private deletion failure";

    const { loadMock, removeMock } = await renderSection();

    removeMock.mockRejectedValueOnce(new Error(privateErrorMessage));
    await fireEvent.changeText(screen.getByLabelText(PERSONAL_NOTE_LABEL), UNSAVED_NOTE_TEXT);
    await fireEvent.press(screen.getByRole("button", { name: DELETE_NOTE_2_LABEL }));
    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));

    expect(await screen.findByText(DELETE_ERROR_MESSAGE)).toBeTruthy();
    expect(screen.queryByText(privateErrorMessage)).toBeNull();
    expect(screen.getByText(FIRST_NOTE.note)).toBeTruthy();
    expect(screen.getByText(SECOND_NOTE.note)).toBeTruthy();
    expect(screen.getByText(CONFIRMATION_MESSAGE)).toBeTruthy();
    expect(screen.getByLabelText(PERSONAL_NOTE_LABEL)).toHaveDisplayValue(UNSAVED_NOTE_TEXT);
    expect(screen.getByRole("button", { name: CANCEL_LABEL })).toBeEnabled();
    expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeEnabled();

    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
    await waitFor(() => expect(screen.queryByText(SECOND_NOTE.note)).toBeNull());
    expect(screen.getByText(FIRST_NOTE.note)).toBeTruthy();
    expect(screen.queryByText(DELETE_ERROR_MESSAGE)).toBeNull();
    expect(screen.queryByText(CONFIRMATION_MESSAGE)).toBeNull();
    expect(screen.getByLabelText(PERSONAL_NOTE_LABEL)).toHaveDisplayValue(UNSAVED_NOTE_TEXT);
    expect(removeMock).toHaveBeenCalledTimes(2);
    expect(removeMock).toHaveBeenNthCalledWith(1, RECIPE_ID, SECOND_NOTE.id);
    expect(removeMock).toHaveBeenNthCalledWith(2, RECIPE_ID, SECOND_NOTE.id);
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it("allows Cancel after failure and reopens confirmation without stale feedback", async () => {
    const { loadMock, removeMock } = await renderSection();

    removeMock.mockRejectedValueOnce(new Error("Unavailable"));
    await fireEvent.press(screen.getByRole("button", { name: DELETE_NOTE_1_LABEL }));
    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
    expect(await screen.findByText(DELETE_ERROR_MESSAGE)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: CANCEL_LABEL }));
    expect(screen.queryByText(CONFIRMATION_MESSAGE)).toBeNull();
    expect(screen.getByText(FIRST_NOTE.note)).toBeTruthy();
    expect(screen.getByText(SECOND_NOTE.note)).toBeTruthy();
    expect(screen.getByRole("button", { name: EDIT_NOTE_1_LABEL })).toBeEnabled();

    await fireEvent.press(screen.getByRole("button", { name: DELETE_NOTE_1_LABEL }));
    expect(screen.getByText(CONFIRMATION_MESSAGE)).toBeTruthy();
    expect(screen.queryByText(DELETE_ERROR_MESSAGE)).toBeNull();
    expect(removeMock).toHaveBeenCalledTimes(1);
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it("shows one confirmation without deleting and Cancel preserves notes and creation input", async () => {
    const { loadMock, removeMock } = await renderSection();

    await fireEvent.changeText(screen.getByLabelText(PERSONAL_NOTE_LABEL), UNSAVED_NOTE_TEXT);
    await fireEvent.press(screen.getByRole("button", { name: DELETE_NOTE_1_LABEL }));

    expect(screen.getByText(CONFIRMATION_MESSAGE)).toBeTruthy();
    expect(screen.getByText(FIRST_NOTE.note)).toBeTruthy();
    expect(screen.getByText(SECOND_NOTE.note)).toBeTruthy();
    expect(screen.getByRole("button", { name: EDIT_NOTE_2_LABEL })).toBeDisabled();
    expect(screen.getByRole("button", { name: DELETE_NOTE_2_LABEL })).toBeDisabled();
    await fireEvent.press(screen.getByRole("button", { name: DELETE_NOTE_2_LABEL }));
    expect(screen.getAllByText(CONFIRMATION_MESSAGE)).toHaveLength(1);
    expect(removeMock).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: CANCEL_LABEL }));
    expect(screen.queryByText(CONFIRMATION_MESSAGE)).toBeNull();
    expect(screen.getByText(FIRST_NOTE.note)).toBeTruthy();
    expect(screen.getByText(SECOND_NOTE.note)).toBeTruthy();
    expect(screen.getByLabelText(PERSONAL_NOTE_LABEL)).toHaveDisplayValue(UNSAVED_NOTE_TEXT);
    expect(screen.getByRole("button", { name: DELETE_NOTE_1_LABEL })).toBeEnabled();
    expect(screen.getByRole("button", { name: EDIT_NOTE_2_LABEL })).toBeEnabled();
    expect(removeMock).not.toHaveBeenCalled();
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it("blocks deletion while a note editor is open", async () => {
    const { removeMock } = await renderSection();

    await fireEvent.press(screen.getByRole("button", { name: EDIT_NOTE_1_LABEL }));
    expect(screen.getByRole("button", { name: DELETE_NOTE_2_LABEL })).toBeDisabled();

    await fireEvent.press(screen.getByRole("button", { name: DELETE_NOTE_2_LABEL }));
    expect(screen.queryByText(CONFIRMATION_MESSAGE)).toBeNull();
    expect(screen.getByLabelText("Edit personal note")).toHaveDisplayValue(FIRST_NOTE.note);
    expect(removeMock).not.toHaveBeenCalled();
  });

  it("removes only the confirmed note without refetching or clearing creation input", async () => {
    const { loadMock, removeMock } = await renderSection();

    await fireEvent.changeText(screen.getByLabelText(PERSONAL_NOTE_LABEL), UNSAVED_NOTE_TEXT);
    await fireEvent.press(screen.getByRole("button", { name: DELETE_NOTE_2_LABEL }));
    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));

    await waitFor(() => expect(screen.queryByText(SECOND_NOTE.note)).toBeNull());
    expect(screen.getByText(FIRST_NOTE.note)).toBeTruthy();
    expect(screen.queryByText(CONFIRMATION_MESSAGE)).toBeNull();
    expect(screen.getByLabelText(PERSONAL_NOTE_LABEL)).toHaveDisplayValue(UNSAVED_NOTE_TEXT);
    expect(screen.getByRole("button", { name: EDIT_NOTE_1_LABEL })).toBeEnabled();
    expect(screen.getByRole("button", { name: DELETE_NOTE_1_LABEL })).toBeEnabled();
    expect(removeMock).toHaveBeenCalledTimes(1);
    expect(removeMock).toHaveBeenCalledWith(RECIPE_ID, SECOND_NOTE.id);
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it("shows the empty state after deleting the final note", async () => {
    const addNoteLabel = "Add note";
    const noNotesMessage = "No personal notes yet.";

    const { loadMock, removeMock } = await renderSection([FIRST_NOTE]);

    await fireEvent.press(screen.getByRole("button", { name: DELETE_NOTE_1_LABEL }));
    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));

    expect(await screen.findByText(noNotesMessage)).toBeTruthy();
    expect(screen.queryByText(FIRST_NOTE.note)).toBeNull();
    expect(screen.queryByText(CONFIRMATION_MESSAGE)).toBeNull();
    expect(screen.getByRole("button", { name: addNoteLabel })).toBeEnabled();
    expect(removeMock).toHaveBeenCalledWith(RECIPE_ID, FIRST_NOTE.id);
    expect(loadMock).toHaveBeenCalledTimes(1);
  });
});
