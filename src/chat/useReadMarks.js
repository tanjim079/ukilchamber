import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { markAllChatRead, markChatRead } from "../services/chatService";
import { isAfter } from "./messages";

const PACE = 1000; // one question at most in this time, however many messages go by
const RETRY = 5000;
export const later = (a, b) => (!a ? b : !b || !isAfter(b, a) ? a : b);

// A message is read when its end was on the screen of a visible tab, and everything unread before it
// too. So messages that were never loaded, or only scrolled past by a jump, stay unread. The page
// says which ones it has seen, and the database, which knows all of them, decides whether that
// leaves no gap.
//
// known: the reader's place as far as the page was told; list: the element that scrolls. Every
// message that may still be unread has an element with data-end at its end.
export function useReadMarks({ conversationId, userId, rows, older, known, list, active, unread, onMoved }) {
  const [own, setOwn] = useState(null);
  const [refused, setRefused] = useState(null); // the question the database answered with "not without a gap"
  const [opened, setOpened] = useState(false);
  const [skipped, setSkipped] = useState(false); // the first unread one is further up than what is on the screen, and was not seen
  const place = useMemo(() => later(known, own), [known, own]);
  const waiting = useMemo(() => rows.filter((m) => m.sender_id !== userId && isAfter(m, place)), [rows, userId, place]);
  // Nothing in the loaded list is from before the place, so something unread may be further up.
  const mayMiss = older && !!rows.length && isAfter(rows[0], place);
  const above = waiting.length ? `${place.id}:${waiting[0].id}` : null;
  let no = refused;
  // When the chat is opened, the numbers tell: more unread ones than loaded (100 means "or more").
  if (!opened && rows.length) { setOpened(true); if (unread >= 100 || unread > waiting.length) setRefused((no = above)); }
  const unreadAbove = !!above && (skipped || (mayMiss && no === above));

  const now = useRef({});
  useEffect(() => { now.current = { place, waiting, mayMiss, refused, onMoved }; });
  const seen = useRef(new Set()), onScreen = useRef(new Set()), work = useRef({ last: 0 });

  const tell = useCallback(async function again() {
    const w = work.current, { place, waiting, mayMiss, refused } = now.current;
    clearTimeout(w.timer);
    w.timer = null;
    if (w.busy) { w.more = true; return; }
    let n = 0;
    while (n < waiting.length && seen.current.has(waiting[n].id)) n++;
    if (!n) return;
    // The same question gets the same answer; only ask again when something has changed.
    const key = mayMiss ? `${place.id}:${waiting[0].id}` : `${place.id}:${waiting[0].id}:${waiting[n - 1].id}:${n}`;
    if (key === refused) return;
    w.busy = true;
    w.last = Date.now();
    try {
      const answer = await markChatRead(conversationId, waiting[0].id, waiting[n - 1].id, n);
      w.failed = 0;
      if (isAfter(answer.my_read, place)) { setOwn((p) => later(p, answer.my_read)); now.current.onMoved?.(); }
      else setRefused(key);
    } catch (err) {
      console.error("Read mark not saved:", err.code || err.name);
      w.failed = Math.min((w.failed || 0) + 1, 5);
      if (!w.gone && !["chat_missing", "message_missing"].includes(err.message)) w.timer = setTimeout(again, RETRY * w.failed);
    } finally {
      w.busy = false;
      if (w.more && !w.gone) w.timer ??= setTimeout(again, PACE);
      w.more = false;
    }
  }, [conversationId]);

  const soon = useCallback(() => {
    const w = work.current;
    w.timer ??= setTimeout(tell, Math.max(0, w.last + PACE - Date.now()));
  }, [tell]);

  const look = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    for (const id of onScreen.current) seen.current.add(id);
    const { waiting } = now.current;
    const first = waiting[0] && !seen.current.has(waiting[0].id) && list.current?.querySelector(`[data-end="${waiting[0].id}"]`);
    setSkipped(!!first && (waiting.some((m) => onScreen.current.has(m.id)) || first.getBoundingClientRect().bottom < list.current.getBoundingClientRect().top));
    soon();
  }, [soon, list]);

  const watcher = useRef(null);
  useEffect(() => {
    if (!active || !list.current) return;
    const there = onScreen.current;
    watcher.current = new IntersectionObserver((entries) => {
      for (const e of entries) there[e.isIntersecting ? "add" : "delete"](e.target.dataset.end);
      look();
    }, { root: list.current });
    return () => { watcher.current.disconnect(); watcher.current = null; there.clear(); };
  }, [active, list, look]);
  // After each change of the list: new messages are watched, and what was seen may now join on.
  useEffect(() => {
    list.current?.querySelectorAll("[data-end]").forEach((el) => watcher.current?.observe(el));
    look();
  }, [rows, place, active, list, look]);

  useEffect(() => {
    const w = work.current;
    w.gone = false;
    const change = () => (document.visibilityState === "visible" ? look() : tell()); // leaving: say it now
    document.addEventListener("visibilitychange", change);
    window.addEventListener("online", tell);
    return () => {
      document.removeEventListener("visibilitychange", change);
      window.removeEventListener("online", tell);
      w.gone = true;
      tell();
      clearTimeout(w.timer);
      w.timer = null;
    };
  }, [look, tell]);

  // Only after the person said so themselves
  const markAll = async () => {
    const last = rows.findLast((m) => m.sender_id !== userId);
    const answer = await markAllChatRead(conversationId, last.id);
    setOwn((p) => later(p, answer.my_read));
    onMoved?.();
  };
  return { place, unreadAbove, mayMiss, firstUnread: waiting[0]?.id, markAll };
}
