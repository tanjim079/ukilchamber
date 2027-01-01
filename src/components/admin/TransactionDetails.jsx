import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "../../hooks/useTranslation";
import { decidePayment, getTransaction, openRefund } from "../../services/adminService";
import { checkPayment } from "../../services/paymentService";
import { refusalKey } from "../../utils/bookingState";
import { formatDate } from "../../utils/formatDate";
import { bdt } from "../../utils/money";
import ConfirmDialog from "../common/ConfirmDialog";
import StatusMessage from "../common/StatusMessage";
import TransactionBadge from "../common/TransactionBadge";

const DECISIONS = { risk_review: ["accept", "refund"], quarantined: ["refund", "dismiss"] };
const COUNTED = ["verified", "booking_closed", "already_paid", "amount_mismatch", "booking_missing", "risk_rejected"];

const Section = ({ title, children }) => <section><h3 className="font-semibold mb-2">{title}</h3>{children}</section>;

// The whole story of one payment: facts, entries in the books, refunds and every step.
const TransactionDetails = ({ id, onClose }) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const ref = useRef(null);
  const [step, setStep] = useState(null); // accept, refund, dismiss or open
  const [note, setNote] = useState(null); // { type, text }
  const [asking, setAsking] = useState(false);
  const { data: p, isPending, isError, refetch } = useQuery({
    queryKey: ["admin", "transaction", id], queryFn: () => getTransaction(id), staleTime: 0, retry: false, networkMode: "always",
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const ask = async () => {
    setAsking(true);
    setNote(null);
    try {
      const { result } = await checkPayment(p.tran_id);
      setNote({ type: "info", text: `${t("gatewaySays")}: ${t(`check_${result}`)}` });
    } catch (err) {
      console.error(err);
      setNote({ type: "error", text: t(refusalKey(err)) });
    }
    setAsking(false);
    refresh();
  };

  const refunded = Number(p?.refunded || 0), waiting = p?.refunds.some((r) => !["refunded", "rejected"].includes(r.status));
  const button = "px-3 py-1.5 rounded border text-sm hover:bg-gray-100 disabled:opacity-50";

  return (
    <dialog ref={ref} aria-labelledby="transaction-title" onCancel={(e) => { if (e.target !== ref.current) return; e.preventDefault(); onClose(); }}
      className="rounded-lg shadow-xl p-6 w-[calc(100%-2rem)] max-w-2xl max-h-[90vh] overflow-y-auto backdrop:bg-black/50">
      <h2 id="transaction-title" className="text-xl font-bold mb-4">{t("transactionDetails")}</h2>
      {isPending && <p className="text-gray-500">{t("loadingText")}</p>}
      {(isError || p === null) && <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>}
      {p && (
        <div className="space-y-5 text-sm">
          <TransactionBadge state={p.state} />
          {note && <StatusMessage type={note.type}>{note.text}</StatusMessage>}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {[
              ["amount", bdt(p.amount, t("amountNotRecorded"))], ["earn_refunded", refunded > 0 && bdt(refunded)], ["transaction", p.tran_id], ["bankReference", p.bank_tran_id], ["validationId", p.val_id],
              ["paymentMethod", p.method], ["gatewayMode", p.environment && t(`env_${p.environment}`)], ["riskLevel", p.risk_level], ["bookingRef", p.ref], ["clientLabel", p.client_name], ["lawyerLabel", p.lawyer_name],
              ["startedOn", formatDate(p.started_at, true)], ["gatewayTime", p.paid_at], ["verifiedOn", p.verified_at && formatDate(p.verified_at, true)], ["lastChecked", p.last_checked_at && formatDate(p.last_checked_at, true)], ["lastAnswer", p.last_answer],
            ].filter(([, v]) => v).map(([key, v]) => <div key={key} className="contents"><dt className="text-gray-600">{t(key)}</dt><dd className="break-all min-w-0">{v}</dd></div>)}
          </dl>
          {p.state === "old" && <p className="bg-yellow-50 rounded px-3 py-2">{t("oldPaymentHelp")}</p>}
          <div className="flex flex-wrap gap-2">
            {p.attempt_id && <button type="button" disabled={asking} onClick={ask} className={button}>{asking ? t("processing") : t("askGateway")}</button>}
            {(DECISIONS[p.state] || []).map((a) => <button key={a} type="button" onClick={() => setStep(a)} className={button}>{t(`hold_${a}`)}</button>)}
            {COUNTED.includes(p.state) && !waiting && refunded < Number(p.amount) && <button type="button" onClick={() => setStep("open")} className={button}>{t("openRefund")}</button>}
          </div>
          {p.refunds.length > 0 && (
            <Section title={t("refund")}>
              <ul className="space-y-1">{p.refunds.map((r) => <li key={r.id}>{t(`refund_${r.status}`)} · {bdt(r.amount, t("amountNotRecorded"))} · {t(`cause_${r.cause}`)}{r.provider_ref && ` · ${r.provider_ref}`}{r.attention && ` · ${t(`refundAttention_${r.attention}`)}`}</li>)}</ul>
            </Section>
          )}
          {p.ledger.length > 0 && (
            <Section title={t("ledger")}>
              <table className="w-full"><tbody>{p.ledger.map((e) => (
                <tr key={e.id} className="border-t"><td className="py-1 pr-2">{t(`account_${e.account}`)}</td><td className="py-1 text-right whitespace-nowrap">{Number(e.amount) > 0 ? "+" : ""}{bdt(e.amount)}</td></tr>
              ))}</tbody></table>
            </Section>
          )}
          {p.events.length > 0 && (
            <Section title={t("bookingHistory")}>
              <ol className="space-y-1">{p.events.map((e) => (
                <li key={e.id} className="break-words"><span className="text-gray-600">{formatDate(e.created_at, true)}</span> {t(`fin_${e.event}`)}{e.by_admin && ` (${t("by_admin")})`}{e.reason && `: ${e.reason}`}</li>
              ))}</ol>
            </Section>
          )}
        </div>
      )}
      <div className="flex justify-end mt-6"><button type="button" onClick={onClose} className="px-4 py-2 border rounded-md hover:bg-gray-100">{t("close")}</button></div>
      {step && (
        <ConfirmDialog
          title={t(step === "open" ? "openRefund" : `hold_${step}`)}
          text={t(step === "open" ? "openRefundText" : `hold_${step}_text${step === "refund" && p.state === "quarantined" ? "_mismatch" : ""}`)}
          confirmLabel={t(step === "open" ? "openRefund" : `hold_${step}`)}
          danger={step === "dismiss"}
          askReason
          onConfirm={async (reason) => {
            if (step === "open") await openRefund(p.payment_id, reason);
            else await decidePayment(p.payment_id, step, reason);
            setNote({ type: "success", text: t("decisionSaved") });
          }}
          onClose={() => { setStep(null); refresh(); }}
          errorText={(err) => t(refusalKey(err, "saveFailed"))}
        />
      )}
    </dialog>
  );
};

export default TransactionDetails;
