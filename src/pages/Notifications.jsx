import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useListParams } from "../hooks/useListParams";
import { useNotifications } from "../hooks/useNotifications";
import { useTranslation } from "../hooks/useTranslation";
import NotificationItem from "../components/notifications/NotificationItem";
import Pagination from "../components/common/Pagination";
import StatusMessage from "../components/common/StatusMessage";

const Notifications = () => {
  const navigate = useNavigate();
  const { role } = useAuth();
  const { t } = useTranslation();
  const { pager } = useListParams();
  const { data, isPending, isError, refetch, markRead } = useNotifications(pager.number, pager.size);

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6">
      <button type="button" onClick={() => navigate(-1)} className="bg-gray-200 px-4 py-2 rounded hover:bg-gray-300 mb-4">← {t("back")}</button>
      <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
        <h1 className="text-2xl font-bold">{t("notifications")}{data?.unread > 0 && ` (${data.unread} ${t("unreadCount")})`}</h1>
        {data?.unread > 0 && <button type="button" onClick={() => markRead()} className="text-blue-700 underline">{t("markAllRead")}</button>}
      </div>
      {isPending && <p className="text-gray-500">{t("loadingText")}</p>}
      {isError && <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>}
      {data?.total === 0 && <StatusMessage type="info">{t("noNotifications")}</StatusMessage>}
      {data?.rows.length > 0 && (
        <ul className="bg-white border rounded-lg shadow-sm">
          {data.rows.map((n) => <NotificationItem key={n.id} note={n} role={role} onRead={markRead} />)}
        </ul>
      )}
      {data?.total > 10 && (
        <Pagination currentPage={pager.number} totalPages={Math.ceil(data.total / pager.size)} totalItems={data.total}
          pageSize={pager.size} onPageChange={pager.onPage} onPageSizeChange={pager.onSize} />
      )}
    </div>
  );
};

export default Notifications;
