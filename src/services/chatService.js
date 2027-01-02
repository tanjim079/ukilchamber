import { supabase } from "./supabaseClient";

// The database decides who sees and writes what. These functions only ask it.
async function call(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

// A place in a chat: the time of a message and, for equal times, its id. Very old messages may have
// no time; they come first, which the database writes as "-infinity".
const at = (prefix, m) => (m ? { [`p_${prefix}_at`]: m.created_at || "-infinity", [`p_${prefix}_id`]: m.id } : {});

// Without a place: the newest messages. All pages come oldest first: { rows, more }
export const getMessages = (id, { limit = 40, before, after, files = false, find = null } = {}) =>
  call("chat_messages", { p_conversation: id, p_limit: limit, ...at("before", before), ...at("after", after), p_files: files, p_find: find });

// place: the last row of the page before
export const getChats = (last) =>
  call("my_chats", { p_limit: 20, ...(last && { p_before_at: last.place, p_before_id: last.conversation_id }) });
export const getChat = (id) => call("my_chat", { p_conversation: id });
export const getUnreadChats = () => call("my_unread_chats");
// "All of these were on my screen": the other person's messages from one to another, and how many
export const markChatRead = (id, from, to, count) => call("mark_chat_read", { p_conversation: id, p_from: from, p_to: to, p_count: count });
export const markAllChatRead = (id, to) => call("mark_all_chat_read", { p_conversation: id, p_to: to });

const ALREADY_THERE = "23505";
const NOT_ALLOWED = "42501";
const FIELDS = "id,sender_id,content,created_at,storage_path";

// Was it refused for good, as opposed to lost on the way?
export const isRefused = (err) => err.code === NOT_ALLOWED || err.code === "chat_not_writable" || /row-level security/.test(err.message || "");

// The page chooses the id. When an answer got lost, the retry uses the same id, and "already there"
// means that the first attempt did arrive. Gives the stored row.
export async function sendMessage({ id, conversationId, userId, side, content, path }) {
  const { data, error } = await supabase
    .from("messages")
    .insert({ id, conversation_id: conversationId, sender_id: userId, sender_type: side, content, ...(path && { storage_path: path }) })
    .select(FIELDS)
    .single();
  if (!error) return data;
  if (error.code === ALREADY_THERE || error.code === NOT_ALLOWED) { // the chat may have ended after the first attempt
    const found = await supabase.from("messages").select(FIELDS).eq("id", id).eq("conversation_id", conversationId).maybeSingle();
    if (found.data) return found.data;
  }
  throw error;
}
