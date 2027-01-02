import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../services/supabaseClient";
import { PUBLIC_LAWYER_COLUMNS } from "../services/lawyerColumns";
import { createBooking, getBookings, startPayment } from "../services/bookingService";
import { useAuth } from "../contexts/AuthContext";
import { useTranslation } from "../hooks/useTranslation";
import { useAreaName } from "../hooks/useAreaName";
import { useNow } from "../hooks/useNow";
import SlotPicker from "../components/booking/SlotPicker";
import PayDeadline from "../components/booking/PayDeadline";
import PayerDetails from "../components/booking/PayerDetails";
import StatusMessage from "../components/common/StatusMessage";
import { dayName, dhakaNow, isPastSlot, isRealDate } from "../utils/bookingTime";
import { saveDraft, takeDraft } from "../utils/bookingDraft";

// Reasons the server gives for refusing a booking
const REFUSALS = {
  slot_taken: "bookingTaken",
  slot_past: "bookingPast",
  slot_not_offered: "bookingPickSlot",
  fee_missing: "bookingNoFee",
  amount_too_small: "bookingFeeNotPayable",
  amount_too_large: "bookingFeeNotPayable",
  amount_not_exact: "bookingFeeNotPayable",
  lawyer_unavailable: "lawyerUnavailable",
  client_required: "clientRequired",
  slot_closed: "slotClosed",
  too_many_unpaid: "unpaidLimit",
  unpaid_with_lawyer: "unpaidWithLawyer",
};
// These two lead to the bookings that are in the way.
const UNPAID = ["unpaidLimit", "unpaidWithLawyer"];

