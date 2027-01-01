import { useMyChats } from "../../hooks/useChats";
import { useTranslation } from "../../hooks/useTranslation";
import { formatDate } from "../../utils/formatDate";
import StatusMessage from "../common/StatusMessage";
import ChatStatus from "./ChatStatus";

// The list of chats, one per consultation, latest activity first, for a client as well as a lawyer.
const ConsultationChats = () => {
  const { t } = useTranslation();
  const { chats, readAt, now, isPending, isError, data, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useMyChats();

  if (isPending) return <div className="p-10 text-center">{t("loadingText")}</div>;
  if (isError && !data) return <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>;
  if (chats.length === 0) return <StatusMessage type="info">{t("noChatsYet")}</StatusMessage>;

  return (
    <div className="space-y-4">
      {chats.map((c) => (
        <div key={c.conversation_id} className={`border rounded-lg p-4 flex flex-wrap justify-between items-center gap-3 hover:shadow transition ${c.unread ? "border-blue-400 bg-blue-50" : ""}`}>
          <div className="min-w-0">
            <p className="font-semibold text-lg break-words">
              {c.other_name || t(c.side === "Client" ? "roleLawyer" : "roleClient")}
              {c.unread > 0 && <span className="ml-2 inline-block align-middle px-2 py-0.5 rounded-full bg-red-600 text-white text-xs font-bold">{c.unread > 99 ? "99+" : c.unread} {t("unreadMessages")}</span>}
            </p>
            <p className="text-sm text-gray-600">
              {c.booking_date ? `${t("consultationOn")} ${c.booking_date}, ${c.booking_time}` : t("earlierConversation")}
            </p>
            {c.last_message_at && <p className="text-sm text-gray-600">{t("lastMessage")}: {formatDate(c.last_message_at, true)}</p>}
          </div>
          <ChatStatus row={c} readAt={readAt} now={now} />
        </div>
      ))}
      {hasNextPage && (
        <button type="button" onClick={() => fetchNextPage()} disabled={isFetchingNextPage} className="block mx-auto px-4 py-2 border rounded hover:bg-gray-100 disabled:opacity-60">
          {t(isFetchingNextPage ? "loadingText" : "showMore")}
        </button>
      )}
    </div>
  );
};

export default ConsultationChats;
