import { fireEvent, render, screen } from "@testing-library/react-native";

import { RecipeNoteEditForm } from "../recipe-note-edit-form";

const CANCEL_LABEL = "Cancel";
const INITIAL_NOTE = "Use less salt.";
const INPUT_LABEL = "Edit personal note";
const SAVE_LABEL = "Save note";
const VALIDATION_MESSAGE = "Enter a note.";

const renderForm = async () => {
  const onCancel = jest.fn();
  const onSubmit = jest.fn().mockResolvedValue(undefined);

  await render(<RecipeNoteEditForm initialNote={INITIAL_NOTE} onCancel={onCancel} onSubmit={onSubmit} />);
  return { onCancel, onSubmit };
};

describe("RecipeNoteEditForm", () => {
  it("prefills an editable multiline input with the saved note and no validation error", async () => {
    await renderForm();

    expect(screen.getByLabelText(INPUT_LABEL)).toHaveDisplayValue(INITIAL_NOTE);
    expect(screen.getByLabelText(INPUT_LABEL)).toHaveProp("multiline", true);
    expect(screen.getByLabelText(INPUT_LABEL)).toBeEnabled();
    expect(screen.getByRole("button", { name: SAVE_LABEL })).toBeEnabled();
    expect(screen.getByRole("button", { name: CANCEL_LABEL })).toBeEnabled();
    expect(screen.queryByText(VALIDATION_MESSAGE)).toBeNull();
  });

  it.each(["", "   ", " \n\t "])("rejects blank edits without submitting: %p", async (text) => {
    const { onSubmit, onCancel } = await renderForm();

    await fireEvent.changeText(screen.getByLabelText(INPUT_LABEL), text);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_LABEL }));

    expect(screen.getByText(VALIDATION_MESSAGE)).toBeTruthy();
    expect(screen.getByLabelText(INPUT_LABEL)).toHaveDisplayValue(text);
    expect(screen.getByLabelText(INPUT_LABEL)).toBeEnabled();
    expect(screen.getByRole("button", { name: SAVE_LABEL })).toBeEnabled();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("preserves typed whitespace and submits trimmed text with internal line breaks", async () => {
    const { onSubmit, onCancel } = await renderForm();
    const text = "  Double the sauce.\nUse less salt.  ";

    await fireEvent.changeText(screen.getByLabelText(INPUT_LABEL), text);
    expect(screen.getByLabelText(INPUT_LABEL)).toHaveDisplayValue(text);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_LABEL }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(text.trim());
    expect(screen.getByLabelText(INPUT_LABEL)).toHaveDisplayValue(text);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("clears validation feedback on correction and allows saving", async () => {
    const { onSubmit } = await renderForm();

    await fireEvent.changeText(screen.getByLabelText(INPUT_LABEL), "");
    await fireEvent.press(screen.getByRole("button", { name: SAVE_LABEL }));
    expect(screen.getByText(VALIDATION_MESSAGE)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText(INPUT_LABEL), "More paprika.");
    expect(screen.queryByText(VALIDATION_MESSAGE)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: SAVE_LABEL }));
    expect(onSubmit).toHaveBeenCalledWith("More paprika.");
  });

  it("allows cancelling a blank edit without validation or submission", async () => {
    const { onCancel, onSubmit } = await renderForm();

    await fireEvent.changeText(screen.getByLabelText(INPUT_LABEL), "");
    await fireEvent.press(screen.getByRole("button", { name: CANCEL_LABEL }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.queryByText(VALIDATION_MESSAGE)).toBeNull();
  });
});
