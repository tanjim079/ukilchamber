import { useParams, useNavigate } from "react-router-dom";
import ChatInterface from "../components/chat/ChatInterface";
import ChatStatus from "../components/chat/ChatStatus";
import { useAuth } from "../contexts/AuthContext";
import { useConsultations } from "../hooks/useConsultations";
import { useTranslation } from "../hooks/useTranslation";
import { canWrite, stateNow } from "../utils/chatState";
import StatusMessage from "../components/common/StatusMessage";

// Explains why nothing can be sent
const NOTICE = { expired: "chatExpiredNotice", paused: "chatPausedNotice", history: "chatHistoryNotice" };

const ChatPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useTranslation();
  const { consultations, readAt, now, loading, failed, reload } = useConsultations();

  if (loading) return <div className="p-10 text-center">{t("loadingText")}</div>;

  const row = consultations.find((c) => c.conversation_id === id);
  const state = row && stateNow(row, readAt, now);
  const writable = canWrite(state);

  return (
    <div className="max-w-4xl mx-auto p-4">
      {/* TOP BAR */}
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => navigate(-1)} className="bg-gray-200 px-4 py-2 rounded hover:bg-gray-300">
          ← {t("back")}
        </button>
      </div>

      {failed && <StatusMessage onRetry={reload}>{t("loadFailed")}</StatusMessage>}
      {!failed && !row && <StatusMessage>{t("chatNotFound")}</StatusMessage>}

      {/* CHAT CARD */}
      {row && (
        <div className="bg-white border rounded-lg shadow">
          <div className="flex flex-wrap justify-between items-center gap-2 border-b px-4 py-3">
            <div>
              <h1 className="font-semibold text-lg">{row.other_name || t(row.side === "Client" ? "roleLawyer" : "roleClient")}</h1>
              {row.booking_date && <p className="text-sm text-gray-500">{t("consultationOn")} {row.booking_date}, {row.booking_time}</p>}
            </div>
            <ChatStatus row={row} readAt={readAt} now={now} showLink={false} />
          </div>

          <div className="p-4">
            {!writable && <StatusMessage type="info" className="mb-4">{t(NOTICE[state] || "chatClosedNotice")}</StatusMessage>}
            <ChatInterface
              key={id}
              conversationId={id}
              userId={user.id}
              conversation={row}
              writable={writable}
              onRefused={reload}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatPage;
