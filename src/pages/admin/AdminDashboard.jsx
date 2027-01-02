import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "../../hooks/useTranslation";
import { getBookingCounts, getOverview } from "../../services/adminService";
import StatusMessage from "../../components/common/StatusMessage";

const AdminDashboard = () => {
  const { t } = useTranslation();
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: getOverview,
    staleTime: 0,
    retry: false,
    networkMode: "always",
  });
  const bookings = useQuery({ queryKey: ["admin", "booking-counts"], queryFn: getBookingCounts, staleTime: 0, retry: false, networkMode: "always" });

  if (isPending) return <p className="text-gray-500">{t("loadingText")}</p>;
  if (isError) return <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>;

  const cards = [
    ["readyForReview", data.ready_for_review, "/admin/lawyer-verifications"],
    ["totalLawyers", data.lawyers, "/admin/lawyers"],
    ["status_pending", data.pending, "/admin/lawyers?status=pending"],
    ["status_approved", data.approved, "/admin/lawyers?status=approved"],
    ["status_rejected", data.rejected, "/admin/lawyers?status=rejected"],
    ["status_suspended", data.suspended, "/admin/lawyers?status=suspended"],
    ["totalClients", data.clients, "/admin/clients"],
  ];

  const waiting = bookings.data && [
    ["adminCancellations", bookings.data.cancellation, "/admin/cancellation-requests"],
    ["adminRefunds", bookings.data.refund, "/admin/refund-requests"],
    ["adminChatDecisions", bookings.data.chat, "/admin/chat-decisions"],
    ["view_overdue", bookings.data.overdue, "/admin/consultations?status=overdue"],
    ["paidUnanswered", bookings.data.paid_unanswered, "/admin/bookings?status=pending"],
    ["adminReschedules", bookings.data.reschedule, "/admin/reschedule-requests"],
    ["totalAll", bookings.data.all, "/admin/bookings"],
  ];

  const grid = (list) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {list.map(([key, value, to]) => (
        <Link key={key} to={to} className="border rounded-xl shadow-sm p-5 hover:shadow-md transition">
          <p className="text-gray-500">{t(key)}</p>
          <p className="text-3xl font-bold">{value}</p>
        </Link>
      ))}
    </div>
  );

  return (
    <div className="space-y-8">
      {grid(cards)}
      <section>
        <h2 className="text-xl font-bold mb-4">{t("adminBookings")}</h2>
        {bookings.isPending && <p className="text-gray-500">{t("loadingText")}</p>}
        {bookings.isError && <StatusMessage onRetry={bookings.refetch}>{t("loadFailed")}</StatusMessage>}
        {waiting && grid(waiting)}
      </section>
    </div>
  );
};

export default AdminDashboard;
