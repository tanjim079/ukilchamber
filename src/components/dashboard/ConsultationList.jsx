import { useState } from "react";
import { useConsultations } from "../../hooks/useConsultations";
import { useTranslation } from "../../hooks/useTranslation";
import { completeConsultation } from "../../services/consultationService";
import ChatStatus from "../chat/ChatStatus";
import ConfirmDialog from "../common/ConfirmDialog";
import StatusMessage from "../common/StatusMessage";

const ConsultationList = () => {
  const { t } = useTranslation();
  const { consultations, readAt, now, loading, failed, reload } = useConsultations();
  const [finishing, setFinishing] = useState(null);

  if (loading) return <div className="p-6">{t("loadingText")}</div>;
  if (failed) return <StatusMessage onRetry={reload}>{t("loadFailed")}</StatusMessage>;

  const accepted = consultations.filter((c) => c.status === "accepted");
  const rejected = consultations.filter((c) => c.status === "rejected");

  // A function instead of a component: a component made here would be new at every
  // render, and the clock renders every second.
  const card = (c) => (
    <div key={c.booking_id} className="border rounded-lg p-4 mb-3 bg-white shadow-sm">
      <p><b>{t("roleClient")}:</b> {c.other_name || t("roleClient")}</p>
      <p><b>{t("date")}:</b> {c.booking_date}</p>
      <p><b>{t("time")}:</b> {c.booking_time}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <ChatStatus row={c} readAt={readAt} now={now} />
        {c.can_complete && (
          <button
            type="button"
            onClick={() => setFinishing(c)}
            className="px-3 py-1 rounded text-sm bg-green-600 text-white hover:bg-green-700"
          >
            {t("markCompleted")}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div>
      {/* ACCEPTED */}
      <div className="mb-8">
        <h2 className="text-xl font-bold text-green-700 mb-3">{t("acceptedConsultations")}</h2>
        {accepted.length === 0 && <p className="text-gray-500">{t("noAcceptedConsultations")}</p>}
        {accepted.map(card)}
      </div>

      {/* REJECTED */}
      <div>
        <h2 className="text-xl font-bold text-red-700 mb-3">{t("rejectedConsultations")}</h2>
        {rejected.length === 0 && <p className="text-gray-500">{t("noRejectedConsultations")}</p>}
        {rejected.map(card)}
      </div>

      {finishing && (
        <ConfirmDialog
          title={t("markCompleted")}
          text={t("markCompletedText")}
          confirmLabel={t("markCompleted")}
          onConfirm={async () => {
            await completeConsultation(finishing.booking_id);
            await reload();
          }}
          onClose={() => setFinishing(null)}
        />
      )}
    </div>
  );
};

export default ConsultationList;
