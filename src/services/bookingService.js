import { supabase } from "./supabaseClient";
import { initiatePayment } from "./paymentService";

// Every rule about bookings lives in the database. These functions only ask it, and throw
// its reason (error.message, such as "slot_taken") when it refuses.
async function call(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

// filters: { view, search, payment, from, to }; gives { rows, total }
export const filterArgs = ({ view, search, payment, from, to, number = 1, size = 10 }) => ({
  p_view: view || "all",
  p_search: search || null,
  p_payment: payment || null,
  p_from: from || null,
  p_to: to || null,
  p_limit: size,
  p_offset: (number - 1) * size,
});
export const getBookings = (filters) => call("my_bookings", filterArgs(filters));
export const getBookingCounts = () => call("my_booking_counts");
export const getBooking = (id) => call("booking_details", { p_booking_id: id });
export const getEarnings = () => call("my_earnings");

// requestKey: the same key for every attempt at one booking, so a lost answer cannot
// lead to a second booking.
export const createBooking = ({ lawyerId, date, time, requestKey }) =>
  call("create_booking", { p_lawyer_id: lawyerId, p_date: date, p_time: time, p_request_key: requestKey });

// Returns the address of the payment page. The database checks the deadline and gives the amount.
export async function startPayment(bookingId, user) {
  const { fee_amount } = await call("start_payment", { p_booking_id: bookingId });
  const { data: client } = await supabase.from("clients").select("phone, first_name, last_name").eq("id", user.id).maybeSingle();
  const payment = await initiatePayment({
    amount: fee_amount,
    name: [client?.first_name, client?.last_name].filter(Boolean).join(" ") || user.email,
    email: user.email,
    phone: client?.phone || "01700000000",
    booking_id: bookingId,
  });
  if (!payment?.GatewayPageURL) throw new Error("no_payment_page");
  return payment.GatewayPageURL;
}

export const answerBooking = (id, answer, reason) => call("answer_booking", { p_booking_id: id, p_answer: answer, p_reason: reason || null });
export const startConsultation = (id) => call("start_consultation", { p_booking_id: id });
export const completeConsultation = (id) => call("complete_consultation", { p_booking_id: id });
// "cancelled" when it happened at once, "requested" when an admin decides
export const cancelBooking = (id, reason) => call("cancel_booking", { p_booking_id: id, p_reason: reason || null });
export const requestReschedule = (id, date, time, reason) =>
  call("request_reschedule", { p_booking_id: id, p_date: date, p_time: time, p_reason: reason || null });
// "approved", "rejected", or why the move was no longer possible
export const answerReschedule = (id, approve, reason) => call("answer_reschedule", { p_booking_id: id, p_approve: approve, p_reason: reason || null });

// Start minutes that cannot be booked. An error means "unknown", never "free".
export const getTakenSlots = (lawyerId, date) => call("occupied_slots", { p_lawyer_id: lawyerId, p_date: date });
export const getClosures = () => call("my_closures");
export const addClosure = ({ from, to, start, end, note }) =>
  call("add_closure", { p_from: from, p_to: to, p_start_time: start || null, p_end_time: end || null, p_note: note || null });
export const removeClosure = (id) => call("remove_closure", { p_id: id });

export const getNotifications = (number = 1, size = 10) => call("my_notifications", { p_limit: size, p_offset: (number - 1) * size });
export const readNotifications = (id = null) => call("read_notifications", { p_id: id });
