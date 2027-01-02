import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useListParams } from "../../hooks/useListParams";
import { useTranslation } from "../../hooks/useTranslation";
import { decideChat, getBooking, getChatDecisions } from "../../services/adminService";
import { refusalKey } from "../../utils/bookingState";
import { formatDate } from "../../utils/formatDate";
import AdminTable from "../../components/admin/AdminTable";
import SearchBox from "../../components/admin/SearchBox";
import { bookingColumns } from "../../components/admin/BookingColumns";
import BookingDetails from "../../components/booking/BookingDetails";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import StatusMessage from "../../components/common/StatusMessage";

const STATUSES = ["waiting", "decided", "all"];
const WORDS = { allow: "decideAllow", read_only: "decideReadOnly" };

// Whether the chat of a booking goes on after a partial refund. Every new partial refund asks again.
const AdminChatDecisions = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const params = useListParams();
  const status = STATUSES.includes(params.status) ? params.status : "waiting";
  const [open, setOpen] = useState(null);
  const [step, setStep] = useState(null); // { decision, row }
  const [saved, setSaved] = useState(false);

  return (
    <>
      <h2 className="text-xl font-bold mb-1">{t("adminChatDecisions")}</h2>
      <p className="text-gray-600">{t("chatDecisionsText")} {t("adminNoChats")}</p>
      <div className="flex flex-wrap items-end gap-3 my-4">
        <SearchBox key={params.search} value={params.search} placeholder={t("searchBookings")} onSearch={params.setSearch} />
        <select aria-label={t("status")} value={status} onChange={(e) => params.setStatus(e.target.value)} className="border rounded-md px-3 py-2 w-full sm:w-auto">
          {STATUSES.map((s) => <option key={s} value={s}>{t(`decide_${s}`)}</option>)}
        </select>
      </div>
      {saved && <StatusMessage type="success" className="mb-4">{t("decisionSaved")}</StatusMessage>}
      <AdminTable
        name={["chat-decisions", status, params.search]}
        load={async (page) => { const { total, rows } = await getChatDecisions({ status, search: params.search, ...page }); return { total, rows: rows.map((r) => ({ ...r, id: r.booking.booking_id })) }; }}
        emptyText={t("nothingFound")}
        columns={[
          ...bookingColumns(t, setOpen, (r) => r.booking),
          ["partlyRefunded", (r) => (
            <ul className="space-y-1">{r.refunds.map((x) => (
              <li key={x.id}><span className="whitespace-nowrap"><b>{x.amount}</b> / {r.paid?.amount ?? "–"} {r.paid?.currency || "BDT"}</span><span className="block text-gray-600">{t(`cause_${x.cause}`)} · {x.before_rule ? t("beforeRule") : formatDate(x.refunded_at, true)}</span>{x.decision_reason && <span className="block text-gray-600 break-words">{x.decision_reason}</span>}</li>
            ))}</ul>
          )],
          ["chatOpenUntil", (r) => (r.chat_expires_at ? <span className="whitespace-nowrap">{formatDate(r.chat_expires_at, true)}</span> : t("noEndYet"))],
          ["decision", (r) => (
            <span className="flex flex-col gap-1 items-start">
              {r.decision && <b>{t(WORDS[r.decision.decision])}</b>}
              {r.waits && <b>{t("decide_waiting")}</b>}
              {r.can_decide ? ["allow", "read_only"].filter((d) => d !== r.decision?.decision).map((d) => (
                <button key={d} type="button" onClick={() => { setSaved(false); setStep({ decision: d, row: r }); }} className="text-blue-700 underline text-left">{t(WORDS[d])}</button>
              )) : <span className="text-gray-600">{t(r.waits ? "notForYouToDecide" : "nothingToDecide")}</span>}
              {r.history.length > 0 && (
                <details className="text-gray-600"><summary className="cursor-pointer">{t("earlierDecisions")} ({r.history.length})</summary>
                  <ul>{r.history.map((h) => <li key={h.id} className="mt-1 break-words">{formatDate(h.decided_at, true)}: {t(WORDS[h.decision])}. {h.reason}</li>)}</ul>
                </details>
              )}
            </span>
          )],
        ]}
        {...params.pager}
      />
      {open && <BookingDetails id={open} load={getBooking} onClose={() => setOpen(null)} />}
      {step && (
        <ConfirmDialog
          title={`${t(WORDS[step.decision])}: ${step.row.booking.ref}`}
          text={`${t(`${WORDS[step.decision]}Text`)} ${t("decideNote")}`}
          confirmLabel={t(WORDS[step.decision])}
          askReason
          onConfirm={async (reason) => {
            await decideChat({ bookingId: step.row.id, refund: step.row.refunds[0].id, last: step.row.decision?.id ?? null }, step.decision, reason);
            setSaved(true);
          }}
          onClose={() => { setStep(null); queryClient.invalidateQueries({ queryKey: ["admin"] }); }}
          errorText={(err) => t(refusalKey(err, "saveFailed"))}
        />
      )}
    </>
  );
};

export default AdminChatDecisions;
