import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useTranslation } from "../hooks/useTranslation";
import { takeReturnPath } from "../services/authService";
import { homeFor, safePath } from "../utils/accountRoutes";
import AccountProblem from "../components/auth/AccountProblem";
import AuthCard from "../components/auth/AuthCard";
import PageSpinner from "../components/common/PageSpinner";
import StatusMessage from "../components/common/StatusMessage";

// Google and the confirmation email end here. This page creates and changes nothing:
// who the person is comes from the database, whichever login page was used.
export default function AuthCallback() {
  const { isAuthenticated, loading, role, accountState } = useAuth();
  const { t } = useTranslation();
  // Read once: taking the path also removes it.
  const [target, setTarget] = useState(null);

  useEffect(() => {
    if (loading || !isAuthenticated || target) return;
    const asked = new URLSearchParams(window.location.search).get("role");
    setTarget({ from: safePath(takeReturnPath()), asked: asked === "lawyer" ? "lawyer" : "client" });
  }, [loading, isAuthenticated, target]);

  if (loading) return <PageSpinner />;

  if (!isAuthenticated)
    return (
      <AuthCard title={t("signInIncomplete")}>
        <StatusMessage>{t("signInIncompleteText")}</StatusMessage>
        <Link to="/client-login" className="block mt-6 text-center font-medium text-blue-600 hover:text-blue-500">{t("backToLogin")}</Link>
      </AuthCard>
    );

  if (accountState !== "ready") return <AccountProblem />;
  if (!target) return <PageSpinner />;
  if (!role) return <Navigate to="/complete-profile" replace state={target} />;
  return <Navigate to={target.from || homeFor(role)} replace />;
}
