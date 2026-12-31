import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "../services/supabaseClient";
import { PUBLIC_LAWYER_COLUMNS } from "../services/lawyerColumns";
import { initiatePayment } from "../services/paymentService";
import { useAuth } from "../contexts/AuthContext";
import { useTranslation } from "../hooks/useTranslation";
import StatusMessage from "../components/common/StatusMessage";
import { dayName, dhakaNow, holdsSlot, isPastSlot, isRealDate } from "../utils/bookingTime";
import { saveDraft, takeDraft } from "../utils/bookingDraft";

const BookConsultation = () => {

  const { id } = useParams();
  const navigate = useNavigate();

  const { user } = useAuth();
  const { t } = useTranslation();

  const [lawyer, setLawyer] = useState(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedTime, setSelectedTime] = useState("");
  // Active bookings for the selected date: null while loading
  const [bookedSlots, setBookedSlots] = useState(null);
  const [slotsFailed, setSlotsFailed] = useState(false);
  // loading, ready, missing or failed
  const [pageState, setPageState] = useState("loading");
  // "later" or "now" while that button is working
  const [submitting, setSubmitting] = useState(null);
  const submittingRef = useRef(false); // state updates too late to stop a double click
  // { type, key }: key is a translation key
  const [result, setResult] = useState(null);

  //////////////////////////////////////////////////////
  // FETCH LAWYER
  //////////////////////////////////////////////////////
  const fetchLawyer = useCallback(async () => {

    setPageState("loading");

    const { data, error } = await supabase
      .from("lawyers")
      .select(PUBLIC_LAWYER_COLUMNS)
      .eq("id", id)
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

  //////////////////////////////////////////////////////
  // SLOTS OF THE SELECTED DATE
  //////////////////////////////////////////////////////
  const today = dhakaNow().date;
  const dateIsValid = isRealDate(selectedDate) && selectedDate >= today;
  const availableTimes = (dateIsValid && lawyer?.availability?.[dayName(selectedDate)]) || [];

  // Throws when the answer is unknown, so an error never looks like a free slot.
  const fetchActiveBookings = useCallback(async (date) => {

    const { data, error } = await supabase
      .from("bookings")
      .select("booking_time,status,payment_status,created_at")
      .eq("lawyer_id", id)
      .eq("booking_date", date)
      .in("status", ["pending","accepted"]);

    if (error) throw error;

    return data.filter((b) => holdsSlot(b));

  }, [id]);

  const latestDate = useRef("");

  const loadSlots = useCallback(async (date) => {

    latestDate.current = date;
    setBookedSlots(null);
    setSlotsFailed(false);

    try {
      const bookings = await fetchActiveBookings(date);
      // Ignore a slow answer for a date that is no longer selected.
      if (latestDate.current === date) setBookedSlots(bookings);
    } catch (err) {
      console.error(err);
      if (latestDate.current === date) setSlotsFailed(true);
    }

  }, [fetchActiveBookings]);

  useEffect(() => {
    if (dateIsValid) loadSlots(selectedDate);
  }, [dateIsValid, selectedDate, loadSlots]);

  const handleDateChange = (date) => {
    setSelectedDate(date);
    setSelectedTime("");
    setResult(null);
  };

  const isBooked = (time) => {
    return bookedSlots?.some(b => b.booking_time === time);
  };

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

    try {
      setResult(await book(paymentType));
    } catch (err) {
      console.error(err);
      setResult({ type: "error", key: "bookingFailed" });
    }

    submittingRef.current = false;
    setSubmitting(null);
  };

  // Checks everything before the booking row is created. The server does not
  // repeat these checks yet, so they guide honest visitors but stop nobody else.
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

    // 🔥 DOUBLE CHECK SLOT
    const active = await fetchActiveBookings(selectedDate);

    if (active.some(b => b.booking_time === selectedTime)) {
      setBookedSlots(active);
      setSelectedTime("");
      return { type: "error", key: "bookingTaken" };
    }

    // ✅ FETCH REAL CLIENT PHONE
    const { data: clientData } = await supabase
      .from("clients")
      .select("phone, first_name, last_name")
      .eq("id", user.id)
      .maybeSingle();

    const clientPhone = clientData?.phone || "01700000000";
    const clientName = clientData?.first_name
      ? `${clientData.first_name} ${clientData.last_name}`
      : user.email;

    const { data, error } = await supabase
      .from("bookings")
      .insert([
        {
          lawyer_id: id,
          client_id: user.id,
          client_name: user.email,
          lawyer_name: lawyer?.first_name + " " + lawyer?.last_name,
          booking_date: selectedDate,
          booking_time: selectedTime,
          status: "pending",
          payment_status: "unpaid"
        }
      ])
      .select();

    if (error) throw error;

    const booking = data[0];

    // From here on the booking exists, so no message may say that it failed.
    setSelectedTime("");
    loadSlots(selectedDate);

    //////////////////////////////////////////////////////
    // ⚪ PAY LATER
    //////////////////////////////////////////////////////
    if (paymentType === "later") return { type: "success", key: "bookingSent" };

    //////////////////////////////////////////////////////
    // 🔵 PAY NOW
    //////////////////////////////////////////////////////
    try {

      const paymentData = await initiatePayment({
        amount: lawyer.consultation_fee,
        name: clientName,
        email: user.email,
        phone: clientPhone,  // ✅ REAL PHONE
        booking_id: booking.id
      });

      if (paymentData?.GatewayPageURL) {
        window.location.href = paymentData.GatewayPageURL;
        return null;
      }

    } catch (err) {
      console.error(err);
    }

    return { type: "error", key: "bookingPaymentFailed" };
  };

  //////////////////////////////////////////////////////
  // UI
  //////////////////////////////////////////////////////
  if (pageState === "loading") return <div className="p-10">Loading...</div>;

  if (pageState === "failed")
    return (
      <StatusMessage className="max-w-3xl mx-auto my-10 text-center" onRetry={fetchLawyer}>
        {t("loadFailed")}
      </StatusMessage>
    );

  if (pageState === "missing")
    return <div className="text-center py-20 text-red-600">Lawyer not found</div>;

  return (

    <div className="max-w-3xl mx-auto p-6">

      {/* BACK */}
      <div className="mb-4">
        <button
          onClick={() => navigate(-1)}
          className="bg-white border px-4 py-2 rounded"
        >
          ← Back
        </button>
      </div>

      <h1 className="text-3xl font-bold mb-6">Book Consultation</h1>

      {/* DATE */}
      <label htmlFor="booking-date" className="font-semibold">Select Date</label>
      <input
        id="booking-date"
        value={selectedDate}
        disabled={submitting !== null}
        type="date"
        min={today}
        className="border p-2 rounded w-full mt-2"
        onChange={(e)=>handleDateChange(e.target.value)}
      />
      <p className="text-sm text-gray-500 mt-1">{t("dhakaTimeNote")}</p>

      {isRealDate(selectedDate) && !dateIsValid && (
        <StatusMessage className="mt-4">{t("bookingPast")}</StatusMessage>
      )}

      {/* TIME */}
      {dateIsValid && slotsFailed && (
        <StatusMessage className="mt-6" onRetry={() => loadSlots(selectedDate)}>{t("slotsLoadFailed")}</StatusMessage>
      )}

      {dateIsValid && !slotsFailed && (
        <div className="mt-6">

          <h3 className="font-bold mb-2">Available Time</h3>

          <div className="flex flex-wrap gap-2">

            {availableTimes.length === 0 && (
              <p className="text-gray-400">Lawyer not available</p>
            )}

            {availableTimes.map((time,i)=>{

              const booked = isBooked(time);
              const pastTime = isPastSlot(selectedDate, time);
              const disabled = booked || pastTime || bookedSlots === null || submitting !== null;
              const selected = selectedTime === time;

              return (
                <button
                  key={i}
                  disabled={disabled}
                  onClick={()=>setSelectedTime(time)}
                  className={`px-4 py-2 rounded border
                  ${selected ? "bg-green-600 text-white" : ""}
                  ${!disabled && !selected ? "bg-blue-100" : ""}
                  ${disabled ? "bg-gray-300 text-gray-500 cursor-not-allowed" : ""}
                  `}
                >
                  {time} {booked && "(Booked)"} {pastTime && "(Passed)"}
                </button>
              );
            })}

          </div>

        </div>
      )}

      {/* 🔥 SHOW FEE */}
      {hasFee && (
        <div className="mt-6 text-lg font-semibold text-blue-600">
          Consultation Fee: {lawyer.consultation_fee} BDT
        </div>
      )}

      {!hasFee && (
        <StatusMessage type="info" className="mt-6">{t("bookingNoFee")}</StatusMessage>
      )}

      {result && (
        <StatusMessage type={result.type} className="mt-6">{t(result.key)}</StatusMessage>
      )}

      {/* 🔥 PAYMENT BUTTONS */}
      <div className="mt-8 flex gap-4">

        <button
          onClick={() => handleBooking("later")}
          disabled={submitting !== null || !hasFee}
          className={`px-6 py-3 rounded text-white ${submitting || !hasFee ? 'bg-gray-300 cursor-not-allowed' : 'bg-gray-500 hover:bg-gray-600'}`}
        >
          {submitting === "later" ? "Processing..." : "Pay Later"}
        </button>

        <button
          onClick={() => handleBooking("now")}
          disabled={submitting !== null || !hasFee}
          className={`px-6 py-3 rounded text-white ${submitting || !hasFee ? 'bg-blue-300 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'}`}
        >
          {submitting === "now" ? "Processing..." : "Pay Now"}
        </button>

      </div>

    </div>

  );
};

export default BookConsultation;
