import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, FolderOpen, Paperclip, Search, X } from "lucide-react";
import { useLanguage } from "../../contexts/LanguageContext";
import { useTranslation } from "../../hooks/useTranslation";
import { useOnline } from "../../hooks/useOnline";
import { useChatMessages } from "../../chat/useChatMessages";
import { later, useReadMarks } from "../../chat/useReadMarks";
import { useTyping } from "../../chat/useTyping";
import { dayOf, isAfter, isFile } from "../../chat/messages";
import { currentLogin, getDraft, keepDraft } from "../../chat/drafts";
import { isRefused, sendMessage } from "../../services/chatService";
import { checkDocument, FILE_ENDINGS, fileProblem, openDocument, placeFor, uploadDocument } from "../../services/documentService";
import { canWrite } from "../../utils/chatState";
import ConfirmDialog from "../common/ConfirmDialog";
import StatusMessage from "../common/StatusMessage";
import ChatLookup from "./ChatLookup";
import Message from "./Message";

const MAX_LENGTH = 5000; // the database has the same limit
const NEAR_END = 80; // px
const isNear = (box) => box.scrollHeight - box.scrollTop - box.clientHeight < NEAR_END;
// What the server says about a file, as a text. These files cannot be sent; another one can.
const FILE_TEXT = { file_wrong_type: "documentWrongContent", file_broken: "documentBroken", file_macros: "documentMacros", file_empty: "documentEmpty", file_too_big: "documentTooBig" };

