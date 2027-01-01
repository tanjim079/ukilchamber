import { useQuery } from "@tanstack/react-query";
import { Calendar, Users, FileText, Briefcase, Clock, AlertCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useTranslation } from "../../hooks/useTranslation";
import { getBookingCounts } from "../../services/bookingService";
import StatusMessage from "../common/StatusMessage";

const DashboardStats = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  // Counted by the database; the same query feeds the tabs of the booking list.
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["bookings", user.id, "counts"],
    queryFn: getBookingCounts,
    staleTime: 0,
    retry: false,
    networkMode: "always",
  });

  // A failed request must not look like zero.
  if (isError) return <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>;
  if (isPending) return <p className="text-gray-500">{t("loadingText")}</p>;

  const cards = [
    ["pendingRequests", data.pending, Briefcase, "bg-yellow-500", "pending"],
    ["todaysConsultations", data.today, Clock, "bg-blue-500", "today"],
    ["view_overdue", data.overdue, AlertCircle, "bg-red-500", "overdue"],
    ["totalBookings", data.all, Calendar, "bg-blue-500", ""],
    ["totalClients", data.clients, Users, "bg-green-500"],
    ["totalDocuments", data.documents, FileText, "bg-purple-500"],
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
      {cards.map(([key, value, Icon, color, view]) => {
        const Box = view === undefined ? "div" : Link;
        return (
          <Box key={key} {...(view !== undefined && { to: `/lawyer/bookings${view && `?status=${view}`}` })} className="bg-white rounded-xl shadow p-6 flex justify-between items-center gap-3">
            <div className="min-w-0">
              <p className="text-gray-600">{t(key)}</p>
              <p className="text-3xl font-bold">{value}</p>
            </div>
            <div className={`${color} p-3 rounded-full text-white`}>
              <Icon size={24} aria-hidden="true" />
            </div>
          </Box>
        );
      })}
    </div>
  );
};

export default DashboardStats;
