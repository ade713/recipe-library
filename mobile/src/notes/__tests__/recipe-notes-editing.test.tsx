import { fireEvent, render, screen } from "@testing-library/react-native";

import { RecipeNotesSection } from "../recipe-notes-section";
import * as noteService from "../note-service";

const EDIT_NOTE_1_LABEL = "Edit note 1";
const EDIT_NOTE_2_LABEL = "Edit note 2";
const INPUT_LABEL = "Edit personal note";
const RECIPE_ID = "recipe-one";
const SAVE_LABEL = "Save note";

const FIRST_NOTE = { id: "note-one", note: "Use fresh herbs." };
const SECOND_NOTE = { id: "note-two", note: "Double the sauce." };

const renderSection = async () => {
  const loadMock = jest.spyOn(noteService, "loadNotes").mockResolvedValue([FIRST_NOTE, SECOND_NOTE]);

  await render(<RecipeNotesSection recipeId={RECIPE_ID} />);

  await screen.findByText(FIRST_NOTE.note);
  return { loadMock };
};

describe("RecipeNotesSection editing", () => {
  it("opens one prefilled editor and cancels without saving or losing creation input", async () => {
    const cancelLabel = "Cancel";
    const discardText = "Discard this edit";
    const personalLabel = "Personal note";
    const unsavedNewNote = "Unsaved new note";

    const saveMock = jest.spyOn(noteService, "saveNoteChanges");

    const { loadMock } = await renderSection();

    await fireEvent.changeText(screen.getByLabelText(personalLabel), unsavedNewNote);
    await fireEvent.press(screen.getByRole("button", { name: EDIT_NOTE_1_LABEL }));
    expect(screen.getByLabelText(INPUT_LABEL)).toHaveDisplayValue(FIRST_NOTE.note);
    expect(screen.getByText(SECOND_NOTE.note)).toBeTruthy();
    expect(screen.getByRole("button", { name: EDIT_NOTE_2_LABEL })).toBeDisabled();

    await fireEvent.press(screen.getByRole("button", { name: EDIT_NOTE_2_LABEL }));
    expect(screen.getAllByLabelText(INPUT_LABEL)).toHaveLength(1);
    expect(screen.getByLabelText(INPUT_LABEL)).toHaveDisplayValue(FIRST_NOTE.note);

    await fireEvent.changeText(screen.getByLabelText(INPUT_LABEL), discardText);
    await fireEvent.press(screen.getByRole("button", { name: cancelLabel }));
    expect(screen.queryByLabelText(INPUT_LABEL)).toBeNull();
    expect(screen.getByText(FIRST_NOTE.note)).toBeTruthy();
    expect(screen.getByLabelText(personalLabel)).toHaveDisplayValue(unsavedNewNote);
    expect(screen.getByRole("button", { name: EDIT_NOTE_2_LABEL })).toBeEnabled();
    expect(saveMock).not.toHaveBeenCalled();
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it("replaces only the saved note with the server response and reopens with updated text", async () => {
    const updatedNote = { ...SECOND_NOTE, note: "Server-saved sauce note." };
    const newNoteText = "  Triple the sauce.  ";

    const saveMock = jest.spyOn(noteService, "saveNoteChanges").mockResolvedValue(updatedNote);

    const { loadMock } = await renderSection();

    await fireEvent.press(screen.getByRole("button", { name: EDIT_NOTE_2_LABEL }));
    await fireEvent.changeText(screen.getByLabelText(INPUT_LABEL), newNoteText);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_LABEL }));

    expect(await screen.findByText(updatedNote.note)).toBeTruthy();
    expect(screen.getAllByText(updatedNote.note)).toHaveLength(1);
    expect(screen.getByText(FIRST_NOTE.note)).toBeTruthy();
    expect(screen.queryByText(SECOND_NOTE.note)).toBeNull();
    expect(screen.queryByLabelText(INPUT_LABEL)).toBeNull();
    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(saveMock).toHaveBeenCalledWith(RECIPE_ID, SECOND_NOTE.id, newNoteText.trim());
    expect(loadMock).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole("button", { name: EDIT_NOTE_2_LABEL }));
    expect(screen.getByLabelText(INPUT_LABEL)).toHaveDisplayValue(updatedNote.note);
  });

  it("keeps failed edits open for retry and leaves other notes unchanged", async () => {
    const dryHerbsText = "Use dried herbs.";
    const updatedNote = { ...FIRST_NOTE, note: dryHerbsText };
    const saveErrorMessage = "Unable to update note. Please try again.";
    const privateErrorMessage = "Private failure";

    const saveMock = jest
      .spyOn(noteService, "saveNoteChanges")
      .mockRejectedValueOnce(new Error(privateErrorMessage))
      .mockResolvedValueOnce(updatedNote);

    const { loadMock } = await renderSection();

    await fireEvent.press(screen.getByRole("button", { name: EDIT_NOTE_1_LABEL }));
    const text = `  ${dryHerbsText}  `;
    await fireEvent.changeText(screen.getByLabelText(INPUT_LABEL), text);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_LABEL }));

    expect(await screen.findByText(saveErrorMessage)).toBeTruthy();
    expect(screen.queryByText(privateErrorMessage)).toBeNull();
    expect(screen.getByLabelText(INPUT_LABEL)).toHaveDisplayValue(text);
    expect(screen.getByText(SECOND_NOTE.note)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: SAVE_LABEL }));
    expect(await screen.findByText(updatedNote.note)).toBeTruthy();
    expect(screen.queryByLabelText(INPUT_LABEL)).toBeNull();
    expect(screen.getByText(SECOND_NOTE.note)).toBeTruthy();
    expect(saveMock).toHaveBeenCalledTimes(2);
    expect(saveMock).toHaveBeenLastCalledWith(RECIPE_ID, FIRST_NOTE.id, text.trim());
    expect(loadMock).toHaveBeenCalledTimes(1);
  });
});
