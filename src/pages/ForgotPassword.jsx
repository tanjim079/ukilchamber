import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "../hooks/useTranslation";
import { requestPasswordReset } from "../services/authService";
import AuthCard from "../components/auth/AuthCard";
import { Field, SubmitButton } from "../components/auth/fields";
import StatusMessage from "../components/common/StatusMessage";

const ForgotPassword = () => {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [state, setState] = useState("idle"); // idle, sending, sent
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (state === "sending") return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("emailInvalid");

    setError(null);
    setState("sending");
    try {
      await requestPasswordReset(email.trim());
      setState("sent");
    } catch (err) {
      console.error("Reset request error:", err);
      setError(err.status === 429 ? "tooManyAttempts" : "resetRequestFailed");
      setState("idle");
    }
  };

  return (
    <AuthCard title={t("forgotPasswordTitle")} subtitle={state === "sent" ? null : t("forgotPasswordText")}>
      {state === "sent" ? (
        // The same words whether or not the address has an account.
        <StatusMessage type="success">{t("resetEmailSent")}</StatusMessage>
      ) : (
        <form className="space-y-6" onSubmit={handleSubmit} noValidate>
          {error && <StatusMessage>{t(error)}</StatusMessage>}
          <Field label={t("email")} name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={state === "sending"} />
          <SubmitButton busy={state === "sending"}>{t(state === "sending" ? "sending" : "sendResetLink")}</SubmitButton>
        </form>
      )}
      <Link to="/client-login" className="block mt-6 text-center text-sm font-medium text-blue-600 hover:text-blue-500">{t("backToLogin")}</Link>
    </AuthCard>
  );
};

export default ForgotPassword;
