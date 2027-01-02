import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { useTranslation } from "../hooks/useTranslation";
import { answerDeletion, askDeletion, getDeletion, withdrawDeletion } from "../services/contactService";
import { confirmPassword, signInWithGoogle } from "../services/authService";
import { refusalKey } from "../utils/bookingState";
import { formatDate } from "../utils/formatDate";
import { PasswordField } from "../components/auth/fields";
import ConfirmDialog from "../components/common/ConfirmDialog";
import DeletionFacts from "../components/account/DeletionFacts";
import StatusMessage from "../components/common/StatusMessage";

const OPEN = ["requested", "under_review", "info_needed", "approved"];

// Asking for deletion, and what became of it. Nothing on this page deletes anything.
const DeleteAccount = () => {
  const { t } = useTranslation();
  const { user, role } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const key = ["deletion", user.id];
  const { data, isPending, isError, refetch } = useQuery({ queryKey: key, queryFn: getDeletion, staleTime: 0, retry: false, networkMode: "always" });
  const [dialog, setDialog] = useState(null); // ask, withdraw or answer
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState(false); // the database wants a fresh sign-in

  const close = () => { setDialog(null); setPassword(""); refetch(); };
  const keep = (answer) => queryClient.setQueryData(key, answer);
  const r = data?.request;
  const running = OPEN.includes(r?.status);
  const mustConfirm = again || data?.signed_in_just_now === false;
  const google = !(user.app_metadata?.providers || [user.app_metadata?.provider]).includes("email") && user.app_metadata?.provider === "google";

  return (
    <div className="max-w-2xl mx-auto p-4 sm:p-6">
      <button type="button" onClick={() => navigate(-1)} className="bg-gray-200 px-4 py-2 rounded hover:bg-gray-300 mb-4">← {t("back")}</button>
      <div className="bg-white border rounded-lg shadow-sm p-4 sm:p-6">
        <h1 className="text-2xl font-bold mb-2">{t("deleteAccount")}</h1>
        <p className="text-gray-700 mb-4">{t("deleteAccountText")}</p>
        {isPending && <p className="text-gray-500">{t("loadingText")}</p>}
        {isError && <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>}
        {data && (
          <>
            {r && (
              <StatusMessage type={r.status === "rejected" ? "warning" : "info"} className="mb-4">
                <p className="font-semibold">{t(`deletion_${r.status}`)}</p>
                <p className="text-sm">{t("deletionAsked")}: {formatDate(r.created_at, true)}</p>
                {r.answer && <p className="mt-2 break-words whitespace-pre-wrap">{t("adminSays")}: {r.answer}</p>}
              </StatusMessage>
            )}
            <DeletionFacts title={t("deletionOpen")} facts={data.facts.open} tone="text-red-800" />
            <DeletionFacts title={t("deletionKept")} facts={data.facts.kept} tone="text-gray-700" />
            <div className="flex flex-wrap gap-3 mt-6">
              {r?.status === "info_needed" && <button type="button" onClick={() => setDialog("answer")} className="px-4 py-2 rounded-md bg-blue-600 text-white hover:bg-blue-700">{t("yourAnswer")}</button>}
              {running
                ? <button type="button" onClick={() => setDialog("withdraw")} className="px-4 py-2 rounded-md border hover:bg-gray-50">{t("withdrawRequest")}</button>
                : <button type="button" onClick={() => setDialog("ask")} className="px-4 py-2 rounded-md bg-red-600 text-white hover:bg-red-700">{t("askDeletion")}</button>}
            </div>
          </>
        )}
      </div>

      {dialog === "ask" && mustConfirm && google && (
        <ConfirmDialog title={t("confirmItsYou")} text={t("confirmItsYouGoogle")} confirmLabel={t("continueWithGoogle")} onConfirm={() => signInWithGoogle(role || "client", "/account/delete")} onClose={close} errorText={() => t("googleFailed")} />
      )}
      {dialog === "ask" && !(mustConfirm && google) && (
        <ConfirmDialog
          title={t("askDeletionTitle")}
          text={t("askDeletionText")}
          confirmLabel={t("askDeletion")}
          danger
          onConfirm={async () => {
            try {
              if (mustConfirm) await confirmPassword(user, password);
              keep(await askDeletion());
              setAgain(false);
            } catch (err) {
              if (err?.message === "login_again") setAgain(true);
              throw err;
            }
          }}
          onClose={close}
          errorText={(err) => t({ login_again: "confirmItsYouText", wrong_password: "wrongPassword", too_many: "tooManyAttempts" }[err?.message] || "actionFailed")}
        >
          {mustConfirm && <div className="mb-4"><p className="text-sm text-gray-700 mb-2">{t("confirmItsYouText")}</p><PasswordField label={t("password")} name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>}
        </ConfirmDialog>
      )}
      {dialog === "withdraw" && <ConfirmDialog title={t("withdrawTitle")} text={t("withdrawText")} confirmLabel={t("withdrawRequest")} onConfirm={async () => keep(await withdrawDeletion(r))} onClose={close} errorText={(err) => t(refusalKey(err))} />}
      {dialog === "answer" && <ConfirmDialog title={t("yourAnswer")} text={r?.answer} confirmLabel={t("sendAnswer")} askReason onConfirm={async (note) => keep(await answerDeletion(r, note))} onClose={close} errorText={(err) => t(refusalKey(err))} />}
    </div>
  );
};

export default DeleteAccount;
