import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "../../hooks/useTranslation";
import { supabase } from "../../services/supabaseClient";
import { PUBLIC_LAWYER_COLUMNS } from "../../services/lawyerColumns";
import { answerBooking, answerReschedule, cancelBooking, completeConsultation, requestReschedule, startConsultation } from "../../services/bookingService";
import { refusalKey } from "../../utils/bookingState";
import ConfirmDialog from "../common/ConfirmDialog";
import StatusMessage from "../common/StatusMessage";
import BookingDetails from "./BookingDetails";
import SlotPicker from "./SlotPicker";

// title, text, button, colour, reason; run returns the key of the message afterwards
const DIALOGS = {
  accept: { title: "acceptTitle", text: () => "acceptText", label: "accept", run: async (b) => { await answerBooking(b.booking_id, "accepted"); return "bookingAccepted"; } },
  reject: { title: "rejectTitle", text: () => "rejectBookingText", label: "reject", danger: true, reason: "optional",
    run: async (b, why) => { await answerBooking(b.booking_id, "rejected", why); return "bookingRejected"; } },
  start: { title: "startTitle", text: () => "startText", label: "startConsultation", run: async (b) => { await startConsultation(b.booking_id); return "consultationStarted"; } },
  complete: { title: "completeTitle", text: () => "markCompletedText", label: "markCompleted", run: async (b) => { await completeConsultation(b.booking_id); return "consultationCompleted"; } },
  cancel: { title: "cancelTitle", danger: true,
    text: (b) => (b.cancel_needs_review ? "cancelPaidText" : "cancelUnpaidText"),
    labelOf: (b) => (b.cancel_needs_review ? "requestCancellation" : "cancelBooking"),
    reasonOf: (b) => (b.cancel_needs_review || b.side === "Lawyer" ? true : "optional"),
    run: async (b, why) => ((await cancelBooking(b.booking_id, why)) === "cancelled" ? "cancelDone" : "cancelRequested") },
  agree: { title: "approveReschedule", text: () => "approveRescheduleText", label: "approveReschedule", times: true,
    run: async (b) => ((await answerReschedule(b.booking_id, true)) === "approved" ? "rescheduleApproved" : "rescheduleTaken") },
  refuse: { title: "rejectReschedule", text: () => "rejectRescheduleText", label: "rejectReschedule", times: true, reason: "optional",
    run: async (b, why) => { await answerReschedule(b.booking_id, false, why); return "rescheduleRejected"; } },
};

const RescheduleDialog = ({ booking, onDone, onClose }) => {
  const { t } = useTranslation();
  const [choice, setChoice] = useState({ date: "", time: "" });
  const { data: lawyer, isError, refetch } = useQuery({
    queryKey: ["lawyer-hours", booking.lawyer_id],
    queryFn: async () => {
      const { data, error } = await supabase.from("lawyers").select(PUBLIC_LAWYER_COLUMNS).eq("id", booking.lawyer_id).maybeSingle();
      if (error) throw error;
      return data;
    },
    staleTime: 0,
    retry: false,
    networkMode: "always",
  });

  return (
    <ConfirmDialog
      title={t("rescheduleTitle")}
      text={t("rescheduleText")}
      confirmLabel={t("sendRequest")}
      askReason="optional"
      onConfirm={async (why) => {
        if (!choice.date || !choice.time) throw new Error("slot_not_offered");
        await requestReschedule(booking.booking_id, choice.date, choice.time, why);
        onDone("rescheduleSent");
      }}
      onClose={onClose}
      errorText={(err) => t(refusalKey(err))}
    >
      <p className="mb-4 text-sm"><b>{t("currentTime")}:</b> {booking.booking_date}, {booking.booking_time}</p>
      <div className="mb-4">
        {isError && <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>}
        {lawyer && <SlotPicker id="reschedule-date" lawyerId={booking.lawyer_id} availability={lawyer.availability} value={choice} onChange={setChoice} />}
      </div>
    </ConfirmDialog>
  );
};

// The dialog of whatever was chosen on a card. onDone(key) gets the text to show.
const BookingActions = ({ action, booking, onDone, onClose }) => {
  const { t } = useTranslation();
  if (action === "details") return <BookingDetails id={booking.booking_id} onClose={onClose} />;
  if (action === "reschedule") return <RescheduleDialog booking={booking} onDone={onDone} onClose={onClose} />;

  const d = DIALOGS[action];
  return (
    <ConfirmDialog
      title={t(d.title)}
      text={t(d.text(booking))}
      confirmLabel={t(d.label || d.labelOf(booking))}
      danger={d.danger}
      askReason={d.reason || d.reasonOf?.(booking)}
      onConfirm={async (why) => onDone(await d.run(booking, why))}
      onClose={onClose}
      errorText={(err) => t(refusalKey(err))}
    >
      <div className="mb-4 text-sm bg-gray-50 rounded p-3">
        <p className="font-semibold">{booking.other_name}</p>
        <p>{d.times && <b>{t("currentTime")}: </b>}{booking.booking_date}, {booking.booking_time}</p>
        {d.times && <p><b>{t("requestedTime")}:</b> {booking.reschedule.new_date}, {booking.reschedule.new_time}</p>}
      </div>
    </ConfirmDialog>
  );
};

export default BookingActions;
