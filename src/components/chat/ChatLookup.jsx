import { useEffect, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useTranslation } from "../../hooks/useTranslation";
import { getMessages } from "../../services/chatService";
import { dayOf, isFile } from "../../chat/messages";
import StatusMessage from "../common/StatusMessage";
import Message from "./Message";

// Finds messages of this chat, or lists its documents. The database searches, in this one chat
// only, and only for its two people.
const ChatLookup = ({ conversationId, userId, files, language, onOpen, opening }) => {
  const { t } = useTranslation();
  const [typed, setTyped] = useState("");
  const [find, setFind] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setFind(typed.trim()), 400);
    return () => clearTimeout(timer);
  }, [typed]);

  const { data, isError, isFetching, hasNextPage, fetchNextPage, refetch } = useInfiniteQuery({
    queryKey: ["chats", userId, "lookup", conversationId, files, find],
    queryFn: ({ pageParam }) => getMessages(conversationId, { limit: 30, before: pageParam, files, find: find || null }),
    initialPageParam: null,
    getNextPageParam: (page) => (page.more ? page.rows[0] : undefined),
    enabled: files || !!find,
    staleTime: 0,
    gcTime: 0, // what was searched for does not stay
    retry: false,
    networkMode: "always",
  });
  const rows = (data?.pages || []).flatMap((p) => [...p.rows].reverse()); // newest first

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <input
        type="search" value={typed} maxLength={100} onChange={(e) => setTyped(e.target.value)} autoFocus
        placeholder={t(files ? "searchDocuments" : "searchMessages")} aria-label={t(files ? "searchDocuments" : "searchMessages")}
        className="border rounded px-3 py-2 w-full"
      />
      <div className="flex-1 min-h-0 overflow-y-auto bg-gray-50 border rounded p-3" tabIndex={0} role="region" aria-label={t(files ? "chatDocuments" : "searchResults")} aria-busy={isFetching}>
        {isError && <StatusMessage onRetry={refetch}>{t("messagesLoadFailed")}</StatusMessage>}
        {data && !rows.length && <p className="text-gray-600 text-center py-6" role="status">{t(files && !find ? "noDocumentsYet" : "nothingFound")}</p>}
        <ul className="space-y-4">
          {rows.map((m) => (
            <li key={m.id}>
              <p className="text-xs text-gray-600 mb-1">{dayOf(m, language) || t("dateUnknown")}</p>
              <ul><Message message={m} mine={m.sender_id === userId} language={language} onOpen={onOpen} busy={isFile(m) && opening === m.id} /></ul>
            </li>
          ))}
        </ul>
        {hasNextPage && (
          <button type="button" onClick={() => fetchNextPage()} disabled={isFetching} className="block mx-auto mt-4 px-4 py-2 border rounded bg-white hover:bg-gray-100 disabled:opacity-60">
            {t(isFetching ? "loadingText" : "showMore")}
          </button>
        )}
      </div>
    </div>
  );
};

export default ChatLookup;
