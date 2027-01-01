import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../services/supabaseClient";

const TELL_EVERY = 3000;
const SHOW_FOR = 5000;
let leaving = Promise.resolve(); // the channel has a fixed name, so the old one must be gone before a new one comes

// "Is typing", through a private channel that only the two people of this chat can join. Nothing is
// stored, nothing says when somebody was last here, and without a connection it simply stays quiet.
export function useTyping(conversationId, userId, enabled) {
  const [typing, setTyping] = useState(false);
  const channel = useRef(null);
  const told = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let gone = false, timer, mine;
    leaving.then(() => {
      if (gone) return;
      mine = supabase
        .channel(`chat:${conversationId}`, { config: { private: true, broadcast: { self: false } } })
        .on("broadcast", { event: "typing" }, ({ payload }) => {
          if (gone || payload?.by === userId) return; // my other tab
          clearTimeout(timer);
          setTyping(payload?.on !== false);
          timer = setTimeout(() => setTyping(false), SHOW_FOR);
        })
        .subscribe((status) => { channel.current = status === "SUBSCRIBED" ? mine : null; });
    });
    return () => {
      gone = true;
      clearTimeout(timer);
      channel.current = null;
      setTyping(false);
      if (mine) leaving = supabase.removeChannel(mine).catch(() => {});
    };
  }, [conversationId, userId, enabled]);

  const tell = useCallback((on) => {
    const now = Date.now();
    if (!channel.current || (on ? now - told.current < TELL_EVERY : !told.current)) return;
    told.current = on ? now : 0;
    channel.current.send({ type: "broadcast", event: "typing", payload: { by: userId, on } });
  }, [userId]);

  return [typing, tell];
}
