import { Link } from "react-router-dom";
import { useTranslation } from "../../hooks/useTranslation";
import { formatDate } from "../../utils/formatDate";
import { noteLink, noteText } from "../../utils/notificationText";

const NotificationItem = ({ note, role, onRead }) => {
  const { t } = useTranslation();
  return (
    <li className={`px-4 py-3 border-b last:border-b-0 ${note.read ? "" : "bg-blue-50"}`}>
      <p className={`break-words ${note.read ? "" : "font-semibold"}`}>{noteText(note, t)}</p>
      {note.booking_date && <p className="text-sm text-gray-700">{note.booking_date}, {note.booking_time} · {note.ref}</p>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm">
        <time dateTime={note.created_at} className="text-gray-600">{formatDate(note.created_at, true)}</time>
        <Link to={noteLink(note, role)} onClick={() => !note.read && onRead(note.id)} className="text-blue-700 underline">{t("openIt")}</Link>
        {!note.read && <button type="button" onClick={() => onRead(note.id)} className="text-blue-700 underline">{t("markRead")}</button>}
      </div>
    </li>
  );
};

export default NotificationItem;
