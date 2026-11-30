import { createNote, deleteNote, listNotes, updateNote } from "@/api/notes";
import { getAccessToken } from "@/auth/token-storage";
import type { NoteResponse } from "@/types/note";

const TOKEN_ERROR_MESSAGE = "No access token available";

/** Delete a personal note using the stored access token. */
export async function removeNote(recipeId: string, noteId: string): Promise<void> {
  const accessToken = await getAccessToken();

  if (accessToken === null) {
    throw new Error(TOKEN_ERROR_MESSAGE);
  }

  return deleteNote(accessToken, recipeId, noteId);
}

/** Load a recipe's notes using the stored access token. */
export async function loadNotes(recipeId: string): Promise<NoteResponse[]> {
  const accessToken = await getAccessToken();

  if (accessToken === null) {
    throw new Error(TOKEN_ERROR_MESSAGE);
  }

  return listNotes(accessToken, recipeId);
}

/** Create a personal note using the stored access token. */
export async function saveNote(recipeId: string, note: string): Promise<NoteResponse> {
  const accessToken = await getAccessToken();

  if (accessToken === null) {
    throw new Error(TOKEN_ERROR_MESSAGE);
  }

  return createNote(accessToken, recipeId, note);
}

/** Update a personal note using the stored access token. */
export async function saveNoteChanges(recipeId: string, noteId: string, note: string): Promise<NoteResponse> {
  const accessToken = await getAccessToken();

  if (accessToken === null) {
    throw new Error(TOKEN_ERROR_MESSAGE);
  }

  return updateNote(accessToken, recipeId, noteId, note);
}
