import { useEffect } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { getChat, getChats, getUnreadChats } from "../services/chatService";
import { supabase } from "../services/supabaseClient";
import { useNow } from "./useNow";

const settings = { staleTime: 0, refetchInterval: 60_000, refetchOnWindowFocus: true, retry: false, networkMode: "always" };

// The list of chats, latest activity first, a page at a time
export function useMyChats() {
  const { user } = useAuth();
  const query = useInfiniteQuery({
    queryKey: ["chats", user?.id, "list"],
    queryFn: ({ pageParam }) => getChats(pageParam),
    initialPageParam: null,
    getNextPageParam: (page) => (page.more ? page.rows.at(-1) : undefined),
    enabled: !!user,
    ...settings,
  });
  // A chat may move to an earlier page while the next one is being loaded.
  const chats = [...new Map((query.data?.pages || []).flatMap((p) => p.rows).map((c) => [c.conversation_id, c])).values()];
  return { ...query, chats, readAt: query.dataUpdatedAt, now: useNow(query.dataUpdatedAt) };
}

// One chat with its state. `now` moves along, so a chat that ends while the page is open also ends
// on the page. row: null when it does not exist or is somebody else's.
export function useChat(id) {
  const { user } = useAuth();
  const query = useQuery({ queryKey: ["chats", user?.id, "one", id], queryFn: () => getChat(id), enabled: !!user, ...settings, gcTime: 0 }); // never an old answer: where the reader stopped is in it
  return {
    row: query.data,
    readAt: query.dataUpdatedAt,
    now: useNow(query.dataUpdatedAt),
    loading: query.isPending || (query.isError && query.isFetching && query.data === undefined),
    failed: query.isError && query.data === undefined,
    reload: query.refetch,
  };
}

const hasChats = (role) => role === "client" || role === "lawyer";

// How many chats hold something unread
export function useUnreadChats() {
  const { user, role } = useAuth();
  return useQuery({ queryKey: ["chats", user?.id, "unread"], queryFn: getUnreadChats, enabled: !!user && hasChats(role), ...settings }).data || 0;
}

// One live connection per tab that only says "something changed"; the lists then ask the database.
// A burst of messages is one question.
export function useInbox() {
  const { user, role } = useAuth();
  const queryClient = useQueryClient();
  const userId = hasChats(role) ? user?.id : null;
  useEffect(() => {
    if (!userId) return;
    let timer;
    const changed = () => {
      timer ??= setTimeout(() => {
        timer = undefined;
        queryClient.invalidateQueries({ queryKey: ["chats", userId] });
        queryClient.invalidateQueries({ queryKey: ["notifications", userId] });
      }, 1000);
    };
    const channel = supabase
      .channel(`inbox:${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, changed)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_reads", filter: `user_id=eq.${userId}` }, changed)
      .subscribe();
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);
}
