import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useListParams } from "../../hooks/useListParams";
import { useTranslation } from "../../hooks/useTranslation";
import { getDeletions, reviewDeletion } from "../../services/adminService";
import { refusalKey } from "../../utils/bookingState";
import { formatDate } from "../../utils/formatDate";
import AdminTable from "../../components/admin/AdminTable";
import DeletionFacts from "../../components/account/DeletionFacts";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import StatusMessage from "../../components/common/StatusMessage";

const STATUSES = ["waiting", "requested", "under_review", "info_needed", "approved", "rejected", "withdrawn", "completed", "all"];
const STEPS = { requested: ["under_review"], under_review: ["approved", "info_needed", "rejected"] };
const WORDS = { under_review: "takeDeletion", approved: "approveDeletion", info_needed: "askPerson", rejected: "rejectDeletion" };
const ROLE = { client: "roleClient", lawyer: "roleLawyer", admin: "roleAdmin", none: "roleNone" };
const REFUSALS = { deletion_blocked: "deletionBlocked", own_request: "ownDeletion" };

// Super admins only. A decision is a record; nothing here deletes an account.
const AdminDeletions = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const params = useListParams();
  const status = STATUSES.includes(params.status) ? params.status : "waiting";
  const [step, setStep] = useState(null); // { to, row }
  const [saved, setSaved] = useState(false);

  return (
    <>
      <h2 className="text-xl font-bold mb-1">{t("adminDeletions")}</h2>
      <p className="text-gray-600">{t("adminDeletionsText")}</p>
      <select aria-label={t("status")} value={status} onChange={(e) => params.setStatus(e.target.value)} className="border rounded-md px-3 py-2 w-full sm:w-auto my-4">
        {STATUSES.map((s) => <option key={s} value={s}>{t(`del_${s}`)}</option>)}
      </select>
      {saved && <StatusMessage type="success" className="mb-4">{t("decisionSaved")}</StatusMessage>}
      <AdminTable
        name={["deletions", status]}
        load={(page) => getDeletions({ status, ...page })}
        emptyText={t("noDeletions")}
        columns={[
          ["person", (r) => <><span className="font-semibold break-words">{r.name || t("nameMissing")}</span><br />{t(ROLE[r.role])}</>],
          ["deletionAsked", (r) => <span className="whitespace-nowrap">{formatDate(r.created_at, true)}</span>],
          ["status", (r) => <b>{t(`del_${r.status}`)}</b>],
          ["willBeKept", (r) => <div className="-mt-3"><DeletionFacts title={t("mustFinish")} facts={r.facts.open} tone="text-red-800" /><DeletionFacts title={t("mustCheck")} facts={r.facts.check} tone="text-yellow-900" /><DeletionFacts title={t("willBeKept")} facts={r.facts.kept} tone="text-gray-700" /></div>],
          ["decision", (r) => (
            <span className="flex flex-col gap-1 items-start">
              {r.own ? <span>{t(r.needs_other_admin ? "needsOtherAdmin" : "ownDeletion")}</span>
                : (STEPS[r.status] || []).filter((to) => to !== "approved" || !Object.keys(r.facts.open).length).map((to) => (
                  <button key={to} type="button" onClick={() => { setSaved(false); setStep({ to, row: r }); }} className="text-blue-700 underline text-left">{t(WORDS[to])}</button>
                ))}
              {r.status === "under_review" && !r.own && Object.keys(r.facts.open).length > 0 && <span className="text-red-800">{t("deletionBlocked")}</span>}
              <details className="text-gray-600"><summary className="cursor-pointer">{t("earlierDecisions")}</summary>
                <ul>{r.history.map((h) => <li key={h.id} className="mt-1 break-words">{formatDate(h.created_at, true)}: {t(`del_${h.to_status}`)}{h.note && `. ${h.note}`}</li>)}</ul>
              </details>
            </span>
          )],
        ]}
        {...params.pager}
      />
      {step && (
        <ConfirmDialog
          title={`${t(WORDS[step.to])}: ${step.row.name || t("nameMissing")}`}
          text={t(`${WORDS[step.to]}Text`)}
          confirmLabel={t(WORDS[step.to])}
          danger={step.to === "rejected"}
          askReason={step.to !== "under_review"}
          onConfirm={async (reason) => { await reviewDeletion(step.row, step.to, reason); setSaved(true); }}
          onClose={() => { setStep(null); queryClient.invalidateQueries({ queryKey: ["admin"] }); }}
          errorText={(err) => t(REFUSALS[err?.message] || refusalKey(err, "saveFailed"))}
        />
      )}
    </>
  );
};

export default AdminDeletions;
