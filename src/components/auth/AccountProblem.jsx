import { useAuth } from "../../contexts/AuthContext";
import { useTranslation } from "../../hooks/useTranslation";
import AuthCard from "./AuthCard";
import StatusMessage from "../common/StatusMessage";

// Shown instead of a private page while the role is unknown. Guessing it could open
// the wrong pages, or ask for a second profile.
const AccountProblem = () => {
  const { accountState, retryAccount, logout } = useAuth();
  const { t } = useTranslation();
  const outdated = accountState === "outdated";

  return (
    <AuthCard title={t(outdated ? "maintenanceTitle" : "accountLoadFailedTitle")}>
      <StatusMessage
        type={outdated ? "info" : "error"}
        // After an update, only a full reload brings the matching version of the site.
        onRetry={outdated ? () => window.location.reload() : retryAccount}
      >
        {t(outdated ? "maintenanceText" : "accountLoadFailed")}
      </StatusMessage>
      <button type="button" onClick={logout} className="mt-6 w-full py-2 text-sm font-medium text-blue-600 hover:text-blue-500">
        {t("logout")}
      </button>
    </AuthCard>
  );
};

export default AccountProblem;