// row: this chat as my_chat gives it; writable: false shows the history only. The database checks
// again at every message. onRefused: reads the chat again and gives the new row.
const ChatInterface = ({ row, userId, writable = true, onRefused }) => {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const online = useOnline();
  const conversationId = row.conversation_id;
  const otherId = row.client_id === userId ? row.lawyer_id : row.client_id;

  const { rows, older, status, trouble, otherRead, myRead, live, loadingOlder, loadOlder, reload, add } = useChatMessages(conversationId, { otherId, userId, onLost: onRefused });
  const [otherTypes, tellTyping] = useTyping(conversationId, userId, writable);

  const [start] = useState(() => ({ login: currentLogin(), ...getDraft(userId, conversationId) }));
  const [text, setText] = useState(start.text || "");
  const [outbox, setOutbox] = useState(start.failed || []); // { id, content, state: "sending" | "failed" }
  const [attached, setAttached] = useState(start.attached || null); // { file, path, id }
  const [progress, setProgress] = useState(null); // null: not sending; 0 to 1: uploading; "checking"
  const [problem, setProblem] = useState(null);
  const [opening, setOpening] = useState(null);
  const [view, setView] = useState("chat"); // or "search", "files"
  const [atEnd, setAtEnd] = useState(true);
  const [missed, setMissed] = useState(0); // arrived while reading further up

  const list = useRef(null);
  const input = useRef(null);
  const picker = useRef(null);
  const upload = useRef(null); // the AbortController of a running upload
  const queue = useRef(Promise.resolve());
  const kept = useRef(start.keptId ? { id: start.keptId, text: start.text } : null); // text that came back into the box keeps its id
  const now = useRef({});
  useEffect(() => { now.current = { text, outbox, attached, keptId: kept.current?.text === text ? kept.current.id : null }; });

  // Leaving the chat keeps what is not sent. What is still on its way may have arrived; with the
  // same id it can be sent again without a double.
  useEffect(() => () => {
    const { outbox: out, ...rest } = now.current;
    upload.current?.abort();
    keepDraft(userId, conversationId, { ...rest, failed: out.map((m) => ({ ...m, state: "failed" })) }, start.login);
  }, [userId, conversationId, start]);

  /* ---------------- READ UP TO HERE ---------------- */

  const queryClient = useQueryClient();
  const known = useMemo(() => later(row.my_read, myRead), [row.my_read, myRead]);
  const { place, unreadAbove, firstUnread, mayMiss, markAll } = useReadMarks({
    conversationId, userId, rows, older, known, list, active: view === "chat", unread: row.unread,
    // With a live connection useInbox hears of it; without one the badge and the lists ask now.
    onMoved: () => { if (!live) for (const what of ["chats", "notifications"]) queryClient.invalidateQueries({ queryKey: [what, userId] }); },
  });
  const [opened] = useState({ place: row.my_read, unread: row.unread }); // where the reader was when the chat was opened
  const [divider, setDivider] = useState(null); // the first message after it, if there was one
  const [asking, setAsking] = useState(false);
  const firstNew = opened.unread > 0 && !(mayMiss && unreadAbove) && rows.find((m) => m.sender_id !== userId && isAfter(m, opened.place))?.id;
  if (!divider && firstNew) setDivider(firstNew);
  const goUp = useRef(false); // to the first unread message, as soon as it is loaded

  /* ---------------- SCROLLING ---------------- */

  const before = useRef({ height: 0, firstId: null, lastId: null, near: true });
  const showAtTop = useCallback((element) => {
    const box = list.current;
    box.scrollTop += element.getBoundingClientRect().top - box.getBoundingClientRect().top;
    before.current.near = isNear(box);
    setAtEnd(before.current.near);
  }, []);
  const waiting = outbox.filter((m) => !rows.some((r) => r.id === m.id));
  useLayoutEffect(() => {
    const box = list.current, old = before.current;
    if (!box) return;
    const firstId = rows[0]?.id, last = rows.at(-1);
    const first = !old.firstId ? box.querySelector("[data-divider]") : goUp.current && !mayMiss && box.querySelector(`[data-end="${firstUnread}"]`)?.parentElement;
    if (first) { goUp.current = false; showAtTop(first); }
    else if (!old.firstId || old.near) box.scrollTop = box.scrollHeight;
    else if (firstId !== old.firstId) box.scrollTop += box.scrollHeight - old.height; // older ones came in above: stay at the same message
    if (old.lastId && last && last.id !== old.lastId && !old.near) {
      const place = rows.findIndex((m) => m.id === old.lastId);
      setMissed((n) => n + rows.slice(place + 1).filter((m) => m.sender_id !== userId).length);
    }
    before.current = { ...old, height: box.scrollHeight, firstId, lastId: last?.id };
  }, [rows, waiting.length, otherTypes, view, userId, mayMiss, firstUnread, showAtTop]);

  const toUnread = async () => {
    if (!mayMiss) return showAtTop(list.current.querySelector(`[data-end="${firstUnread}"]`).parentElement);
    before.current.near = false;
    goUp.current = true;
    if (!(await loadOlder(place))) goUp.current = false; // very many, or no connection: the button is still there
  };

  const onScroll = () => {
    const box = list.current;
    const near = isNear(box);
    before.current.near = near;
    setAtEnd(near);
    if (near) setMissed(0);
    if (box.scrollTop < NEAR_END && box.scrollHeight > box.clientHeight && older && !loadingOlder && !trouble) loadOlder();
  };
  const toEnd = useCallback(() => {
    before.current.near = true;
    setAtEnd(true);
    setMissed(0);
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, []);
  // A smaller screen (the keyboard of a phone) must not hide the last message.
  useEffect(() => {
    if (view !== "chat" || !list.current || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => { if (before.current.near && list.current) list.current.scrollTop = list.current.scrollHeight; });
    watch.observe(list.current);
    return () => watch.disconnect();
  }, [view]);

  const seenUpTo = [row.other_read, otherRead].filter(Boolean).reduce((a, b) => (a && isAfter(a, b) ? a : b), null);
  const lastMine = rows.findLast((m) => m.sender_id === userId);
  const mineStatus = lastMine && (seenUpTo && !isAfter(lastMine, seenUpTo) ? "messageSeen" : "messageSent");

  /* ---------------- SENDING ---------------- */

  // Reads the chat again and says why nothing was accepted. otherwise: the reason when the chat is open
  const refused = async (otherwise = "chatNotWritable") => {
    const fresh = (await onRefused?.())?.data;
    setProblem(fresh && canWrite(fresh.chat_state) ? otherwise : "chatNotWritable");
  };

  // One after the other, so they arrive in the order they were written.
  const deliver = (message) => {
    queue.current = queue.current.then(async () => {
      try {
        add([await sendMessage({ id: message.id, conversationId, userId, side: row.side, content: message.content })]);
        setOutbox((all) => all.filter((m) => m.id !== message.id));
      } catch (err) {
        console.error("Message not sent:", err.code || err.name);
        // Back into the box when that is empty; otherwise it waits in the list.
        if (!now.current.text) {
          kept.current = { id: message.id, text: message.content };
          setText(message.content);
          setOutbox((all) => all.filter((m) => m.id !== message.id));
        } else setOutbox((all) => all.map((m) => (m.id === message.id ? { ...m, state: "failed" } : m)));
        if (isRefused(err)) await refused();
        else setProblem({ message_too_long: "messageTooLong", too_many_messages: "tooManyMessages" }[err.message] || "messageNotSent");
      }
    });
  };

  const sendText = () => {
    if (!text.trim()) return;
    const message = { id: kept.current?.text === text ? kept.current.id : crypto.randomUUID(), content: text, state: "sending" };
    kept.current = null;
    now.current.text = ""; // a second click in the same moment finds nothing to send
    setOutbox((all) => [...all, message]);
    setText("");
    tellTyping(false);
    deliver(message);
  };

  const retry = (message) => {
    setProblem(null);
    setOutbox((all) => all.map((m) => (m.id === message.id ? { ...m, state: "sending" } : m)));
    deliver(message);
  };

  const detach = () => {
    upload.current?.abort();
    setAttached(null);
    // Without this, choosing the same file again does nothing.
    if (picker.current) picker.current.value = "";
  };

  const choose = (file) => {
    if (!file) return;
    const wrong = fileProblem(file);
    if (wrong) detach();
    else setAttached({ file, path: placeFor(conversationId, file), id: crypto.randomUUID() });
    setProblem(wrong);
  };

  // Upload, look at the content, send: each step may be repeated, and a retry goes on with the same
  // place and the same message.
  const sendFile = async () => {
    if (!attached || upload.current) return;
    const { file, path, id } = attached, control = new AbortController();
    upload.current = control;
    setProgress(0);
    try {
      await uploadDocument(path, file, { onProgress: setProgress, signal: control.signal });
      setProgress("checking");
      await checkDocument(conversationId, path, file.name, control.signal);
      add([await sendMessage({ id, conversationId, userId, side: row.side, content: file.name, path })]);
      detach();
    } catch (err) {
      if (err.code === "aborted") return;
      console.error("Document not sent:", err.code || err.name);
      if (FILE_TEXT[err.code]) { detach(); setProblem(FILE_TEXT[err.code]); }
      else if (isRefused(err)) await refused("tooManyDocuments");
      else {
        if (err.code === "file_missing") setAttached((a) => a && { ...a, path: placeFor(conversationId, file) });
        setProblem("documentNotSent");
      }
    } finally {
      upload.current = null;
      setProgress(null);
    }
  };

  const send = () => {
    if (!writable || (!now.current.text?.trim() && !attached)) return;
    setProblem(null);
    toEnd();
    sendText();
    sendFile();
  };

  const onKeyDown = (e) => {
    // Enter sends where there is a real keyboard. Not while a Bangla word is being composed.
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || window.matchMedia?.("(pointer: coarse)").matches) return;
    e.preventDefault();
    send();
  };

  useEffect(() => {
    const box = input.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 140)}px`;
  }, [text, view, writable]);

  const open = useCallback(async (message) => {
    setProblem(null);
    setOpening(message.id);
    try {
      await openDocument(message, message.content);
    } catch (err) {
      console.error("Document not opened:", err.name);
      setProblem("documentNotOpened");
    } finally {
      setOpening(null);
    }
  }, []);

  /* ---------------- PAGE ---------------- */

  const other = row.other_name || t("otherPerson");
  const tab = (name, label, Icon) => (
    <button type="button" aria-pressed={view === name} aria-label={t(label)} title={t(label)} onClick={() => setView(view === name ? "chat" : name)}
      className={`p-2 rounded border ${view === name ? "bg-blue-600 text-white" : "text-gray-700 hover:bg-gray-100"}`}>
      {view === name ? <X size={18} aria-hidden="true" /> : <Icon size={18} aria-hidden="true" />}
    </button>
  );
  let day;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 min-h-9">
        <p className="text-sm text-gray-600 min-w-0 truncate" aria-live="polite">{otherTypes && writable ? t("isTyping").replace("{name}", other) : ""}</p>
        <div className="flex gap-2 shrink-0">{tab("search", "searchMessages", Search)}{tab("files", "chatDocuments", FolderOpen)}</div>
      </div>

      {!online ? <StatusMessage type="warning">{t("youAreOffline")}</StatusMessage>
        : trouble && status === "ready" && <StatusMessage type="warning" onRetry={reload}>{t("messagesNotCurrent")}</StatusMessage>}

      {view !== "chat" ? (
        <ChatLookup key={view} conversationId={conversationId} userId={userId} files={view === "files"} language={language} onOpen={open} opening={opening} />
      ) : (
        <div className="relative flex-1 min-h-0 flex flex-col">
          {unreadAbove && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-2 px-3 py-2 border border-blue-300 bg-blue-50 rounded text-sm text-blue-900">
              <p role="status" className="min-w-0 flex-1 basis-48">{t("unreadAbove")}</p>
              <button type="button" onClick={toUnread} disabled={loadingOlder} className="underline py-1 disabled:opacity-60">{t(loadingOlder ? "loadingText" : "toFirstUnread")}</button>
              <button type="button" onClick={() => setAsking(true)} className="underline py-1">{t("markChatAllRead")}</button>
            </div>
          )}
          <div ref={list} onScroll={onScroll} tabIndex={0} role="region" aria-label={t("messages")} aria-busy={status === "loading" || loadingOlder} data-live={live}
            className="flex-1 min-h-0 border rounded p-3 sm:p-4 overflow-y-auto overscroll-contain bg-gray-50 [overflow-anchor:none]">
            {status === "loading" && <p className="text-center text-gray-600 py-6">{t("loadingText")}</p>}
            {status === "failed" && online && <StatusMessage onRetry={reload}>{t("messagesLoadFailed")}</StatusMessage>}
            {status === "ready" && !rows.length && !waiting.length && <p className="text-center text-gray-600 py-6">{t("noMessagesYet")}</p>}
            {older && (
              <button type="button" onClick={() => loadOlder()} disabled={loadingOlder} className="block mx-auto mb-3 px-4 py-2 text-sm border rounded bg-white hover:bg-gray-100 disabled:opacity-60">
                {t(loadingOlder ? "loadingText" : "olderMessages")}
              </button>
            )}
            <ul className="space-y-3">
              {rows.map((m) => {
                const date = dayOf(m, language) || t("dateUnknown"), fresh = date !== day;
                day = date;
                return (
                  <Fragment key={m.id}>
                    {m.id === divider && <li data-divider className="flex items-center gap-3 text-sm text-blue-700 before:flex-1 before:border-t before:border-blue-300 after:flex-1 after:border-t after:border-blue-300">{t("newMessages")}</li>}
                    {fresh && <li className="text-center"><span className="inline-block px-3 py-1 rounded-full bg-gray-200 text-gray-700 text-xs">{date}</span></li>}
                    <Message message={m} mine={m.sender_id === userId} status={m === lastMine ? mineStatus : null} language={language} onOpen={open} busy={isFile(m) && opening === m.id} watched={m.sender_id !== userId && isAfter(m, opened.place)} />
                  </Fragment>
                );
              })}
              {waiting.map((m) => (
                <Message key={m.id} message={m} mine status={m.state === "sending" ? "sending" : "notSent"} language={language}>
                  {m.state === "failed" && (
                    <p className="flex justify-end gap-3 text-sm mt-1">
                      {writable && <button type="button" className="underline py-1" onClick={() => retry(m)}>{t("tryAgain")}</button>}
                      <button type="button" className="underline py-1" onClick={() => setOutbox((all) => all.filter((x) => x.id !== m.id))}>{t("remove")}</button>
                    </p>
                  )}
                </Message>
              ))}
            </ul>
          </div>
          {!atEnd && (
            <button type="button" onClick={toEnd} className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-2 rounded-full bg-blue-600 text-white text-sm shadow-lg hover:bg-blue-700">
              <ArrowDown size={16} aria-hidden="true" />{missed ? `${t("newMessages")} (${missed})` : t("latestMessages")}
            </button>
          )}
          <p className="sr-only" role="status">{missed ? `${t("newMessages")}: ${missed}` : ""}</p>
        </div>
      )}

      {asking && <ConfirmDialog title={t("markChatAllRead")} text={t("markChatAllReadText")} confirmLabel={t("markChatAllRead")} onConfirm={markAll} onClose={() => setAsking(false)} />}
      {problem && <StatusMessage>{t(problem)}</StatusMessage>}

      {writable && view === "chat" && (
        <div>
          {attached && (
            <div className="flex items-center gap-3 text-sm text-gray-700 mb-2">
              <p className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                <span>{t("attached")}: {attached.file.name}</span>
                {progress !== null && <span role="status" className="block text-gray-600">{progress === "checking" ? t("documentChecking") : `${t("uploading")} ${Math.round(progress * 100)}%`}</span>}
                {typeof progress === "number" && <progress value={progress} max="1" aria-label={t("uploading")} className="w-full h-2" />}
              </p>
              <button type="button" onClick={detach} className="px-3 py-2 border rounded hover:bg-gray-100">{t(progress !== null ? "stopUpload" : "remove")}</button>
            </div>
          )}
          <div className="flex items-end gap-2 border rounded px-2 py-2 bg-white focus-within:ring-2 focus-within:ring-blue-500">
            <button type="button" onClick={() => picker.current.click()} disabled={progress !== null} aria-label={t("attachDocument")} className="p-3 -m-1 text-gray-600 hover:text-blue-600 disabled:opacity-50">
              <Paperclip size={20} aria-hidden="true" />
            </button>
            <input type="file" accept={FILE_ENDINGS.join(",")} ref={picker} onChange={(e) => choose(e.target.files[0])} className="hidden" />
            <textarea
              ref={input} value={text} rows={1} maxLength={MAX_LENGTH}
              onChange={(e) => { setText(e.target.value); tellTyping(!!e.target.value); }}
              onBlur={() => tellTyping(false)} onKeyDown={onKeyDown}
              placeholder={t("typeMessage")} aria-label={t("typeMessage")}
              className="flex-1 min-w-0 outline-none resize-none py-2 text-base"
            />
            <button type="button" onClick={send} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50">{t("send")}</button>
          </div>
          {text.length > MAX_LENGTH - 200 && <p className="text-xs text-gray-600 mt-1 text-right" role="status">{text.length} / {MAX_LENGTH}</p>}
        </div>
      )}
    </div>
  );
};

export default ChatInterface;
