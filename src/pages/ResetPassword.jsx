import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useTranslation } from "../hooks/useTranslation";
import { checkRecovery, setNewPassword } from "../services/authService";
import { passwordProblem } from "../utils/accountRules";
import AuthCard from "../components/auth/AuthCard";
import { PasswordField, SubmitButton } from "../components/auth/fields";
import PageSpinner from "../components/common/PageSpinner";
import StatusMessage from "../components/common/StatusMessage";

const ResetPassword = () => {
  const { t } = useTranslation();
  const { isLawyer } = useAuth();
  const [state, setState] = useState("checking"); // checking, invalid, ready, saving, done
  const [loginPath, setLoginPath] = useState("/client-login");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState(null);

  useEffect(() => {
    checkRecovery().then((valid) => setState(valid ? "ready" : "invalid"));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const problem = passwordProblem(password, again);
    setError(problem);
    if (problem || state === "saving") return;

    setState("saving");
    setLoginPath(isLawyer ? "/lawyer-login" : "/client-login"); // the role is gone after the next line
    try {
      await setNewPassword(password);
      setState("done");
    } catch (err) {
      console.error("New password error:", err);
      const expired = err.name === "AuthSessionMissingError" || err.status === 401 || err.status === 403;
      setError({ same_password: "samePassword", weak_password: "passwordRules" }[err.code] || "passwordNotSaved");
      setState(expired ? "invalid" : "ready");
    }
  };

  if (state === "checking") return <PageSpinner />;

  return (
    <AuthCard title={t("resetPasswordTitle")}>
      {state === "invalid" && (
        <>
          <StatusMessage>{t("resetLinkInvalid")}</StatusMessage>
          <Link to="/forgot-password" className="block mt-6 text-center font-medium text-blue-600 hover:text-blue-500">{t("askNewLink")}</Link>
        </>
      )}

      {state === "done" && (
        <>
          <StatusMessage type="success">{t("passwordChanged")}</StatusMessage>
          <Link to={loginPath} className="block mt-6 text-center font-medium text-blue-600 hover:text-blue-500">{t("signIn")}</Link>
        </>
      )}

      {(state === "ready" || state === "saving") && (
        <form className="space-y-6" onSubmit={handleSubmit}>
          {error && <StatusMessage>{t(error)}</StatusMessage>}
          <PasswordField label={t("newPassword")} name="newPassword" autoComplete="new-password" hint={t("passwordRules")} value={password} onChange={(e) => setPassword(e.target.value)} disabled={state === "saving"} required />
          <PasswordField label={t("confirmPassword")} name="confirmPassword" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} disabled={state === "saving"} required />
          <SubmitButton busy={state === "saving"}>{t(state === "saving" ? "saving" : "savePassword")}</SubmitButton>
        </form>
      )}
    </AuthCard>
  );
};

export default ResetPassword;
