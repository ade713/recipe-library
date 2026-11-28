import { useState } from "react";
import { Button, StyleSheet, Text, TextInput, View } from "react-native";

const CANCEL_LABEL = "Cancel";
const NOTE_INPUT_LABEL = "Edit personal note";
const SAVE_NOTE_LABEL = "Save note";
const ENTER_NOTE_MESSAGE = "Enter a note.";

type RecipeNoteEditFormProps = {
  initialNote: string;
  onCancel: () => void;
  onSubmit: (note: string) => Promise<void>;
};

export function RecipeNoteEditForm({ initialNote, onCancel, onSubmit }: RecipeNoteEditFormProps) {
  const [currentNoteText, setCurrentNoteText] = useState(initialNote);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);

  const handleChangeNoteText = (text: string) => {
    setValidationMessage(null);
    setCurrentNoteText(text);
  };

  const handleSaveNote = async () => {
    const trimmedNoteText = currentNoteText.trim();

    if (trimmedNoteText.length === 0) {
      setValidationMessage(ENTER_NOTE_MESSAGE);
      return;
    }

    await onSubmit(trimmedNoteText);
  };

  return (
    <View>
      {validationMessage !== null && <Text style={styles.errorMessage}>{validationMessage}</Text>}
      <TextInput
        accessibilityLabel={NOTE_INPUT_LABEL}
        value={currentNoteText}
        autoCorrect={false}
        textAlignVertical='top'
        multiline={true}
        onChangeText={handleChangeNoteText}
        style={styles.formInput}
      />
      <Button accessibilityLabel={CANCEL_LABEL} title={CANCEL_LABEL} onPress={onCancel} />
      <Button accessibilityLabel={SAVE_NOTE_LABEL} title={SAVE_NOTE_LABEL} onPress={handleSaveNote} />
    </View>
  );
}

const styles = StyleSheet.create({
  formInput: {
    minWidth: 0,
    borderRadius: 2,
    borderColor: "#2196F3",
    borderWidth: 1,
    borderStyle: "solid",
    marginTop: 2,
    marginBottom: 2,
  },
  errorMessage: {
    color: "#f32121",
  },
});
