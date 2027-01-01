import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useListParams } from "../../hooks/useListParams";
import { useTranslation } from "../../hooks/useTranslation";
import { useAuth } from "../../contexts/AuthContext";
import { confirmRefundByHand, getBooking, getRefunds, recordManualRefund, resolveRefund, reviewRefund } from "../../services/adminService";
import { checkRefund, sendRefund } from "../../services/paymentService";
import { refusalKey } from "../../utils/bookingState";
import { formatDate } from "../../utils/formatDate";
import AdminFilters from "../../components/admin/AdminFilters";
import ModeFilter from "../../components/admin/ModeFilter";
import AdminTable from "../../components/admin/AdminTable";
import { bookingColumns } from "../../components/admin/BookingColumns";
import BookingDetails from "../../components/booking/BookingDetails";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import StatusMessage from "../../components/common/StatusMessage";

const STATUSES = ["requested", "under_review", "approved", "rejected", "processing", "refunded", "failed"];
// What an admin can decide here. Sending is a step of its own, for admins who manage money, and
// only the gateway's answer completes it.
const STEPS = { requested: ["under_review"], under_review: ["approved", "rejected"] };
// Real refunds are sent in the gateway's merchant panel and recorded here (by_hand).
const moneySteps = (r) => {
  if (["approved", "failed"].includes(r.status)) return r.environment === "live" ? ["by_hand"] : ["send", "by_hand"];
  if (r.status !== "processing") return [];
  if (r.attention === "review") return [...(r.provider_ref ? ["check", "confirm"] : []), "found", "not_sent"];
  return r.provider_ref ? ["check", ...(r.attention === "merchant_panel" ? ["confirm"] : [])] : ["found", "not_sent"];
};
const WORDS = { under_review: "takeCase", approved: "approveRefund", rejected: "rejectRefund", send: "sendRefund", check: "checkRefund", found: "refundFound", not_sent: "refundNotSent", by_hand: "refundByHand", confirm: "confirmRefund" };

const AdminRefunds = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const params = useListParams();
  const status = STATUSES.includes(params.status) ? params.status : "";
  const filter = { status, search: params.search, environment: params.get("mode"), from: params.get("from"), to: params.get("to") };
  const [open, setOpen] = useState(null);
  const [step, setStep] = useState(null); // { to, row }
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [saved, setSaved] = useState(null); // the text to show
  const finance = useAuth().account?.finance === true;
  const money = (n, currency) => (n === null || n === undefined ? t("amountNotRecorded") : `${n} ${currency || "BDT"}`);

  return (
    <>
      <h2 className="text-xl font-bold mb-1">{t("adminRefunds")}</h2>
      <p className="text-gray-600">{t("approveRefundText")} {t("adminNoChats")}</p>
      <AdminFilters params={params} options={["", ...STATUSES]} value={status} label={(s) => t(`refund_${s}`)}><ModeFilter params={params} /></AdminFilters>
      {saved && <StatusMessage type="success" className="mb-4">{t(saved)}</StatusMessage>}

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
              {r.attention && <span className="text-red-800">{t(`refundAttention_${r.attention}`)}</span>}
              {r.decision_reason && <span className="text-gray-600 break-words">{r.decision_reason}</span>}
              {[...(STEPS[r.status] || []), ...(finance ? moneySteps(r) : [])].map((to) => (
                <button key={to} type="button" onClick={() => { setSaved(null); setAmount(r.amount ?? ""); setReference(""); setStep({ to, row: r }); }} className="text-blue-700 underline text-left">{t(WORDS[to])}</button>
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
          danger={["rejected", "send"].includes(step.to)}
          askReason={!["under_review", "send", "check"].includes(step.to)}
          onConfirm={async (reason) => {
            if (["send", "check"].includes(step.to)) {
              const { result } = await (step.to === "send" ? sendRefund : checkRefund)(step.row.id);
              return setSaved(`refundResult_${result}`);
            }
            if (["found", "not_sent"].includes(step.to)) {
              await resolveRefund(step.row.id, step.to, reference, reason);
              return setSaved("decisionSaved");
            }
            if (step.to === "by_hand") await recordManualRefund(step.row.id, reference, reason);
            if (step.to === "confirm") await confirmRefundByHand(step.row.id, reason);
            if (["by_hand", "confirm"].includes(step.to)) return setSaved(step.to === "confirm" ? "refundConfirmedByHand" : "refundResult_processing");
            if (step.to === "approved" && !(Number(amount) > 0)) throw new Error("bad_amount");
            await reviewRefund(step.row.id, step.row.status, step.to, reason, step.to === "approved" ? Number(amount) : null);
            setSaved("decisionSaved");
          }}
          onClose={() => { setStep(null); queryClient.invalidateQueries({ queryKey: ["admin"] }); }}
          errorText={(err) => t(refusalKey(err, "saveFailed"))}
        >
          {["send", "by_hand", "confirm"].includes(step.to) && <p className="mb-4 text-lg font-bold">{money(step.row.amount, step.row.currency)}</p>}
          {["found", "by_hand"].includes(step.to) && (
            <label className="block mb-4 text-sm font-medium">
              {t("refundReference")}
              <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} className="block w-full border rounded-md p-2 mt-1" />
            </label>
          )}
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
