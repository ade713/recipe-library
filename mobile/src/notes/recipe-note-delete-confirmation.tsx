import { Button, StyleSheet, Text, View } from "react-native";

const CANCEL_LABEL = "Cancel";
const CONFIRMATION_MESSAGE = "Delete this note? This cannot be undone.";
const DELETE_NOTE_LABEL = "Delete note";

type RecipeNoteDeleteConfirmationProps = {
  onCancel: () => void;
  onConfirm: () => Promise<void>;
};

export function RecipeNoteDeleteConfirmation({ onCancel, onConfirm }: RecipeNoteDeleteConfirmationProps) {
  return (
    <View>
      <Text>{CONFIRMATION_MESSAGE}</Text>
      <View style={styles.rowButtons}>
        <Button accessibilityLabel={CANCEL_LABEL} title={CANCEL_LABEL} onPress={onCancel} />
        <Button accessibilityLabel={DELETE_NOTE_LABEL} title={DELETE_NOTE_LABEL} onPress={() => onConfirm()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rowButtons: {
    flexDirection: "row",
    gap: 4,
  },
});
