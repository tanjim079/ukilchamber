import { supabase, supabaseAnonKey, supabaseUrl } from "./supabaseClient";

// Provisional until the owner decides. The server has the same limits, and those count.
export const MAX_FILE_MB = 10;
const TYPES = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
export const FILE_ENDINGS = [".pdf", ".jpg", ".jpeg", ".png", ".doc", ".docx"];

const endingOf = (name) => /\.([a-z0-9]{1,5})$/i.exec(name)?.[1].toLowerCase().replace("jpeg", "jpg") || "";

// A translation key for what is wrong with the file, or null. Only a first look: the server
// function reads the content.
export const fileProblem = (file) => {
  if (!TYPES[endingOf(file.name)]) return "documentWrongType";
  if (file.size === 0) return "documentEmpty";
  if (file.size > MAX_FILE_MB * 1024 * 1024) return "documentTooBig";
  return null;
};

// Files are private. Each one lives in the folder of its conversation under a random name, which
// tells nothing about the case. Choose the place once: a retry must not store the file twice.
export const placeFor = (conversationId, file) => `${conversationId}/${crypto.randomUUID()}.${endingOf(file.name)}`;

const failure = (code, message = code) => Object.assign(new Error(message), { code });

// XMLHttpRequest, because fetch cannot say how far an upload is.
export async function uploadDocument(path, file, { onProgress, signal } = {}) {
  const { data } = await supabase.auth.getSession();
  if (signal?.aborted) throw failure("aborted");
  await new Promise((done, stop) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${supabaseUrl}/storage/v1/object/chat-files/${path}`);
    xhr.setRequestHeader("apikey", supabaseAnonKey);
    xhr.setRequestHeader("Authorization", `Bearer ${data.session?.access_token || supabaseAnonKey}`);
    xhr.setRequestHeader("Content-Type", TYPES[endingOf(file.name)]);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    const cancel = () => xhr.abort();
    signal?.addEventListener("abort", cancel);
    xhr.onloadend = () => signal?.removeEventListener("abort", cancel);
    xhr.onabort = () => stop(failure("aborted"));
    xhr.onerror = () => stop(failure("network"));
    xhr.onload = () => {
      if (xhr.status < 300) return done();
      let body = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* not ours to read */ }
      // An earlier attempt did arrive: the same file is at this place already.
      if (body.error === "Duplicate" || String(body.statusCode) === "409") return done();
      stop(failure(String(body.statusCode || xhr.status), body.message));
    };
    xhr.send(file);
  });
}

// The server looks at the content. Nothing can be sent before that.
export async function checkDocument(conversationId, path, name, signal) {
  const { error } = await supabase.functions.invoke("chat-file", { body: { conversation_id: conversationId, path, name }, signal });
  if (signal?.aborted) throw failure("aborted");
  if (!error) return;
  const body = await error.context?.json?.().catch(() => null);
  throw failure(body?.error || "network");
}

// Where a file is: [bucket, path]. Older rows hold a public address, which stops working once the
// files are private; the path inside it still does.
function placeOf(row) {
  if (row.storage_path && !row.old_file && !row.file_url) return ["chat-files", row.storage_path];
  if (row.storage_path) return ["documents", row.storage_path];
  const path = /\/object\/public\/documents\/([^?#]+)/.exec(row.file_url || "")?.[1];
  try {
    return path ? ["documents", decodeURIComponent(path)] : null;
  } catch {
    return null;
  }
}

// Asks for the file with the login of this moment, so a permission that has ended has ended here
// too. Nothing is kept: no link that somebody could pass on, and no copy in the browser's cache.
// It is saved, never shown inside the page.
export async function openDocument(row, name) {
  const place = placeOf(row);
  if (!place) throw new Error("This document has no known location");
  const { data, error } = await supabase.storage.from(place[0]).download(place[1], {}, { cache: "no-store" });
  if (error) throw error;
  const url = URL.createObjectURL(new Blob([data], { type: "application/octet-stream" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name || "document" });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Documents of a lawyer, newest first; next: where the following page starts
export async function getDocuments(lawyerId, from = 0, size = 20) {
  const { data, error } = await supabase
    .from("documents")
    .select("id,conversation_id,file_name,file_url,storage_path,uploaded_by,created_at")
    .eq("lawyer_id", lawyerId)
    .order("created_at", { ascending: false, nullsFirst: false })
    .order("id", { ascending: false })
    .range(from, from + size); // one more than shown tells whether there are more
  if (error) throw error;
  return { rows: data.slice(0, size), next: data.length > size ? from + size : undefined };
}
