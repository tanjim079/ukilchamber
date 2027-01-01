import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useListParams } from "../../hooks/useListParams";
import { useTranslation } from "../../hooks/useTranslation";
import { getIssues, resolveIssue } from "../../services/adminService";
import { refusalKey } from "../../utils/bookingState";
import { formatDate } from "../../utils/formatDate";
import AdminTable from "../../components/admin/AdminTable";
import TransactionDetails from "../../components/admin/TransactionDetails";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import StatusMessage from "../../components/common/StatusMessage";

const KINDS = [
  "high_risk", "amount_mismatch", "currency_mismatch", "wrong_transaction", "reference_missing",
  "reference_reused", "late_payment", "duplicate_payment", "second_reference", "unknown_transaction",
  "provider_disagrees", "stuck_payment", "paid_unanswered", "paid_without_verification", "paid_without_payment",
  "payment_not_on_booking", "not_in_ledger", "missing_reference", "refund_unclear", "refund_mismatch",
  "old_duplicate_transaction",
];
const STATUSES = { open: "open", resolved: "resolved", all: "" };

// What does not add up. The daily check finds these and repairs nothing: a person decides.
const AdminReconciliation = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const params = useListParams();
  const status = params.status in STATUSES ? params.status : "open";
  const kind = KINDS.includes(params.get("kind")) ? params.get("kind") : "";
  const filter = { status: STATUSES[status], kind, from: params.get("from"), to: params.get("to") };
  const [open, setOpen] = useState(null);
  const [closing, setClosing] = useState(null);
  const [saved, setSaved] = useState(false);
  const select = "border rounded-md px-3 py-2 w-full sm:w-auto max-w-full";

  return (
    <>
      <h2 className="text-xl font-bold mb-1">{t("adminReconciliation")}</h2>
      <p className="text-gray-600">{t("adminReconciliationHelp")}</p>
      <div className="flex flex-wrap items-end gap-3 my-4">
        <select aria-label={t("status")} value={status} onChange={(e) => params.setStatus(e.target.value === "open" ? "" : e.target.value)} className={select}>
          {Object.keys(STATUSES).map((s) => <option key={s} value={s}>{t(`issues_${s}`)}</option>)}
        </select>
        <select aria-label={t("problem")} value={kind} onChange={(e) => params.setFilter("kind", e.target.value)} className={select}>
          <option value="">{t("allProblems")}</option>
          {KINDS.map((k) => <option key={k} value={k}>{t(`issue_${k}`)}</option>)}
        </select>
        {["from", "to"].map((key) => (
          <label key={key} className="text-sm text-gray-700 flex-1 sm:flex-none">
            {t(`${key}Date`)}
            <input type="date" value={params.get(key)} onChange={(e) => params.setFilter(key, e.target.value)} className="block border rounded-md px-3 py-1.5 w-full" />
          </label>
        ))}
      </div>
      {saved && <StatusMessage type="success" className="mb-4">{t("decisionSaved")}</StatusMessage>}
      <AdminTable
        name={["issues", filter]}
        load={(page) => getIssues({ ...filter, ...page })}
        emptyText={t("noIssues")}
        columns={[
          ["problem", (i) => <b>{t(`issue_${i.kind}`)}</b>],
          ["bookingRef", (i) => <span className="whitespace-nowrap">{i.ref || "–"}</span>],
          ["transaction", (i) => (i.transaction_id
            ? <button type="button" onClick={() => setOpen(i.transaction_id)} className="text-blue-700 underline break-all text-left">{i.tran_id || t("viewDetails")}</button>
            : <span className="break-all">{i.tran_id || "–"}</span>)],
          ["foundOn", (i) => <span className="whitespace-nowrap">{formatDate(i.found_at, true)}</span>],
          ["decision", (i) => (i.status === "resolved"
            ? <span className="break-words">{i.resolution}<span className="block text-gray-600">{formatDate(i.resolved_at, true)}</span></span>
            : i.held ? t("decidePaymentFirst")
              : <button type="button" onClick={() => { setSaved(false); setClosing(i); }} className="text-blue-700 underline text-left">{t("markResolved")}</button>)],
        ]}
        {...params.pager}
      />
      {open && <TransactionDetails id={open} onClose={() => setOpen(null)} />}
      {closing && (
        <ConfirmDialog
          title={t("markResolved")}
          text={`${t(`issue_${closing.kind}`)}. ${t("markResolvedText")}`}
          confirmLabel={t("markResolved")}
          askReason
          onConfirm={async (reason) => { await resolveIssue(closing.id, reason); setSaved(true); }}
          onClose={() => { setClosing(null); queryClient.invalidateQueries({ queryKey: ["admin"] }); }}
          errorText={(err) => t(refusalKey(err, "saveFailed"))}
        />
      )}
    </>
  );
};

export default AdminReconciliation;
