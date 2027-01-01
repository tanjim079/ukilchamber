import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useListParams } from "../../hooks/useListParams";
import { useTranslation } from "../../hooks/useTranslation";
import { getBooking, getRefunds, reviewRefund } from "../../services/adminService";
import { refusalKey } from "../../utils/bookingState";
import { formatDate } from "../../utils/formatDate";
import AdminFilters from "../../components/admin/AdminFilters";
import AdminTable from "../../components/admin/AdminTable";
import { bookingColumns } from "../../components/admin/BookingColumns";
import BookingDetails from "../../components/booking/BookingDetails";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import StatusMessage from "../../components/common/StatusMessage";

const STATUSES = ["requested", "under_review", "approved", "rejected", "processing", "refunded", "failed"];
// What an admin can decide here. Sending money and proving it is another system's work.
const STEPS = { requested: ["under_review"], under_review: ["approved", "rejected"] };
const WORDS = { under_review: "takeCase", approved: "approveRefund", rejected: "rejectRefund" };

const AdminRefunds = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const params = useListParams();
  const status = STATUSES.includes(params.status) ? params.status : "";
  const filter = { status, search: params.search, from: params.get("from"), to: params.get("to") };
  const [open, setOpen] = useState(null);
  const [step, setStep] = useState(null); // { to, row }
  const [amount, setAmount] = useState("");
  const [saved, setSaved] = useState(false);
  const money = (n, currency) => (n === null || n === undefined ? t("amountNotRecorded") : `${n} ${currency || "BDT"}`);

  return (
    <>
      <h2 className="text-xl font-bold mb-1">{t("adminRefunds")}</h2>
      <p className="text-gray-600">{t("approveRefundText")} {t("adminNoChats")}</p>
      <AdminFilters params={params} options={["", ...STATUSES]} value={status} label={(s) => t(`refund_${s}`)} />
      {saved && <StatusMessage type="success" className="mb-4">{t("decisionSaved")}</StatusMessage>}

      <AdminTable
        name={["refunds", filter]}
        load={(page) => getRefunds({ ...filter, ...page })}
        emptyText={t("nothingFound")}
        columns={[
          ...bookingColumns(t, setOpen, (r) => r.booking),
          ["transaction", (r) => <span className="break-all">{r.tran_id || "–"}<br /><span className="whitespace-nowrap">{t("amountPaid")}: {money(r.paid, r.currency)}</span></span>],
          ["refundAmount", (r) => money(r.amount, r.currency)],
          ["reasonLabel", (r) => <>{t(`cause_${r.cause}`)}<span className="block text-gray-600">{formatDate(r.requested_at, true)}</span></>],
          ["decision", (r) => (
            <span className="flex flex-col gap-1 items-start">
              <b>{t(`refund_${r.status}`)}</b>
              {r.decision_reason && <span className="text-gray-600 break-words">{r.decision_reason}</span>}
              {(STEPS[r.status] || []).map((to) => (
                <button key={to} type="button" onClick={() => { setSaved(false); setAmount(r.amount ?? ""); setStep({ to, row: r }); }} className="text-blue-700 underline text-left">{t(WORDS[to])}</button>
              ))}
            </span>
          )],
        ]}
        {...params.pager}
      />

      {open && <BookingDetails id={open} load={getBooking} onClose={() => setOpen(null)} />}
      {step && (
        <ConfirmDialog
          title={[t(WORDS[step.to]), step.row.booking?.ref].filter(Boolean).join(": ")}
          text={t(`${WORDS[step.to]}Text`)}
          confirmLabel={t(WORDS[step.to])}
          danger={step.to === "rejected"}
          askReason={step.to !== "under_review"}
          onConfirm={async (reason) => {
            if (step.to === "approved" && !(Number(amount) > 0)) throw new Error("bad_amount");
            await reviewRefund(step.row.id, step.row.status, step.to, reason, step.to === "approved" ? Number(amount) : null);
            setSaved(true);
          }}
          onClose={() => { setStep(null); queryClient.invalidateQueries({ queryKey: ["admin"] }); }}
          errorText={(err) => t(refusalKey(err, "saveFailed"))}
        >
          {step.to === "approved" && (
            <label className="block mb-4 text-sm font-medium">
              {t("refundAmount")} ({t("amountPaid")}: {money(step.row.paid, step.row.currency)})
              <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="block w-full border rounded-md p-2 mt-1" />
            </label>
          )}
        </ConfirmDialog>
      )}
    </>
  );
};

export default AdminRefunds;
