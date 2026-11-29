import { useEffect, useState } from "react";
import { Button, StyleSheet, Text, View } from "react-native";

import type { NoteResponse } from "@/types/note";

import { loadNotes, saveNote, saveNoteChanges } from "./note-service";
import { RecipeNoteEditForm } from "./recipe-note-edit-form";
import { RecipeNoteForm } from "./recipe-note-form";

const EMPTY_NOTES_MESSAGE = "No personal notes yet.";
const HEADING = "Personal notes";
const LOADING_NOTES_MESSAGE = "Loading notes...";
const LOAD_NOTES_ERROR_MESSAGE = "Unable to load notes.";
const RETRY_NOTES_LABEL = "Retry notes";

type RecipeNotesSectionProps = {
  recipeId: string;
};

export function RecipeNotesSection({ recipeId }: RecipeNotesSectionProps) {
  const [notes, setNotes] = useState<NoteResponse[] | null>(null);
  const [isLoadingNotes, setIsLoadingNotes] = useState(true);
  const [loadingAttempt, setLoadingAttempt] = useState(0);
  const [notesErrorMessage, setNotesErrorMessage] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    setIsLoadingNotes(true);
    setNotesErrorMessage(null);
    setNotes(null);
    setEditingNoteId(null);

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

  const handleAddNote = async (note: string): Promise<void> => {
    const response = await saveNote(recipeId, note);
    setNotes((currentNotes) => {
      if (currentNotes === null) {
        return null;
      }

      return [...currentNotes, response];
    });
  };

  const handleUpdateNote = async (noteId: string, noteText: string) => {
    const response = await saveNoteChanges(recipeId, noteId, noteText);

    setNotes((currentNotes) => {
      if (currentNotes === null) {
        return null;
      }

      return currentNotes.map((note) => (note.id === response.id ? response : note));
    });
    setEditingNoteId(null);
  };

  const retryLoadingNotes = () => {
    if (isLoadingNotes) {
      return;
    }

    setIsLoadingNotes(true);
    setNotesErrorMessage(null);

    setLoadingAttempt((attempt) => attempt + 1);
  };

  const renderNotes = () => {
    if (isLoadingNotes) {
      return <Text>{LOADING_NOTES_MESSAGE}</Text>;
    }

    if (notesErrorMessage !== null) {
      return (
        <>
          <Text style={styles.errorMessage}>{notesErrorMessage}</Text>
          <Button accessibilityLabel={RETRY_NOTES_LABEL} title={RETRY_NOTES_LABEL} onPress={retryLoadingNotes} />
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
            {editingNoteId === note.id ? (
              <RecipeNoteEditForm
                initialNote={note.note}
                onSubmit={(noteText) => handleUpdateNote(note.id, noteText)}
                onCancel={() => setEditingNoteId(null)}
              />
            ) : (
              <>
                <Text style={styles.noteText}>{note.note}</Text>
                <Button
                  accessibilityLabel={`Edit note ${index + 1}`}
                  title={`Edit note ${index + 1}`}
                  disabled={editingNoteId !== null}
                  onPress={() => setEditingNoteId(note.id)}
                />
              </>
            )}
          </View>
        ))}

        <RecipeNoteForm onSubmit={handleAddNote} />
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
  fieldsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 8,
  },
  noteText: {
    flex: 1,
    minWidth: 0,
  },
  errorMessage: {
    color: "#f32121",
  },
});
