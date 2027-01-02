import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useLanguage } from "../contexts/LanguageContext";
import { useTranslation } from "../hooks/useTranslation";
import { areaOptions } from "../data/specializations";
import { registerProfile } from "../services/accountService";
import { homeFor, safePath } from "../utils/accountRoutes";
import { profileProblem } from "../utils/accountRules";
import AuthCard from "../components/auth/AuthCard";
import { Field, SubmitButton } from "../components/auth/fields";
import StatusMessage from "../components/common/StatusMessage";

const REFUSALS = { role_conflict: "roleConflict", profile_incomplete: "fillAllFields" };

// For every signed-in account without a profile: new Google users, a sign-up that was
// interrupted, and the older accounts that never got one. The person chooses the role.
const CompleteProfile = () => {
  const { user, role, refreshAccount, logout } = useAuth();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { state } = useLocation();
  const hints = user.user_metadata || {};

  const [chosen, setChosen] = useState(hints.role === "lawyer" || (!hints.role && state?.asked === "lawyer") ? "lawyer" : "client");
  const [form, setForm] = useState({
    firstName: hints.firstName || hints.given_name || "",
    lastName: hints.lastName || hints.family_name || "",
    phone: hints.phone || "",
    specialization: hints.specialization || "",
    barNumber: hints.barNumber || "",
    experience: hints.experience || "",
  });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  if (role) return <Navigate to={safePath(state?.from) || homeFor(role)} replace />;

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const problem = profileProblem(chosen, form);
    setError(problem);
    if (problem || saving) return;

    setSaving(true);
    try {
      await registerProfile(chosen, form);
    } catch (err) {
      console.error("Profile error:", err);
      setError(REFUSALS[err.message] || "saveFailed");
    }
    // Also after an error: another tab may have finished the profile.
    await refreshAccount();
    setSaving(false);
  };

  const input = { onChange: change, disabled: saving, required: true };

  return (
    <AuthCard title={t("completeProfileTitle")} subtitle={t("completeProfileText")}>
      <form className="space-y-5" onSubmit={handleSubmit}>
        {error && <StatusMessage>{t(error)}</StatusMessage>}

        <fieldset disabled={saving}>
          <legend className="block text-sm font-medium text-gray-700 mb-2">{t("iAmA")}</legend>
          <div className="grid grid-cols-2 gap-3">
            {["client", "lawyer"].map((value) => (
              <label
                key={value}
                className={`flex items-center justify-center gap-2 border rounded-md px-3 py-2 cursor-pointer text-sm font-medium ${chosen === value ? "border-blue-600 bg-blue-50 text-blue-700" : "border-gray-300 text-gray-700"}`}
              >
                <input type="radio" name="role" value={value} checked={chosen === value} onChange={() => setChosen(value)} />
                {t(value === "client" ? "roleClient" : "roleLawyer")}
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-gray-500">{t("roleIsFinal")}</p>
        </fieldset>

        <Field label={t("firstName")} name="firstName" autoComplete="given-name" value={form.firstName} {...input} />
        <Field label={t("lastName")} name="lastName" autoComplete="family-name" value={form.lastName} {...input} />
        <Field label={t("phoneNumber")} name="phone" type="tel" autoComplete="tel" value={form.phone} {...input} />

        {chosen === "lawyer" && (
          <>
            <Field label={t("barNumber")} name="barNumber" value={form.barNumber} {...input} />
            <Field
              label={t("specialization")}
              name="specialization"
              value={form.specialization}
              options={[["", t("selectSpecialization")], ...areaOptions(form.specialization, language)]}
              {...input}
            />
            <Field label={t("experienceYears")} name="experience" type="number" min="0" max="70" value={form.experience} {...input} />
          </>
        )}

        <SubmitButton busy={saving}>{t(saving ? "saving" : "saveAndContinue")}</SubmitButton>
      </form>
      <button type="button" onClick={logout} className="mt-4 w-full py-2 text-sm font-medium text-blue-600 hover:text-blue-500">
        {t("logout")}
      </button>
    </AuthCard>
  );
};

export default CompleteProfile;
