import { useState } from "react";
import { Button, StyleSheet, Text, TextInput, View } from "react-native";

const CANCEL_LABEL = "Cancel";
const ENTER_NOTE_MESSAGE = "Enter a note.";
const NOTE_INPUT_LABEL = "Edit personal note";
const SAVE_NOTE_ERROR_MESSAGE = "Unable to update note. Please try again.";
const SAVE_NOTE_LABEL = "Save note";

type RecipeNoteEditFormProps = {
  disabled?: boolean;
  initialNote: string;
  onCancel: () => void;
  onSubmit: (note: string) => Promise<void>;
};

export function RecipeNoteEditForm({ initialNote, onCancel, onSubmit, disabled = false }: RecipeNoteEditFormProps) {
  const [currentNoteText, setCurrentNoteText] = useState(initialNote);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);

  const isDisabled = disabled || isSaving;
  const errorMessage = validationMessage ?? saveErrorMessage;

  const handleChangeNoteText = (text: string) => {
    setSaveErrorMessage(null);
    setValidationMessage(null);
    setCurrentNoteText(text);
  };

  const handleSaveNote = async () => {
    if (isDisabled) {
      return;
    }

    const trimmedNoteText = currentNoteText.trim();

    if (trimmedNoteText.length === 0) {
      setValidationMessage(ENTER_NOTE_MESSAGE);
      return;
    }

    setSaveErrorMessage(null);
    setIsSaving(true);

    try {
      await onSubmit(trimmedNoteText);
    } catch {
      setSaveErrorMessage(SAVE_NOTE_ERROR_MESSAGE);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      {errorMessage !== null && <Text style={styles.errorMessage}>{errorMessage}</Text>}
      <View style={styles.fieldsRow}>
        <TextInput
          accessibilityLabel={NOTE_INPUT_LABEL}
          value={currentNoteText}
          editable={!isDisabled}
          autoCorrect={false}
          textAlignVertical='top'
          multiline={true}
          onChangeText={handleChangeNoteText}
          style={styles.formInput}
        />
        <View style={styles.rowButtons}>
          <Button accessibilityLabel={CANCEL_LABEL} title={CANCEL_LABEL} disabled={isDisabled} onPress={onCancel} />
          <Button
            accessibilityLabel={SAVE_NOTE_LABEL}
            title={SAVE_NOTE_LABEL}
            disabled={isDisabled}
            onPress={() => {
              void handleSaveNote();
            }}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minWidth: 0,
  },
  formInput: {
    flex: 1,
    minWidth: 0,
    borderRadius: 2,
    borderColor: "#2196F3",
    borderWidth: 1,
    borderStyle: "solid",
    marginTop: 2,
    marginBottom: 2,
  },
  fieldsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 8,
  },
  rowButtons: {
    flexDirection: "row",
    gap: 4,
  },
  errorMessage: {
    color: "#f32121",
  },
});
