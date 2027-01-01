import { supabase } from "./supabaseClient";

// Provisional until the owner decides. The database has the same limits, and those count.
export const MAX_FILE_MB = 10;
export const FILE_ENDINGS = [".pdf", ".jpg", ".jpeg", ".png", ".doc", ".docx"];

const endingOf = (name) => /\.[a-z0-9]{1,5}$/i.exec(name)?.[0].toLowerCase() || "";

// A translation key for what is wrong with the file, or null
export const fileProblem = (file) => {
  if (!FILE_ENDINGS.includes(endingOf(file.name))) return "documentWrongType";
  if (file.size > MAX_FILE_MB * 1024 * 1024) return "documentTooBig";
  return null;
};

// Files are private. Each one lives in the folder of its conversation, and only
// its two participants can upload there or get a link. The name is random: it must
// not tell anything about the case.
export async function uploadDocument(conversationId, file) {
  const path = `${conversationId}/${crypto.randomUUID()}${endingOf(file.name)}`;

  const { error } = await supabase.storage.from("documents").upload(path, file);
  if (error) throw error;

  return path;
}

// Where a file is. Older rows have only a public address, which stops working once
// the files are private; the path inside it still does.
export function pathOf(row) {
  if (row.storage_path) return row.storage_path;
  const path = /\/object\/public\/documents\/([^?#]+)/.exec(row.file_url || "")?.[1];
  try {
    return path ? decodeURIComponent(path) : null;
  } catch {
    return null;
  }
}

// Starts a download through a link that stops working after a minute.
export async function openDocument(row, name) {
  const path = pathOf(row);
  if (!path) throw new Error("This document has no known location");

  const { data, error } = await supabase.storage
    .from("documents")
    .createSignedUrl(path, 60, { download: name || true });
  if (error) throw error;

  window.location.assign(data.signedUrl);
}
