import { useState } from "react";
import { Button, StyleSheet, Text, View } from "react-native";

const CANCEL_LABEL = "Cancel";
const CONFIRMATION_MESSAGE = "Delete this note? This cannot be undone.";
const DELETE_ERROR_MESSAGE = "Unable to delete note. Please try again.";
const DELETE_NOTE_LABEL = "Delete note";
const DELETING_LABEL = "Deleting…";

type RecipeNoteDeleteConfirmationProps = {
  disabled?: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
};

export function RecipeNoteDeleteConfirmation({
  onCancel,
  onConfirm,
  disabled = false,
}: RecipeNoteDeleteConfirmationProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteErrorMessage, setDeleteErrorMessage] = useState<string | null>(null);

  const isDisabled = disabled || isDeleting;

  const handleConfirm = async () => {
    if (isDisabled) {
      return;
    }

    setDeleteErrorMessage(null);
    setIsDeleting(true);

    try {
      await onConfirm();
    } catch {
      setDeleteErrorMessage(DELETE_ERROR_MESSAGE);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <View>
      <Text>{CONFIRMATION_MESSAGE}</Text>
      {deleteErrorMessage !== null && <Text style={styles.errorMessage}>{deleteErrorMessage}</Text>}
      <View style={styles.rowButtons}>
        <Button accessibilityLabel={CANCEL_LABEL} title={CANCEL_LABEL} disabled={isDisabled} onPress={onCancel} />
        <Button
          accessibilityLabel={DELETE_NOTE_LABEL}
          title={isDeleting ? DELETING_LABEL : DELETE_NOTE_LABEL}
          disabled={isDisabled}
          onPress={() => {
            void handleConfirm();
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rowButtons: {
    flexDirection: "row",
    gap: 4,
  },
  errorMessage: {
    color: "#f32121",
  },
});
