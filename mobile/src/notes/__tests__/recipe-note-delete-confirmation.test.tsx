import { fireEvent, render, screen } from "@testing-library/react-native";

import { RecipeNoteDeleteConfirmation } from "../recipe-note-delete-confirmation";

const CANCEL_LABEL = "Cancel";
const CONFIRMATION_MESSAGE = "Delete this note? This cannot be undone.";
const DELETE_LABEL = "Delete note";

const renderConfirmation = async () => {
  const onCancel = jest.fn();
  const onConfirm = jest.fn().mockResolvedValue(undefined);

  await render(<RecipeNoteDeleteConfirmation onCancel={onCancel} onConfirm={onConfirm} />);
  return { onCancel, onConfirm };
};

describe("RecipeNoteDeleteConfirmation", () => {
  it("shows the consequence and enabled actions without starting deletion", async () => {
    const { onCancel, onConfirm } = await renderConfirmation();

    expect(screen.getByText(CONFIRMATION_MESSAGE)).toBeTruthy();
    expect(screen.getByRole("button", { name: CANCEL_LABEL })).toBeEnabled();
    expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeEnabled();
    expect(onCancel).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("cancels without requesting deletion", async () => {
    const { onCancel, onConfirm } = await renderConfirmation();

    await fireEvent.press(screen.getByRole("button", { name: CANCEL_LABEL }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("requests deletion only when confirmed and does not call Cancel", async () => {
    const { onCancel, onConfirm } = await renderConfirmation();

    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith();
    expect(onCancel).not.toHaveBeenCalled();
  });
});
