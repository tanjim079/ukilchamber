import { Link } from "react-router-dom";
import { useLanguage } from "../../contexts/LanguageContext";
import { useTranslation } from "../../hooks/useTranslation";
import { canWrite, formatLeft, stateKey, stateNow, timeLeft } from "../../utils/chatState";

const badge = (state) => {
  if (canWrite(state)) return "bg-green-100 text-green-700";
  if (state === "waiting_acceptance" || state === "waiting_payment") return "bg-yellow-100 text-yellow-700";
  return "bg-gray-200 text-gray-700";
};

// What one consultation's chat looks like right now, and the one useful next step.
const ChatStatus = ({ row, readAt, now, showLink = true }) => {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const state = stateNow(row, readAt, now);
  const key = stateKey(state, row.in_progress);
  const left = state === "follow_up" ? timeLeft(row, readAt, now) : null;
  const canBook = row.side === "Client" && row.lawyer_id && ["expired", "history", "closed"].includes(state);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {key && <span className={`px-3 py-1 rounded-full text-xs font-semibold ${badge(state)}`}>{t(key)}</span>}
      {left !== null && <span className="text-xs text-gray-600">{t("timeLeft")}: {formatLeft(left, language)}</span>}
      {showLink && row.conversation_id && (
        <Link
          to={`/chat/${row.conversation_id}`}
          className={`px-3 py-1 rounded text-sm whitespace-nowrap ${canWrite(state) ? "bg-blue-600 text-white hover:bg-blue-700" : "border text-gray-700 hover:bg-gray-100"}`}
        >
          {t(canWrite(state) ? "openChat" : "readChat")}
        </Link>
      )}
      {canBook && (
        <Link to={`/lawyers/${row.lawyer_id}/book`} className="px-3 py-1 rounded text-sm whitespace-nowrap bg-blue-600 text-white hover:bg-blue-700">
          {t("bookAgain")}
        </Link>
      )}
    </div>
  );
};

export default ChatStatus;