const BookConsultation = () => {

  const { id } = useParams();
  const navigate = useNavigate();

  const { user, isAuthenticated, isClient, loading: accountLoading } = useAuth();
  const { t } = useTranslation();
  const areaName = useAreaName();

  const [lawyer, setLawyer] = useState(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedTime, setSelectedTime] = useState("");
  // loading, ready, missing or failed
  const [pageState, setPageState] = useState("loading");
  // "later" or "now" while that button is working
  const [submitting, setSubmitting] = useState(null);
  const submittingRef = useRef(false); // state updates too late to stop a double click
  // { type, key }: key is a translation key
  const [result, setResult] = useState(null);
  // { row, readAt }: the booking just made, or the unpaid one that expires first
  const [shown, setShown] = useState(null);
  const [payer, setPayer] = useState(null); // { bookingId, missing }: details the payment page needs
  const now = useNow(shown?.readAt);
  // One key per attempt. It stays after a lost answer, so trying again cannot book twice.
  const attempt = useRef(null);
  const queryClient = useQueryClient();

  //////////////////////////////////////////////////////
  // FETCH LAWYER
  //////////////////////////////////////////////////////
  const fetchLawyer = useCallback(async () => {

    setPageState("loading");

    const { data, error } = await supabase
      .from("lawyers")
      .select(PUBLIC_LAWYER_COLUMNS)
      .eq("id", id)
      .eq("approval_status", "approved")
      .maybeSingle();

    if (error) {
      console.error(error);
      setPageState("failed");
      return;
    }

    setLawyer(data);
    setPageState(data ? "ready" : "missing");

    // Restore what was chosen before logging in, unless it has passed.
    const draft = data && takeDraft(id);
    if (draft && isRealDate(draft.date) && !isPastSlot(draft.date, draft.time)) {
      setSelectedDate(draft.date);
      setSelectedTime(draft.time);
    }

  }, [id]);

  useEffect(() => {
    fetchLawyer();
  }, [fetchLawyer]);

  const dateIsValid = isRealDate(selectedDate) && selectedDate >= dhakaNow().date;
  const availableTimes = (dateIsValid && lawyer?.availability?.[dayName(selectedDate)]) || [];

  const choose = ({ date, time }) => {
    setSelectedDate(date);
    setSelectedTime(time);
    setResult(null);
    setShown(null);
  };
  const loadSlots = () => queryClient.invalidateQueries({ queryKey: ["slots", id] });

  const fee = Number(lawyer?.consultation_fee);
  const hasFee = fee > 0;

  //////////////////////////////////////////////////////
  // 🔥 MAIN BOOKING FUNCTION
  //////////////////////////////////////////////////////
  const handleBooking = async (paymentType) => {

    if (submittingRef.current) return;

    submittingRef.current = true;
    setSubmitting(paymentType);
    setResult(null);
    setShown(null);

    try {
      setResult(await book(paymentType));
    } catch (err) {
      console.error(err);
      setResult({ type: "error", key: "bookingFailed" });
    }

    submittingRef.current = false;
    setSubmitting(null);
  };

  // Quick answers for the visitor. create_booking repeats every check on the server.
  const book = async (paymentType) => {

    if (!hasFee) return { type: "error", key: "bookingNoFee" };

    if (!dateIsValid || !availableTimes.includes(selectedTime)) {
      return { type: "error", key: "bookingPickSlot" };
    }

    if (isPastSlot(selectedDate, selectedTime)) {
      setSelectedTime("");
      return { type: "error", key: "bookingPast" };
    }

    if (!user) {
      saveDraft(id, selectedDate, selectedTime);
      navigate("/client-login", { state: { from: `/lawyers/${id}/book` } });
      return null;
    }

    // Lawyers and admins cannot book. An account without a profile finishes that first.
    if (!isClient) return { type: "error", key: "clientRequired" };

    const slot = `${selectedDate} ${selectedTime}`;
    if (attempt.current?.slot !== slot) attempt.current = { slot, key: crypto.randomUUID() };

    let booking;
    try {
      booking = await createBooking({ lawyerId: id, date: selectedDate, time: selectedTime, requestKey: attempt.current.key });
    } catch (err) {
      const key = REFUSALS[err.message];
      if (!key) throw err; // unknown: the choice and the key stay for another attempt
      attempt.current = null;
      if (UNPAID.includes(key)) await showNextToExpire();
      else setSelectedTime("");
      loadSlots();
      return { type: "error", key };
    }

    // From here on the booking exists, so no message may say that it failed.
    attempt.current = null;
    setSelectedTime("");
    loadSlots();
    ["bookings", "consultations"].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
    setShown({ row: { ...booking, booking_state: "pending" }, readAt: Date.now() });

    if (paymentType === "later") return { type: "success", key: "bookingSent" };

    try {
      window.location.href = await startPayment(booking.id);
      return null;
    } catch (err) {
      console.error(err);
      if (err.missing?.length) {
        setPayer({ bookingId: booking.id, missing: err.missing });
        return { type: "success", key: "bookingSent" };
      }
    }

    return { type: "error", key: "bookingPaymentFailed" };
  };

  // Helps somebody who reached a limit: which booking gives the place back first.
  const showNextToExpire = async () => {
    try {
      const { rows } = await getBookings({ view: "unpaid", size: 10 });
      const readAt = Date.now();
      rows.sort((a, b) => a.payment_deadline_at.localeCompare(b.payment_deadline_at));
      if (rows[0]) setShown({ row: rows[0], readAt });
    } catch (err) {
      console.error(err); // the message itself is enough
    }
  };

  //////////////////////////////////////////////////////
  // UI
  //////////////////////////////////////////////////////
  if (pageState === "loading") return <div className="p-10">{t("loadingText")}</div>;

  if (pageState === "failed")
    return (
      <StatusMessage className="max-w-3xl mx-auto my-10 text-center" onRetry={fetchLawyer}>
        {t("loadFailed")}
      </StatusMessage>
    );

  if (pageState === "missing")
    return <div className="text-center py-20 text-red-600">{t("lawyerNotFound")}</div>;

  return (

    <div className="max-w-3xl mx-auto p-6">

      {/* BACK */}
      <div className="mb-4">
        <button
          onClick={() => navigate(-1)}
          className="bg-white border px-4 py-2 rounded"
        >
          ← {t("back")}
        </button>
      </div>

      <h1 className="text-3xl font-bold mb-6">{t("bookConsultation")}</h1>
      {payer && <PayerDetails {...payer} onClose={() => setPayer(null)} />}

      <SlotPicker
        lawyerId={id}
        availability={lawyer.availability}
        value={{ date: selectedDate, time: selectedTime }}
        onChange={choose}
        disabled={submitting !== null}
      />

      {/* What the client agrees to. The server decides all of it again. */}
      {hasFee && (
        <section aria-labelledby="review-title" className="mt-6 border rounded-lg bg-white p-4">
          <h2 id="review-title" className="font-bold mb-3">{t("reviewBooking")}</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {[
              ["lawyerLabel", `${lawyer.first_name || ""} ${lawyer.last_name || ""}`.trim()],
              ["specialization", areaName(lawyer.specialization)],
              ["date", dateIsValid && selectedDate],
              ["time", selectedTime],
              ["duration", lawyer.consultation_minutes && `${lawyer.consultation_minutes} ${t("minutesUnit")}`],
              ["fee", `${lawyer.consultation_fee} BDT`],
              ["status", t("afterBooking")],
              ["payment", t("notPaidYet")],
              ["paymentDeadline", t("deadlineRule")],
            ].filter(([key, value]) => key !== "duration" || value).map(([key, value]) => (
              <div key={key} className="contents">
                <dt className="text-gray-600">{t(key)}</dt>
                <dd className="font-medium break-words min-w-0">{value || "–"}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {!hasFee && (
        <StatusMessage type="info" className="mt-6">{t("bookingNoFee")}</StatusMessage>
      )}

      {result && (
        <StatusMessage type={result.type} className="mt-6">
          {t(result.key)}
          {shown && (
            <div className="mt-2 space-y-2">
              <p>{t("bookingRef")}: <b>{shown.row.ref}</b></p>
              <PayDeadline {...shown} now={now} />
              <Link to="/profile" className="inline-block underline font-semibold">{t("seeMyBookings")}</Link>
            </div>
          )}
        </StatusMessage>
      )}

      {isAuthenticated && !accountLoading && !isClient && (
        <StatusMessage type="info" className="mt-6">{t("clientRequired")}</StatusMessage>
      )}

      <p className="mt-6 text-sm text-gray-600">{t("payHelp")} {t("bookingNextSteps")}</p>

      {/* 🔥 PAYMENT BUTTONS */}
      <div className="mt-8 flex flex-wrap gap-4">

        <button
          onClick={() => handleBooking("later")}
          disabled={submitting !== null || !hasFee || accountLoading}
          className={`px-6 py-3 rounded text-white ${submitting || !hasFee ? 'bg-gray-300 cursor-not-allowed' : 'bg-gray-600 hover:bg-gray-700'}`}
        >
          {submitting === "later" ? t("processing") : t("payLater")}
        </button>

        <button
          onClick={() => handleBooking("now")}
          disabled={submitting !== null || !hasFee || accountLoading}
          className={`px-6 py-3 rounded text-white ${submitting || !hasFee ? 'bg-blue-300 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'}`}
        >
          {submitting === "now" ? t("processing") : t("payNow")}
        </button>

      </div>

    </div>

  );
};

export default BookConsultation;
