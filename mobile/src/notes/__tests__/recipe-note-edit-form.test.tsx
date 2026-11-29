import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { RecipeNoteEditForm } from "../recipe-note-edit-form";

const CANCEL_LABEL = "Cancel";
const EMPTY_TEXT = "";
const INITIAL_NOTE = "Use less salt.";
const INPUT_LABEL = "Edit personal note";
const NOTE = "Double the sauce.\nUse less salt.";
const SAVE_ERROR_MESSAGE = "Unable to update note. Please try again.";
const SAVE_LABEL = "Save note";
const VALIDATION_MESSAGE = "Enter a note.";

const renderForm = async () => {
  const onCancel = jest.fn();
  const onSubmit = jest.fn().mockResolvedValue(undefined);

  await render(<RecipeNoteEditForm initialNote={INITIAL_NOTE} onCancel={onCancel} onSubmit={onSubmit} />);
  return { onCancel, onSubmit };
};

describe("RecipeNoteEditForm", () => {
  it("disables input, Save, and Cancel while pending and preserves text after success", async () => {
    const { onSubmit, onCancel } = await renderForm();
    let resolveSave!: () => void;
    onSubmit.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveSave = resolve;
      }),
    );
    const text = "  More paprika.  ";
    await fireEvent.changeText(screen.getByLabelText(INPUT_LABEL), text);

    try {
      await fireEvent.press(screen.getByRole("button", { name: SAVE_LABEL }));
      expect(screen.getByLabelText(INPUT_LABEL)).toBeDisabled();
      expect(screen.getByRole("button", { name: SAVE_LABEL })).toBeDisabled();
      expect(screen.getByRole("button", { name: CANCEL_LABEL })).toBeDisabled();
      await fireEvent.press(screen.getByRole("button", { name: SAVE_LABEL }));
      await fireEvent.press(screen.getByRole("button", { name: CANCEL_LABEL }));
      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledWith(text.trim());
      expect(onCancel).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        resolveSave();
      });
    }

    expect(screen.getByLabelText(INPUT_LABEL)).toHaveDisplayValue(text);
    expect(screen.getByLabelText(INPUT_LABEL)).toBeEnabled();
    expect(screen.getByRole("button", { name: SAVE_LABEL })).toBeEnabled();
    expect(screen.getByRole("button", { name: CANCEL_LABEL })).toBeEnabled();
  });

  it("preserves edits after failure, shows safe feedback, and clears it during retry", async () => {
    const text = `  ${NOTE}  `;
    const privateMessage = "Private backend failure";

    const { onSubmit, onCancel } = await renderForm();

    onSubmit.mockRejectedValueOnce(new Error(privateMessage));
    await fireEvent.changeText(screen.getByLabelText(INPUT_LABEL), text);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_LABEL }));

    expect(await screen.findByText(SAVE_ERROR_MESSAGE)).toBeTruthy();
    expect(screen.queryByText(privateMessage)).toBeNull();
    expect(screen.getByLabelText(INPUT_LABEL)).toHaveDisplayValue(text);
    expect(screen.getByLabelText(INPUT_LABEL)).toBeEnabled();
    expect(screen.getByRole("button", { name: SAVE_LABEL })).toBeEnabled();
    expect(screen.getByRole("button", { name: CANCEL_LABEL })).toBeEnabled();
    expect(onCancel).not.toHaveBeenCalled();

    let resolveRetry!: () => void;
    onSubmit.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveRetry = resolve;
      }),
    );
    try {
      await fireEvent.press(screen.getByRole("button", { name: SAVE_LABEL }));
      expect(screen.queryByText(SAVE_ERROR_MESSAGE)).toBeNull();
      expect(screen.getByLabelText(INPUT_LABEL)).toHaveDisplayValue(text);
      expect(screen.getByRole("button", { name: SAVE_LABEL })).toBeDisabled();
      expect(onSubmit).toHaveBeenCalledTimes(2);
      expect(onSubmit).toHaveBeenNthCalledWith(2, text.trim());
    } finally {
      await act(async () => {
        resolveRetry();
      });
    }
    expect(screen.queryByText(SAVE_ERROR_MESSAGE)).toBeNull();
    expect(screen.getByLabelText(INPUT_LABEL)).toHaveDisplayValue(text);
  });

  it("clears save feedback when the user edits and allows cancellation after failure", async () => {
    const unavailableErrorMessage = "Unavailable";

    const { onSubmit, onCancel } = await renderForm();

    onSubmit.mockRejectedValueOnce(new Error(unavailableErrorMessage));
    await fireEvent.press(screen.getByRole("button", { name: SAVE_LABEL }));
    expect(await screen.findByText(SAVE_ERROR_MESSAGE)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText(INPUT_LABEL), NOTE);
    expect(screen.queryByText(SAVE_ERROR_MESSAGE)).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: CANCEL_LABEL }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("prefills an editable multiline input with the saved note and no validation error", async () => {
    await renderForm();

    expect(screen.getByLabelText(INPUT_LABEL)).toHaveDisplayValue(INITIAL_NOTE);
    expect(screen.getByLabelText(INPUT_LABEL)).toHaveProp("multiline", true);
    expect(screen.getByLabelText(INPUT_LABEL)).toBeEnabled();
    expect(screen.getByRole("button", { name: SAVE_LABEL })).toBeEnabled();
    expect(screen.getByRole("button", { name: CANCEL_LABEL })).toBeEnabled();
    expect(screen.queryByText(VALIDATION_MESSAGE)).toBeNull();
  });

  it.each([EMPTY_TEXT, "   ", " \n\t "])("rejects blank edits without submitting: %p", async (text) => {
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

    await fireEvent.changeText(screen.getByLabelText(INPUT_LABEL), EMPTY_TEXT);
    await fireEvent.press(screen.getByRole("button", { name: SAVE_LABEL }));
    expect(screen.getByText(VALIDATION_MESSAGE)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText(INPUT_LABEL), NOTE);
    expect(screen.queryByText(VALIDATION_MESSAGE)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: SAVE_LABEL }));
    expect(onSubmit).toHaveBeenCalledWith(NOTE);
  });

  it("allows cancelling a blank edit without validation or submission", async () => {
    const { onCancel, onSubmit } = await renderForm();

    await fireEvent.changeText(screen.getByLabelText(INPUT_LABEL), EMPTY_TEXT);
    await fireEvent.press(screen.getByRole("button", { name: CANCEL_LABEL }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.queryByText(VALIDATION_MESSAGE)).toBeNull();
  });
});
