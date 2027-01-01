import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useTranslation } from "../../hooks/useTranslation";
import { requestReview } from "../../services/accountService";
import StatusMessage from "../common/StatusMessage";

const FIELDS = {
  first_name: "firstName",
  last_name: "lastName",
  phone: "phoneNumber",
  specialization: "specialization",
  bar_number: "barNumber",
  experience: "experienceYears",
};

// What the verification status means for this lawyer and what to do next.
const LawyerStatus = () => {
  const { account, refreshAccount } = useAuth();
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { status, status_reason: reason, missing = [] } = account;
  const incomplete = missing.length > 0;

  if (status === "approved" && !incomplete) return null;

  const ask = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await requestReview();
    } catch (err) {
      console.error(err);
      setFailed(true);
    }
    await refreshAccount();
    setBusy(false);
  };

  return (
    <section aria-label={t("verificationStatus")} className="bg-white rounded-lg shadow-md p-4 md:p-6 mb-6 border-l-4 border-yellow-500">
      <h2 className="text-lg font-bold">{t("verificationStatus")}: {t(`status_${status}`)}</h2>
      <p className="text-gray-600 mt-1">{t(`statusText_${status}`)}</p>
      {reason && <p className="mt-2 break-words"><b>{t("reasonLabel")}:</b> {reason}</p>}
      {incomplete && (
        <p className="mt-2">
          <b>{t("missingFields")}:</b> {missing.map((name) => t(FIELDS[name] || name)).join(", ")}
        </p>
      )}
      {failed && <StatusMessage className="mt-3">{t("saveFailed")}</StatusMessage>}
      {status !== "suspended" && (
        <div className="flex flex-wrap gap-3 mt-4">
          <Link to="/lawyer/edit-profile" className="px-4 py-2 border rounded-md hover:bg-gray-100">{t("completeProfileTitle")}</Link>
          {status === "rejected" && (
            <button type="button" onClick={ask} disabled={busy || incomplete} className="px-4 py-2 rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
              {t("requestReview")}
            </button>
          )}
        </div>
      )}
    </section>
  );
};

export default LawyerStatus;
