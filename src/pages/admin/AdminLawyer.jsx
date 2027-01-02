import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { useNotification } from "../../contexts/NotificationContext";
import { useTranslation } from "../../hooks/useTranslation";
import { useAreaName } from "../../hooks/useAreaName";
import { getLawyer, reviewLawyer } from "../../services/adminService";
import { actionText } from "../../utils/adminActions";
import { formatDate } from "../../utils/formatDate";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import StatusMessage from "../../components/common/StatusMessage";
import StatusBadge from "../../components/admin/StatusBadge";

// The same steps as review_lawyer in the database
const STEPS = {
  pending: ["approved", "rejected", "suspended"],
  approved: ["suspended"],
  rejected: ["approved"],
  suspended: ["approved"],
};
const BUTTONS = {
  approved: ["approve", "bg-green-600 hover:bg-green-700", "approveText"],
  rejected: ["reject", "bg-red-600 hover:bg-red-700", "rejectText"],
  suspended: ["suspend", "bg-gray-700 hover:bg-gray-800", "suspendText"],
};
const REFUSALS = {
  status_changed: "statusChangedMeanwhile",
  profile_incomplete: "profileIncomplete",
  reason_required: "reasonRequired",
};

const AdminLawyer = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const areaName = useAreaName();
  const { addNotification } = useNotification();
  const queries = useQueryClient();
  const [step, setStep] = useState(null);

  const { data: lawyer, isPending, isError, refetch } = useQuery({
    queryKey: ["admin", "lawyer", id],
    queryFn: () => getLawyer(id),
    staleTime: 0,
    retry: false,
    networkMode: "always",
  });

  const back = (
    <button type="button" onClick={() => navigate(-1)} className="px-4 py-2 border rounded-md hover:bg-gray-100 mb-4">← {t("back")}</button>
  );

  if (isPending) return <p className="text-gray-500">{t("loadingText")}</p>;
  if (isError) return <>{back}<StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage></>;
  if (!lawyer) return <>{back}<StatusMessage type="info">{t("nothingFound")}</StatusMessage></>;

  const name = `${lawyer.first_name || ""} ${lawyer.last_name || ""}`.trim() || t("nameMissing");
  const incomplete = lawyer.missing.length > 0;
  const facts = [
    ["email", lawyer.email],
    ["phoneNumber", lawyer.phone],
    ["specialization", areaName(lawyer.specialization)],
    ["barNumber", lawyer.bar_number],
    ["experienceYears", lawyer.experience],
    ["consultationFee", lawyer.consultation_fee && `${lawyer.consultation_fee} BDT`],
    ["registered", formatDate(lawyer.created_at, true)],
  ];

  const decide = async (reason) => {
    try {
      await reviewLawyer(id, lawyer.approval_status, step, reason);
    } catch (err) {
      // Show the newer decision behind the message.
      if (err.message === "status_changed") refetch();
      throw err;
    }
    addNotification({ type: "success", title: name, message: t(`decided_${step}`) });
    await queries.invalidateQueries({ queryKey: ["admin"] });
  };

  return (
    <>
      {back}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h2 className="text-2xl font-bold break-words min-w-0">{name}</h2>
        <StatusBadge status={lawyer.approval_status} />
      </div>

      {lawyer.status_reason && <p className="mb-4 break-words"><b>{t("reasonLabel")}:</b> {lawyer.status_reason}</p>}

      <dl className="grid sm:grid-cols-2 gap-4 mb-6">
        {facts.map(([key, value]) => (
          <div key={key} className="min-w-0">
            <dt className="text-sm text-gray-500">{t(key)}</dt>
            <dd className="font-medium break-words">{value || "–"}</dd>
          </div>
        ))}
        <div className="sm:col-span-2">
          <dt className="text-sm text-gray-500">{t("about")}</dt>
          <dd className="break-words whitespace-pre-line">{lawyer.about || "–"}</dd>
        </div>
      </dl>

      {incomplete && <StatusMessage type="info" className="mb-4">{t("incompleteNoApproval")}</StatusMessage>}

      <div className="flex flex-wrap gap-3 mb-8">
        {STEPS[lawyer.approval_status].map((to) => (
          <button
            key={to}
            type="button"
            onClick={() => setStep(to)}
            disabled={to === "approved" && incomplete}
            className={`px-4 py-2 rounded-md text-white disabled:opacity-50 ${BUTTONS[to][1]}`}
          >
            {t(BUTTONS[to][0])}
          </button>
        ))}
      </div>

      <h3 className="text-lg font-bold mb-2">{t("reviewHistory")}</h3>
      {lawyer.history.length === 0 && <p className="text-gray-500">{t("noActivity")}</p>}
      <ol className="space-y-3">
        {lawyer.history.map((h) => (
          <li key={h.id} className="border-l-4 border-blue-200 pl-3">
            <p className="font-medium">{actionText(h.action, t)}</p>
            <p className="text-sm text-gray-500">{formatDate(h.created_at, true)} · {t(h.by === "lawyer" ? "roleLawyer" : "roleAdmin")}</p>
            {h.reason && <p className="break-words">{h.reason}</p>}
          </li>
        ))}
      </ol>

      {step && (
        <ConfirmDialog
          title={`${t(BUTTONS[step][0])}: ${name}`}
          text={t(BUTTONS[step][2])}
          confirmLabel={t(BUTTONS[step][0])}
          danger={step !== "approved"}
          askReason={step !== "approved"}
          onConfirm={decide}
          onClose={() => setStep(null)}
          errorText={(err) => t(REFUSALS[err.message] || "saveFailed")}
        />
      )}
    </>
  );
};

export default AdminLawyer;
