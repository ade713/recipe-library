import { useState } from "react";
import { Button, StyleSheet, Text, View } from "react-native";

const CANCEL_LABEL = "Cancel";
const CONFIRMATION_MESSAGE = "Delete this recipe and its personal notes? This cannot be undone.";
const DELETE_LABEL = "Delete recipe";
const DELETE_ERROR_MESSAGE = "Unable to delete recipe. Please try again.";
const DELETING_LABEL = "Deleting…";

type RecipeDeleteConfirmationProps = {
  recipeTitle: string;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
};

export function RecipeDeleteConfirmation({ recipeTitle, onCancel, onConfirm }: RecipeDeleteConfirmationProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteErrorMessage, setDeleteErrorMessage] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (isDeleting) {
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
      <Text>{recipeTitle}</Text>
      <Text>{CONFIRMATION_MESSAGE}</Text>
      {deleteErrorMessage !== null && <Text style={styles.errorMessage}>{deleteErrorMessage}</Text>}
      <View style={styles.rowButtons}>
        <Button accessibilityLabel={CANCEL_LABEL} title={CANCEL_LABEL} disabled={isDeleting} onPress={onCancel} />
        <Button
          accessibilityLabel={DELETE_LABEL}
          title={isDeleting ? DELETING_LABEL : DELETE_LABEL}
          disabled={isDeleting}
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
