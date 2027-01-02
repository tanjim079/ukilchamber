import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../services/supabaseClient";
import { getMessages } from "../services/chatService";
import { isAfter, merge } from "./messages";

const POLL_LIVE = 60_000; // also finds what a live connection lost without a word
const POLL_ALONE = 10_000;
const MOST_PAGES = 12;

// The messages of one open chat. A page at a time comes from the database; new ones arrive through
// Realtime, one by one, without loading the list again.
//
// The cursor is the last message up to which nothing can be missing. Only answers of the database
// move it, never a live message: after an interruption, live messages may arrive before the gap in
// front of them is filled. Whenever the connection is made again, and now and then in between,
// everything after the cursor is fetched and merged by id.
export function useChatMessages(conversationId, { otherId, userId, onLost } = {}) {
  const [state, setState] = useState({ rows: [], older: false, status: "loading", trouble: false, otherRead: null, myRead: null });
  const [live, setLive] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const tools = useRef({});
  const lost = useRef(onLost);
  useEffect(() => { lost.current = onLost; });

  const add = useCallback((more) => setState((s) => { const rows = merge(s.rows, more); return rows === s.rows ? s : { ...s, rows }; }), []);

  useEffect(() => {
    let gone = false, cursor = null, loaded = false, running = null, again = false, connected = false, timer;

    const fetchNew = async () => {
      for (let more = true; more && !gone; ) {
        const page = await getMessages(conversationId, cursor ? { after: cursor, limit: 100 } : {});
        if (gone) return;
        const first = !cursor;
        more = !first && page.more;
        cursor = page.rows.at(-1) || cursor;
        loaded = true;
        setState((s) => ({ ...s, rows: merge(s.rows, page.rows), older: first ? page.more : s.older, status: "ready", trouble: false }));
      }
    };
    // One at a time. A call during a running one starts another round after it.
    const sync = () => {
      if (gone) return;
      if (running) { again = true; return running; }
      running = fetchNew()
        .catch((err) => {
          if (gone) return;
          console.error("Messages could not be loaded:", err.code || err.name);
          setState((s) => ({ ...s, status: loaded ? "ready" : "failed", trouble: true }));
          if (err.message === "chat_missing") lost.current?.();
        })
        .finally(() => { running = null; if (again) { again = false; sync(); } });
      return running;
    };
    tools.current.sync = sync;

    const plan = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (document.visibilityState === "visible" && navigator.onLine) sync(); plan(); }, connected ? POLL_LIVE : POLL_ALONE);
    };
    const connection = (up) => { if (gone) return; connected = up; setLive(up); plan(); if (up) sync(); };

    // A name of its own for each opening: leaving and coming back quickly must not meet the old channel.
    const filter = `conversation_id=eq.${conversationId}`;
    const channel = supabase
      .channel(`messages:${conversationId}:${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter }, ({ new: m, errors }) => {
        if (gone) return;
        // A row that is too big or may not be read comes without its content: ask for it properly.
        if (errors?.length || !m?.id || m.content === undefined) return void sync();
        add([{ id: m.id, sender_id: m.sender_id, content: m.content, created_at: m.created_at, storage_path: m.storage_path, old_file: !!m.file_url }]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_reads", filter }, ({ new: r }) => {
        const whose = { [otherId]: "otherRead", [userId]: "myRead" }[r?.user_id]; // myRead: from another tab or device
        if (!gone && whose) setState((s) => { const place = { created_at: r.read_at, id: r.read_id }; return s[whose] && !isAfter(place, s[whose]) ? s : { ...s, [whose]: place }; });
      })
      // "Joined" comes before the database part is ready; this message says that it is.
      .on("system", {}, (m) => { if (m.extension === "postgres_changes") connection(m.status === "ok"); })
      .subscribe((status) => { if (status !== "SUBSCRIBED") connection(false); });

    const wake = () => { if (document.visibilityState === "visible") sync(); };
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", wake);
    sync();
    plan();
    return () => {
      gone = true;
      clearTimeout(timer);
      window.removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", wake);
      supabase.removeChannel(channel);
    };
  }, [conversationId, otherId, userId, add]);

  const first = state.rows[0];
  // One page, or with `back` as many as it takes to reach that place, but not without an end
  const loadOlder = useCallback(async (back = null) => {
    if (tools.current.older || !first) return false;
    tools.current.older = true;
    setLoadingOlder(true);
    try {
      let before = first, more = true;
      for (let pages = 0; more && pages < (back ? MOST_PAGES : 1); pages++) {
        const page = await getMessages(conversationId, { before });
        before = page.rows[0];
        more = page.more && (!back || isAfter(before, back));
        setState((s) => ({ ...s, rows: merge(s.rows, page.rows), older: page.more, trouble: false }));
      }
      return !more;
    } catch (err) {
      console.error("Older messages could not be loaded:", err.code || err.name);
      setState((s) => ({ ...s, trouble: true }));
      return false;
    } finally {
      tools.current.older = false;
      setLoadingOlder(false);
    }
  }, [conversationId, first]);

  const reload = useCallback(() => tools.current.sync?.(), []);
  return { ...state, live, loadingOlder, loadOlder, reload, add };
}
