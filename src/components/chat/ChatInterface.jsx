import { useCallback, useEffect, useState, useRef } from "react";
import { supabase } from "../../lib/supabase";
import useRealtimeMessages from "../../chat/hooks/useRealtimeMessages";
import { useTranslation } from "../../hooks/useTranslation";
import StatusMessage from "../common/StatusMessage";
import { Paperclip } from "lucide-react";

// conversation: { client_id, lawyer_id }, already checked by the page
const ChatInterface = ({ conversationId, userId, conversation }) => {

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
  const uploadedRef = useRef(null); // { file, url }, so a retry does not upload twice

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



  async function insertMessage(content, fileUrl) {

    const { error } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        sender_id: userId,
        sender_type: senderType,
        content: content,
        file_url: fileUrl
      });

    if (error) throw error;

  }

  async function upload() {

    if (uploadedRef.current?.file === file) return uploadedRef.current.url;

    const filePath = `chat/${Date.now()}_${file.name}`;

    const { error } = await supabase.storage
      .from("documents")
      .upload(filePath, file);

    if (error) throw error;

    const { data } = supabase.storage
      .from("documents")
      .getPublicUrl(filePath);

    uploadedRef.current = { file, url: data.publicUrl };
    return data.publicUrl;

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

    if (sendingRef.current || (!text.trim() && !file)) return;

    sendingRef.current = true;
    setSending(true);
    setSendError(null);

    let failure = "messageNotSent";

    try {

      if (text.trim()) {
        await insertMessage(text, null);
        setText("");
      }

      if (file) {

        failure = "documentNotSent";
        const fileUrl = await upload();
        await insertMessage(file.name, fileUrl);
        clearFile();

        failure = "documentNotListed";
        const { error } = await supabase
          .from("documents")
          .insert({
            conversation_id: conversationId,
            client_id: conversation.client_id,
            lawyer_id: conversation.lawyer_id,
            file_name: file.name,
            file_url: fileUrl,
            uploaded_by: senderType
          });

        if (error) throw error;

      }

    } catch (err) {

      console.error("Send message error:", err);
      setSendError(failure);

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

              {msg.file_url ? (

                <a
                  href={msg.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  📎 {msg.content}
                </a>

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

      <div className="flex items-center gap-2 mt-4 border rounded px-2 py-2">

        {/* ATTACH FILE */}

        <button
          type="button"
          onClick={openFilePicker}
          disabled={sending}
          aria-label="Attach a document"
          className="p-3 -m-1 text-gray-600 hover:text-blue-600"
        >
          <Paperclip size={20} />
        </button>

        <input
          type="file"
          ref={fileInputRef}
          onChange={(e) => setFile(e.target.files[0] || null)}
          className="hidden"
        />


        {/* TEXT INPUT */}

        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          readOnly={sending}
          placeholder="Type a message..."
          className="flex-1 min-w-0 outline-none"
        />


        {/* SEND BUTTON */}

        <button
          onClick={sendMessage}
          disabled={sending}
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {sending ? t("sending") : "Send"}
        </button>

      </div>



      {/* FILE PREVIEW */}

      {file && (

        <div className="text-sm text-gray-600 mt-2">
          Attached: {file.name}
        </div>

      )}

    </div>

  );

};

export default ChatInterface;
