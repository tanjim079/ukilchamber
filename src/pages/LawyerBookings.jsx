import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useTranslation } from "../hooks/useTranslation";
import BookingList from "../components/booking/BookingList";
import NotificationBell from "../components/notifications/NotificationBell";
import StatusMessage from "../components/common/StatusMessage";

// Also open to a lawyer who waits for a new review: confirmed consultations go on.
const LawyerBookings = () => {
  const navigate = useNavigate();
  const { account } = useAuth();
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-gray-100 p-4 sm:p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-4">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 bg-white border px-4 py-2 rounded-lg shadow hover:bg-gray-100"
          >
            ← {t("back")}
          </button>
          <NotificationBell />
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold mb-6">{t("bookingsAndConsultations")}</h1>
        {account.status !== "approved" && <StatusMessage type="info" className="mb-6">{t("notApprovedNow")}</StatusMessage>}
        <div className="bg-white rounded-xl shadow p-4 sm:p-6">
          <BookingList side="Lawyer" />
        </div>
      </div>
    </div>
  );
};

export default LawyerBookings;
