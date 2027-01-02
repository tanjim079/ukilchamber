import { memo } from "react";
import { FileText } from "lucide-react";
import { useTranslation } from "../../hooks/useTranslation";
import { isFile, momentOf, timeOf } from "../../chat/messages";

// status: what to say below an own message (sending, sent, seen), or nothing
// watched: its end is marked, so that useReadMarks can see when it was on the screen
const Message = memo(function Message({ message, mine, status, language, onOpen, busy, watched, children }) {
  const { t } = useTranslation();
  return (
    <li className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div className={`px-3 py-2 rounded-lg shadow max-w-[85%] sm:max-w-[70%] min-w-0 ${mine ? "bg-blue-600 text-white" : "bg-white text-gray-900"}`}>
        <span className="sr-only">{t(mine ? "you" : "otherPerson")}: </span>
        {isFile(message) ? (
          <button type="button" onClick={() => onOpen(message)} disabled={busy} className="flex items-center gap-2 py-1 underline text-left break-words [overflow-wrap:anywhere] disabled:opacity-60">
            <FileText size={18} className="shrink-0" aria-hidden="true" />
            <span className="min-w-0">{message.content}</span>
          </button>
        ) : (
          <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.content}</p>
        )}
        {(message.created_at || status) && (
          <p className={`mt-1 text-xs text-right ${mine ? "text-blue-50" : "text-gray-600"}`}>
            {message.created_at && <time dateTime={momentOf(message).toISOString()}>{timeOf(message, language)}</time>}
            {status && ` · ${t(status)}`}
          </p>
        )}
        {children}
      </div>
      {watched && <span data-end={message.id} aria-hidden="true" className="self-end w-px h-px" />}
    </li>
  );
});

export default Message;
