import { useCallback, useEffect, useState, useRef } from "react";
import { supabase } from "../../lib/supabase";
import useRealtimeMessages from "../../chat/hooks/useRealtimeMessages";
import { useTranslation } from "../../hooks/useTranslation";
import { FILE_ENDINGS, fileProblem, openDocument, uploadDocument } from "../../services/documentService";
import StatusMessage from "../common/StatusMessage";
import { Paperclip } from "lucide-react";

const UNIQUE_VIOLATION = "23505";
const NOT_ALLOWED = "42501";

// conversation: { client_id, lawyer_id }, already checked by the page
// writable: false shows the history only. The database checks again at every insert.
// onRefused: called when the database no longer accepts anything in this chat
const ChatInterface = ({ conversationId, userId, conversation, writable = true, onRefused }) => {

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(null);
  const [loadError, setLoadError] = useState(false);

  const { t } = useTranslation();
  const senderType = conversation.client_id === userId ? "Client" : "Lawyer";

  const fileInputRef = useRef(null);
  const bottomRef = useRef(null);
  const sendingRef = useRef(false); // state updates too late to stop a double click
  const uploadedRef = useRef(null); // { file, path, id }, so a retry does not upload twice
  const draftRef = useRef(null); // { text, id }, so a retry cannot store the text twice

  useRealtimeMessages(conversationId, setMessages);

  const loadMessages = useCallback(async () => {

    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at");

    if (error) {
      console.error("Load message error:", error);
      setLoadError(true);
      return;
    }

    setLoadError(false);
    setMessages(data || []);

  }, [conversationId]);

  // Load messages initially
  useEffect(() => {
    loadMessages();
  }, [loadMessages]);



  // Auto scroll to newest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);



  function openFilePicker() {
    fileInputRef.current.click();
  }



  // The id is chosen here. When an answer got lost on the way, the retry uses the
  // same id, and "already there" means the first attempt did arrive.
  async function insertMessage(id, content, storagePath) {

    const { error } = await supabase
      .from("messages")
      .insert({
        id,
        conversation_id: conversationId,
        sender_id: userId,
        sender_type: senderType,
        content: content,
        ...(storagePath && { storage_path: storagePath })
      });

    if (error && error.code !== UNIQUE_VIOLATION) throw error;

  }

  async function upload() {

    if (uploadedRef.current?.file !== file) {
      const path = await uploadDocument(conversationId, file);
      uploadedRef.current = { file, path, id: crypto.randomUUID() };
    }
    return uploadedRef.current;

  }

  async function download(msg) {
    setSendError(null);
    try {
      await openDocument(msg, msg.content);
    } catch (err) {
      console.error("Open document error:", err);
      setSendError("documentNotOpened");
    }
  }

  function chooseFile(chosen) {
    const problem = chosen && fileProblem(chosen);
    if (problem) clearFile();
    else setFile(chosen || null);
    setSendError(problem || null);
  }

  function clearFile() {
    setFile(null);
    uploadedRef.current = null;
    // Without this, choosing the same file again does nothing.
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  // Text and document go as two messages. Each one is cleared from the form
  // only after it is saved, so a retry sends just what is still missing.
  async function sendMessage() {

    if (!writable || sendingRef.current || (!text.trim() && !file)) return;

    sendingRef.current = true;
    setSending(true);
    setSendError(null);

    let failure = "messageNotSent";

    try {

      if (text.trim()) {
        if (draftRef.current?.text !== text) draftRef.current = { text, id: crypto.randomUUID() };
        await insertMessage(draftRef.current.id, text);
        draftRef.current = null;
        setText("");
      }

      if (file) {

        failure = "documentNotSent";
        const { id, path } = await upload();
        await insertMessage(id, file.name, path);
        clearFile();

        failure = "documentNotListed";
        const { error } = await supabase
          .from("documents")
          .insert({
            conversation_id: conversationId,
            client_id: conversation.client_id,
            lawyer_id: conversation.lawyer_id,
            file_name: file.name,
            storage_path: path,
            uploaded_by: senderType
          });

        if (error) throw error;

      }

    } catch (err) {

      console.error("Send message error:", err);
      const refused = err.code === NOT_ALLOWED || /row-level security/.test(err.message);
      setSendError(refused ? "chatNotWritable" : failure);
      if (refused) onRefused?.();

    } finally {

      // Show what was saved even when live updates are not connected.
      await loadMessages();
      sendingRef.current = false;
      setSending(false);

    }

  }



  return (

    <div className="max-w-3xl mx-auto sm:p-6">

      {/* CHAT AREA */}

      <div className="border rounded p-4 h-[420px] overflow-y-auto bg-gray-50 space-y-3">

        {messages.map(msg => (

          <div
            key={msg.id}
            className={`flex ${
              msg.sender_id === userId
                ? "justify-end"
                : "justify-start"
            }`}
          >

            <div
              className={`px-3 py-2 rounded-lg shadow max-w-[70%] break-words ${
                msg.sender_id === userId
                  ? "bg-blue-600 text-white"
                  : "bg-white"
              }`}
            >

              {msg.storage_path || msg.file_url ? (

                <button type="button" onClick={() => download(msg)} className="underline text-left">
                  📎 {msg.content}
                </button>

              ) : msg.content}

            </div>

          </div>

        ))}

        <div ref={bottomRef}></div>

      </div>



      {loadError && (
        <StatusMessage className="mt-4" onRetry={loadMessages}>{t("messagesLoadFailed")}</StatusMessage>
      )}

      {sendError && (
        <StatusMessage className="mt-4">{t(sendError)}</StatusMessage>
      )}

      {/* INPUT AREA */}

      {writable && (
      <div className="flex items-center gap-2 mt-4 border rounded px-2 py-2">

        {/* ATTACH FILE */}

        <button
          type="button"
          onClick={openFilePicker}
          disabled={sending}
          aria-label={t("attachDocument")}
          className="p-3 -m-1 text-gray-600 hover:text-blue-600"
        >
          <Paperclip size={20} />
        </button>

        <input
          type="file"
          accept={FILE_ENDINGS.join(",")}
          ref={fileInputRef}
          onChange={(e) => chooseFile(e.target.files[0])}
          className="hidden"
        />


        {/* TEXT INPUT */}

        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          readOnly={sending}
          placeholder={t("typeMessage")}
          aria-label={t("typeMessage")}
          className="flex-1 min-w-0 outline-none"
        />


        {/* SEND BUTTON */}

        <button
          onClick={sendMessage}
          disabled={sending}
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {sending ? t("sending") : t("send")}
        </button>

      </div>
      )}



      {/* FILE PREVIEW */}

      {writable && file && (

        <div className="text-sm text-gray-600 mt-2">
          {t("attached")}: {file.name}
        </div>

      )}

    </div>

  );

};

export default ChatInterface;
