import { useLocation, useNavigate, useParams } from "react-router-dom";
import ChatInterface from "../components/chat/ChatInterface";
import ChatStatus from "../components/chat/ChatStatus";
import { useAuth } from "../contexts/AuthContext";
import { useChat } from "../hooks/useChats";
import { useScreenHeight } from "../hooks/useScreenHeight";
import { useTranslation } from "../hooks/useTranslation";
import { canWrite, stateNow } from "../utils/chatState";
import { formatDate } from "../utils/formatDate";
import StatusMessage from "../components/common/StatusMessage";

// Explains why nothing can be sent
const NOTICE = {
  expired: "chatExpiredNotice", paused: "chatPausedNotice", history: "chatHistoryNotice", refund_review: "chatRefundReviewNotice",
  refund_decision: "chatRefundDecisionNotice", read_only: "chatReadOnlyNotice",
  waiting_acceptance: "chatWaitingNotice", waiting_payment: "chatWaitingNotice",
};

const ChatPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { t } = useTranslation();
  const height = useScreenHeight();
  const { row, readAt, now, loading, failed, reload } = useChat(id);

  if (loading) return <div className="p-10 text-center">{t("loadingText")}</div>;

  const state = row && stateNow(row, readAt, now);
  const writable = canWrite(state);

  return (
    <div className="max-w-4xl mx-auto p-2 sm:p-4 flex flex-col min-h-[420px]" style={{ height }}>
      {/* TOP BAR */}
      <div className="flex items-center justify-between mb-2 sm:mb-4">
        {/* A chat opened from outside the site has no page before it */}
        <button onClick={() => (location.key === "default" ? navigate("/messages") : navigate(-1))} className="bg-gray-200 px-4 py-2 rounded hover:bg-gray-300">
          ← {t("back")}
        </button>
      </div>

      {failed && <StatusMessage onRetry={reload}>{t("loadFailed")}</StatusMessage>}
      {!failed && !row && <StatusMessage>{t("chatNotFound")}</StatusMessage>}

      {/* CHAT CARD */}
      {row && (
        <div className="flex-1 min-h-0 flex flex-col bg-white border rounded-lg shadow">
          <div className="flex flex-wrap justify-between items-center gap-2 border-b px-4 py-2 sm:py-3">
            <div className="min-w-0">
              <h1 className="font-semibold text-lg break-words">{row.other_name || t(row.side === "Client" ? "roleLawyer" : "roleClient")}</h1>
              {row.booking_date && <p className="text-sm text-gray-600">{t("consultationOn")} {row.booking_date}, {row.booking_time}</p>}
            </div>
            <ChatStatus row={row} readAt={readAt} now={now} showLink={false} />
          </div>

          <div className="flex-1 min-h-0 flex flex-col p-2 sm:p-4">
            {!writable && <StatusMessage type="info" className="mb-3">{t(NOTICE[state] || "chatClosedNotice")}</StatusMessage>}
            {state === "follow_up" && <p className="text-sm text-gray-600 mb-2">{t("chatEndsSoon").replace("{time}", formatDate(row.chat_expires_at, true))}</p>}
            <ChatInterface key={`${user.id}:${id}`} row={row} userId={user.id} writable={writable} onRefused={reload} />
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatPage;
