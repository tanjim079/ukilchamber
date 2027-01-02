import { Link } from "react-router-dom";
import { useTranslation } from "../../hooks/useTranslation";
import { useAreaName } from "../../hooks/useAreaName";
import { bookingNow } from "../../utils/bookingState";
import ChatStatus from "../chat/ChatStatus";
import BookingBadges from "./BookingBadges";
import PayDeadline from "./PayDeadline";

const button = "px-3 py-1.5 rounded text-sm disabled:opacity-50 ";
const PLAIN = button + "border text-gray-700 hover:bg-gray-100";
const BLUE = button + "bg-blue-600 text-white hover:bg-blue-700";
const GREEN = button + "bg-green-700 text-white hover:bg-green-800";
const RED = button + "bg-red-600 text-white hover:bg-red-700";

// One booking with the actions that are possible right now. The flags come from the
// database, which checks each of them again when the action is used.
// onAct(name, row): opens the dialog of an action, or pays
const BookingCard = ({ row: read, readAt, now, paying, onAct }) => {
  const { t } = useTranslation();
  const areaName = useAreaName();
  const row = bookingNow(read, readAt, now);
  const isClient = row.side === "Client";
  const over = ["rejected", "cancelled", "expired"].includes(row.booking_state);

  const actions = [
    [row.can_answer, "accept", "accept", GREEN],
    [row.can_answer, "reject", "reject", RED],
    [row.can_pay, "pay", "payNow", BLUE],
    [!isClient && row.reschedule?.status === "pending" && ["accepted", "confirmed"].includes(row.booking_state), "agree", "approveReschedule", GREEN],
    [!isClient && row.reschedule?.status === "pending" && ["accepted", "confirmed"].includes(row.booking_state), "refuse", "rejectReschedule", PLAIN],
    [row.can_start, "start", "startConsultation", BLUE],
    [row.can_complete, "complete", "markCompleted", GREEN],
    [row.can_reschedule, "reschedule", "requestReschedule", PLAIN],
    [row.can_cancel, "cancel", row.cancel_needs_review ? "requestCancellation" : "cancelBooking", PLAIN],
    [true, "details", row.refund && isClient ? "viewRefund" : "viewDetails", PLAIN],
  ].filter(([can]) => can);

  return (
    <article aria-label={`${t("bookingRef")} ${row.ref}`} className="border rounded-lg p-4 bg-white shadow-sm space-y-3">
      <div className="flex flex-wrap justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-lg break-words">{row.other_name || t(isClient ? "roleLawyer" : "roleClient")}</p>
          <p className="text-sm text-gray-600">{isClient && row.specialization && `${areaName(row.specialization)} · `}{t("bookingRef")} {row.ref}</p>
        </div>
        <BookingBadges row={row} />
      </div>

      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {[
          ["date", row.booking_date],
          ["time", row.booking_time],
          ["duration", row.duration_minutes && `${row.duration_minutes} ${t("minutesUnit")}`],
          ["fee", row.fee_amount ? `${row.fee_amount} BDT` : t("amountNotRecorded")],
        ].filter(([, value]) => value).map(([key, value]) => (
          <div key={key} className="flex gap-1"><dt className="text-gray-600">{t(key)}:</dt><dd className="font-medium">{value}</dd></div>
        ))}
      </dl>

      <PayDeadline row={read} readAt={readAt} now={now} />
      {row.status_reason && over && <p className="text-sm break-words"><b>{t("reasonLabel")}:</b> {row.status_reason}</p>}

      {row.reschedule && !over && row.reschedule.status !== "approved" && (
        <p className="text-sm bg-blue-50 rounded px-3 py-2 break-words">
          {t(`reschedule_${row.reschedule.status}`)}: {row.reschedule.new_date}, {row.reschedule.new_time}
          {row.reschedule.status === "pending" && row.reschedule.reason && <><br /><b>{t("reasonLabel")}:</b> {row.reschedule.reason}</>}
          {row.reschedule.status === "rejected" && row.reschedule.decision_reason && <><br /><b>{t("reasonLabel")}:</b> {row.reschedule.decision_reason}</>}
        </p>
      )}
      {row.cancellation && !over && ["pending", "rejected"].includes(row.cancellation.status) && (
        <p className="text-sm bg-blue-50 rounded px-3 py-2 break-words">
          {t(`cancellation_${row.cancellation.status}`)}
          {row.cancellation.status === "rejected" && <><br /><b>{t("reasonLabel")}:</b> {row.cancellation.decision_reason}</>}
        </p>
      )}
      {!isClient && row.completion_overdue && <p className="text-sm bg-yellow-50 rounded px-3 py-2">{t("completionDue")}</p>}

      {/* While it waits, the badges above already say for what */}
      {!["waiting_acceptance", "waiting_payment"].includes(row.chat_state) && <ChatStatus row={row} readAt={readAt} now={now} />}

      <div className="flex flex-wrap gap-2">
        {actions.map(([, name, key, style]) => (
          <button key={name} type="button" disabled={paying} onClick={() => onAct(name, row)} className={style}>{t(key)}</button>
        ))}
        {isClient && row.booking_state === "completed" && row.chat_state === "follow_up" && (
          <Link to={`/lawyers/${row.lawyer_id}/book`} className={PLAIN}>{t("bookAgain")}</Link>
        )}
      </div>
    </article>
  );
};

export default BookingCard;
