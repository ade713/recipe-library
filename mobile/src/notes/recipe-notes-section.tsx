import { useEffect, useState } from "react";
import { Button, StyleSheet, Text, View } from "react-native";

import type { NoteResponse } from "@/types/note";

import { loadNotes, removeNote, saveNote, saveNoteChanges } from "./note-service";
import { RecipeNoteDeleteConfirmation } from "./recipe-note-delete-confirmation";
import { RecipeNoteEditForm } from "./recipe-note-edit-form";
import { RecipeNoteForm } from "./recipe-note-form";

const EMPTY_NOTES_MESSAGE = "No personal notes yet.";
const HEADING = "Personal notes";
const LOADING_NOTES_MESSAGE = "Loading notes...";
const LOAD_NOTES_ERROR_MESSAGE = "Unable to load notes.";
const RETRY_NOTES_LABEL = "Retry notes";

type RecipeNotesSectionProps = {
  recipeId: string;
  disabled?: boolean;
  onMutationPendingChange?: (isPending: boolean) => void;
};

export function RecipeNotesSection({ recipeId, disabled = false, onMutationPendingChange }: RecipeNotesSectionProps) {
  const [notes, setNotes] = useState<NoteResponse[] | null>(null);
  const [isLoadingNotes, setIsLoadingNotes] = useState(true);
  const [loadingAttempt, setLoadingAttempt] = useState(0);
  const [notesErrorMessage, setNotesErrorMessage] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [confirmingDeleteNoteId, setConfirmingDeleteNoteId] = useState<string | null>(null);
  const [pendingMutationCount, setPendingMutationCount] = useState(0);

  const isMutationPending = pendingMutationCount > 0;
  const disableNoteActions = editingNoteId !== null || confirmingDeleteNoteId !== null || disabled;

  useEffect(() => {
    let active = true;

    setIsLoadingNotes(true);
    setNotesErrorMessage(null);
    setNotes(null);
    setEditingNoteId(null);
    setConfirmingDeleteNoteId(null);

    const getNotes = async (): Promise<void> => {
      try {
        const response = await loadNotes(recipeId);

        if (active) {
          setNotes(response);
        }
      } catch {
        if (active) {
          setNotesErrorMessage(LOAD_NOTES_ERROR_MESSAGE);
        }
      } finally {
        if (active) {
          setIsLoadingNotes(false);
        }
      }
    };
    void getNotes();

    return () => {
      active = false;
    };
  }, [recipeId, loadingAttempt]);

  useEffect(() => {
    onMutationPendingChange?.(isMutationPending);
  }, [isMutationPending, onMutationPendingChange]);

  const handleAddNote = async (note: string): Promise<void> => {
    setPendingMutationCount((count) => count + 1);

    try {
      const response = await saveNote(recipeId, note);
      setNotes((currentNotes) => {
        if (currentNotes === null) {
          return null;
        }

        return [...currentNotes, response];
      });
    } finally {
      setPendingMutationCount((count) => count - 1);
    }
  };

  const handleUpdateNote = async (noteId: string, noteText: string): Promise<void> => {
    setPendingMutationCount((count) => count + 1);

    try {
      const response = await saveNoteChanges(recipeId, noteId, noteText);

      setNotes((currentNotes) => {
        if (currentNotes === null) {
          return null;
        }

        return currentNotes.map((note) => (note.id === response.id ? response : note));
      });
      setEditingNoteId(null);
    } finally {
      setPendingMutationCount((count) => count - 1);
    }
  };

  const handleDeleteNote = async (noteId: string): Promise<void> => {
    setPendingMutationCount((count) => count + 1);

    try {
      await removeNote(recipeId, noteId);

      setNotes((currentNotes) => {
        if (currentNotes === null) {
          return null;
        }

        return currentNotes.filter((note) => note.id !== noteId);
      });
      setConfirmingDeleteNoteId(null);
    } finally {
      setPendingMutationCount((count) => count - 1);
    }
  };

  const retryLoadingNotes = () => {
    if (isLoadingNotes || disabled) {
      return;
    }

    setIsLoadingNotes(true);
    setNotesErrorMessage(null);

    setLoadingAttempt((attempt) => attempt + 1);
  };

  const renderNoteRow = (note: NoteResponse, index: number) => {
    if (editingNoteId === note.id) {
      return (
        <RecipeNoteEditForm
          initialNote={note.note}
          onSubmit={(noteText) => handleUpdateNote(note.id, noteText)}
          onCancel={() => setEditingNoteId(null)}
          disabled={disabled}
        />
      );
    }

    if (confirmingDeleteNoteId === note.id) {
      return (
        <View style={styles.deleteConfirmation}>
          <Text>{note.note}</Text>
          <RecipeNoteDeleteConfirmation
            onCancel={() => setConfirmingDeleteNoteId(null)}
            onConfirm={() => handleDeleteNote(note.id)}
            disabled={disabled}
          />
        </View>
      );
    }

    return (
      <>
        <Text style={styles.noteText}>{note.note}</Text>
        <View style={styles.rowButtons}>
          <Button
            accessibilityLabel={`Edit note ${index + 1}`}
            title={`Edit note ${index + 1}`}
            disabled={disableNoteActions}
            onPress={() => setEditingNoteId(note.id)}
          />
          <Button
            accessibilityLabel={`Delete note ${index + 1}`}
            title={`Delete note ${index + 1}`}
            disabled={disableNoteActions}
            onPress={() => setConfirmingDeleteNoteId(note.id)}
          />
        </View>
      </>
    );
  };

  const renderNotes = () => {
    if (isLoadingNotes) {
      return <Text>{LOADING_NOTES_MESSAGE}</Text>;
    }

    if (notesErrorMessage !== null) {
      return (
        <>
          <Text style={styles.errorMessage}>{notesErrorMessage}</Text>
          <Button
            accessibilityLabel={RETRY_NOTES_LABEL}
            title={RETRY_NOTES_LABEL}
            disabled={disabled}
            onPress={retryLoadingNotes}
          />
        </>
      );
    }

    if (notes === null) {
      return null;
    }

    return (
      <>
        {notes.length === 0 && <Text>{EMPTY_NOTES_MESSAGE}</Text>}

        {notes.map((note, index) => (
          <View key={note.id} style={styles.fieldsRow}>
            {renderNoteRow(note, index)}
          </View>
        ))}

        <RecipeNoteForm onSubmit={handleAddNote} disabled={disabled} />
      </>
    );
  };

  return (
    <View>
      <Text accessibilityRole='header'>{HEADING}</Text>
      {renderNotes()}
    </View>
  );
}

const styles = StyleSheet.create({
  deleteConfirmation: {
    flex: 1,
    minWidth: 0,
  },
  fieldsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 8,
  },
  rowButtons: {
    flexDirection: "row",
    gap: 4,
  },
  noteText: {
    flex: 1,
    minWidth: 0,
  },
  errorMessage: {
    color: "#f32121",
  },
});
