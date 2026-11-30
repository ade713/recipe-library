import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { RecipeNoteDeleteConfirmation } from "../recipe-note-delete-confirmation";

const CANCEL_LABEL = "Cancel";
const CONFIRMATION_MESSAGE = "Delete this note? This cannot be undone.";
const DELETE_LABEL = "Delete note";
const DELETING_LABEL = "Deleting…";
const ERROR_MESSAGE = "Unable to delete note. Please try again.";

const renderConfirmation = async () => {
  const onCancel = jest.fn();
  const onConfirm = jest.fn().mockResolvedValue(undefined);

  await render(<RecipeNoteDeleteConfirmation onCancel={onCancel} onConfirm={onConfirm} />);
  return { onCancel, onConfirm };
};

describe("RecipeNoteDeleteConfirmation", () => {
  it("disables both actions and shows progress until deletion completes", async () => {
    const { onCancel, onConfirm } = await renderConfirmation();

    let resolveDelete!: () => void;
    onConfirm.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveDelete = resolve;
      }),
    );

    try {
      await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
      expect(screen.getByText(DELETING_LABEL)).toBeTruthy();
      expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeDisabled();
      expect(screen.getByRole("button", { name: CANCEL_LABEL })).toBeDisabled();

      await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
      await fireEvent.press(screen.getByRole("button", { name: CANCEL_LABEL }));
      expect(onConfirm).toHaveBeenCalledTimes(1);
      expect(onCancel).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        resolveDelete();
      });
    }

    expect(screen.queryByText(DELETING_LABEL)).toBeNull();
    expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeEnabled();
    expect(screen.getByRole("button", { name: CANCEL_LABEL })).toBeEnabled();
    expect(screen.queryByText(ERROR_MESSAGE)).toBeNull();
  });

  it("shows safe feedback after failure and clears it during retry", async () => {
    const privateMessage = "Private deletion failure";

    const { onCancel, onConfirm } = await renderConfirmation();

    onConfirm.mockRejectedValueOnce(new Error(privateMessage));

    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
    expect(await screen.findByText(ERROR_MESSAGE)).toBeTruthy();
    expect(screen.queryByText(privateMessage)).toBeNull();
    expect(screen.getByText(CONFIRMATION_MESSAGE)).toBeTruthy();
    expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeEnabled();
    expect(screen.getByRole("button", { name: CANCEL_LABEL })).toBeEnabled();
    expect(onCancel).not.toHaveBeenCalled();

    let resolveRetry!: () => void;
    onConfirm.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveRetry = resolve;
      }),
    );

    try {
      await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
      expect(screen.queryByText(ERROR_MESSAGE)).toBeNull();
      expect(screen.getByText(DELETING_LABEL)).toBeTruthy();
      expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeDisabled();
      expect(screen.getByRole("button", { name: CANCEL_LABEL })).toBeDisabled();
      expect(onConfirm).toHaveBeenCalledTimes(2);
    } finally {
      await act(async () => {
        resolveRetry();
      });
    }
    expect(screen.queryByText(ERROR_MESSAGE)).toBeNull();
    expect(screen.getByRole("button", { name: DELETE_LABEL })).toBeEnabled();
  });

  it("allows cancellation after failure without requesting deletion again", async () => {
    const { onCancel, onConfirm } = await renderConfirmation();

    onConfirm.mockRejectedValueOnce(new Error("Unavailable"));

    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
    expect(await screen.findByText(ERROR_MESSAGE)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: CANCEL_LABEL }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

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
