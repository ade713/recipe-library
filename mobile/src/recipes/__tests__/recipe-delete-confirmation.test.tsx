import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { RecipeDeleteConfirmation } from "../recipe-delete-confirmation";

const CANCEL_LABEL = "Cancel";
const CONFIRMATION_MESSAGE = "Delete this recipe and its personal notes? This cannot be undone.";
const DELETE_LABEL = "Delete recipe";
const DELETING_LABEL = "Deleting…";
const ERROR_MESSAGE = "Unable to delete recipe. Please try again.";
const RECIPE_TITLE = "Chicken & rice";

const renderConfirmation = async () => {
  const onCancel = jest.fn();
  const onConfirm = jest.fn().mockResolvedValue(undefined);

  await render(<RecipeDeleteConfirmation recipeTitle={RECIPE_TITLE} onCancel={onCancel} onConfirm={onConfirm} />);

  return { onCancel, onConfirm };
};

describe("RecipeDeleteConfirmation", () => {
  it("keeps the recipe visible and disables both actions until deletion completes", async () => {
    const { onCancel, onConfirm } = await renderConfirmation();

    let resolveDelete!: () => void;
    onConfirm.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveDelete = resolve;
      }),
    );

    try {
      await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
      expect(screen.getByText(RECIPE_TITLE)).toBeTruthy();
      expect(screen.getByText(DELETING_LABEL)).toBeTruthy();
      for (const name of [CANCEL_LABEL, DELETE_LABEL]) {
        expect(screen.getByRole("button", { name })).toBeDisabled();
        await fireEvent.press(screen.getByRole("button", { name }));
      }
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

  it("shows safe failure feedback and clears it during retry", async () => {
    const { onCancel, onConfirm } = await renderConfirmation();

    const privateErrorMessage = "Private deletion failure";
    onConfirm.mockRejectedValueOnce(new Error(privateErrorMessage));
    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));

    expect(await screen.findByText(ERROR_MESSAGE)).toBeTruthy();
    expect(screen.queryByText(privateErrorMessage)).toBeNull();
    expect(screen.getByText(RECIPE_TITLE)).toBeTruthy();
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
    const unavailableErrorMessage = "Unavailable";

    const { onCancel, onConfirm } = await renderConfirmation();

    onConfirm.mockRejectedValueOnce(new Error(unavailableErrorMessage));

    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));
    expect(await screen.findByText(ERROR_MESSAGE)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: CANCEL_LABEL }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("identifies the recipe and deletion consequence without starting a request", async () => {
    const { onCancel, onConfirm } = await renderConfirmation();

    expect(screen.getByText(RECIPE_TITLE)).toBeTruthy();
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

  it("requests deletion only after confirmation and does not call Cancel", async () => {
    const { onCancel, onConfirm } = await renderConfirmation();

    await fireEvent.press(screen.getByRole("button", { name: DELETE_LABEL }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith();
    expect(onCancel).not.toHaveBeenCalled();
  });
});
