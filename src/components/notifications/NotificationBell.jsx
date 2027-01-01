import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bell } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useTranslation } from "../../hooks/useTranslation";
import { useNotifications } from "../../hooks/useNotifications";
import NotificationItem from "./NotificationItem";

const NotificationBell = () => {
  const { role } = useAuth();
  const { t } = useTranslation();
  const { data, isError, markRead } = useNotifications(1, 10);
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const button = useRef(null);
  const unread = data?.unread || 0;

  useEffect(() => {
    if (!open) return;
    const outside = (e) => !box.current?.contains(e.target) && setOpen(false);
    const escape = (e) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  return (
    <div className="relative" ref={box}>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={unread ? `${t("notifications")}: ${unread} ${t("unreadCount")}` : t("notifications")}
        className="relative p-2 rounded-full text-gray-700 hover:text-blue-600 hover:bg-blue-50"
      >
        <Bell className="w-6 h-6" aria-hidden="true" />
        {unread > 0 && (
          <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        // Fixed to the screen on a phone, so it never sticks out at the side
        <section aria-label={t("notifications")} className="fixed inset-x-2 top-16 sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96 max-h-[70vh] overflow-y-auto bg-white text-gray-900 border rounded-lg shadow-lg z-50">
          <div className="flex flex-wrap justify-between items-center gap-2 px-4 py-3 border-b">
            <h2 className="font-bold">{t("notifications")}</h2>
            {unread > 0 && <button type="button" onClick={() => markRead()} className="text-sm text-blue-700 underline">{t("markAllRead")}</button>}
          </div>
          {isError && <p role="alert" className="px-4 py-3 text-red-700">{t("loadFailed")}</p>}
          {data?.rows.length === 0 && <p className="px-4 py-6 text-gray-600">{t("noNotifications")}</p>}
          <ul onClick={(e) => e.target.closest("a") && setOpen(false)}>
            {data?.rows.map((n) => <NotificationItem key={n.id} note={n} role={role} onRead={markRead} />)}
          </ul>
          <Link to="/notifications" onClick={() => setOpen(false)} className="block text-center px-4 py-3 text-blue-700 border-t hover:bg-gray-50">{t("allNotifications")}</Link>
        </section>
      )}
    </div>
  );
};

export default NotificationBell;
