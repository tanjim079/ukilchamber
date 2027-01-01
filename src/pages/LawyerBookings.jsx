import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useConsultations } from "../hooks/useConsultations";
import { useTranslation } from "../hooks/useTranslation";
import { answerBooking } from "../services/consultationService";
import ChatStatus from "../components/chat/ChatStatus";
import StatusMessage from "../components/common/StatusMessage";

// Reasons the server gives for refusing an answer
const REFUSALS = {
  already_answered: "alreadyAnswered",
  booking_expired: "bookingHasExpired",
  slot_past: "bookingPast",
  lawyer_unavailable: "notApprovedNow",
};

const STATUS = {
  pending: ["waitingYourAnswer", "bg-yellow-100 text-yellow-700"],
  accepted: ["accepted", "bg-green-100 text-green-700"],
  rejected: ["rejected", "bg-red-100 text-red-700"],
  expired: ["expiredUnpaid", "bg-gray-200 text-gray-700"],
};

const LawyerBookings = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { consultations, readAt, now, loading, failed, reload } = useConsultations();
  const [updateError, setUpdateError] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);

  const bookings = consultations.filter((c) => c.booking_id);

  const answer = async (id, status) => {
    if (updatingId) return;

    setUpdatingId(id);
    setUpdateError(null);
    try {
      await answerBooking(id, status);
    } catch (err) {
      console.error(err);
      setUpdateError(REFUSALS[err.message] || "statusUpdateFailed");
    }
    await reload(); // also after a refusal: something changed since this page was read
    setUpdatingId(null);
  };

  if (loading) return <div className="p-10 text-center">{t("loadingText")}</div>;

  const count = (status) => bookings.filter((b) => b.status === status).length;

  return (
    <div className="min-h-screen bg-gray-100 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-4">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 bg-white border px-4 py-2 rounded-lg shadow hover:bg-gray-100"
          >
            ← {t("back")}
          </button>
        </div>

        {/* HEADER */}
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold">{t("bookingRequests")}</h1>
        </div>

        {failed && <StatusMessage className="mb-6" onRetry={reload}>{t("loadFailed")}</StatusMessage>}
        {updateError && <StatusMessage className="mb-6">{t(updateError)}</StatusMessage>}

        {/* STATS */}
        <div className="grid md:grid-cols-3 gap-4 mb-8">
          {[
            ["totalBookings", bookings.length, ""],
            ["pending", count("pending"), "text-yellow-600"],
            ["accepted", count("accepted"), "text-green-600"],
          ].map(([key, value, color]) => (
            <div key={key} className="bg-white p-6 rounded-xl shadow">
              <p className="text-gray-500">{t(key)}</p>
              <h2 className={`text-3xl font-bold ${color}`}>{failed ? "–" : value}</h2>
            </div>
          ))}
        </div>

        {/* TABLE CARD */}
        <div className="bg-white rounded-xl shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  {["roleClient", "date", "time", "status", "payment", "action", "chat"].map((key) => (
                    <th key={key} className="p-4 text-left">{t(key)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => {
                  const [label, style] = STATUS[b.status] || ["statusOther", "bg-gray-100"];
                  return (
                    <tr key={b.booking_id} className="border-t hover:bg-gray-50">
                      <td className="p-4 font-semibold">{b.other_name || t("roleClient")}</td>
                      <td className="p-4 whitespace-nowrap">{b.booking_date}</td>
                      <td className="p-4 whitespace-nowrap">{b.booking_time}</td>
                      <td className="p-4">
                        <span className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${style}`}>{t(label)}</span>
                      </td>
                      {/* Payment is its own fact: paying never accepts a booking. */}
                      <td className="p-4 whitespace-nowrap">{t(b.payment_status === "paid" ? "paid" : "unpaid")}</td>
                      <td className="p-4">
                        {b.status === "pending" ? (
                          <div className="flex gap-2">
                            {[["accepted", "accept", "bg-green-600 hover:bg-green-700"], ["rejected", "reject", "bg-red-600 hover:bg-red-700"]].map(([value, key, color]) => (
                              <button
                                key={value}
                                onClick={() => answer(b.booking_id, value)}
                                disabled={updatingId !== null}
                                className={`${color} text-white px-4 py-1 rounded-md text-sm disabled:opacity-50`}
                              >
                                {t(key)}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-gray-400 text-sm whitespace-nowrap">{t("noAction")}</span>
                        )}
                      </td>
                      <td className="p-4"><ChatStatus row={b} readAt={readAt} now={now} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LawyerBookings;
