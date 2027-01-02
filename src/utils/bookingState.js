// The database decides the states (private.booking_state and private.payment_state).
// This file only gives them words and colours.
const YELLOW = "bg-yellow-100 text-yellow-800", GREEN = "bg-green-100 text-green-800", RED = "bg-red-100 text-red-800",
  BLUE = "bg-blue-100 text-blue-800", GRAY = "bg-gray-200 text-gray-700";

export const STATE_COLOR = { pending: YELLOW, accepted: YELLOW, confirmed: GREEN, in_progress: BLUE, completed: GREEN, rejected: RED, cancelled: GRAY, expired: GRAY };
export const MONEY_COLOR = { unpaid: YELLOW, processing: BLUE, verifying: BLUE, verified: GREEN, failed: RED, left: YELLOW, cancelled: YELLOW, refund_pending: BLUE, partly_refunded: GRAY, refunded: GRAY };
export const PAYMENT_STATES = ["unpaid", "processing", "verifying", "failed", "left", "cancelled", "verified", "recorded", "refund_pending", "partly_refunded", "refunded"];

// Time left to pay in ms by the server's clock, or null when there is nothing to pay.
export function payTimeLeft(row, readAt, now) {
  if (!row.payment_deadline_at || !["pending", "accepted"].includes(row.booking_state)) return null;
  return new Date(row.payment_deadline_at) - new Date(row.checked_at) - (now - readAt);
}

// A page that stays open past the deadline must not go on offering payment.
export function bookingNow(row, readAt, now) {
  const left = payTimeLeft(row, readAt, now);
  if (left === null || left > 0) return row;
  return { ...row, booking_state: "expired", status: "expired", can_pay: false, can_answer: false, can_cancel: false, can_reschedule: false };
}

// Words for a refusal of the database. Anything unknown gets the general text.
const REFUSALS = {
  already_answered: "alreadyAnswered",
  booking_expired: "bookingHasExpired",
  slot_past: "bookingPast",
  lawyer_unavailable: "notApprovedNow",
  cannot_cancel: "cannotCancelNow",
  cannot_reschedule: "cannotRescheduleNow",
  already_requested: "alreadyRequested",
  booking_closed: "bookingClosedNow",
  already_paid: "alreadyPaidNow",
  not_started: "notStartedYet",
  not_open: "notOpenNow",
  same_slot: "sameSlot",
  slot_taken: "bookingTaken",
  slot_closed: "slotClosed",
  slot_not_offered: "bookingPickSlot",
  fee_missing: "noFeeRecorded",
  amount_too_small: "amountNotPayable",
  amount_too_large: "amountNotPayable",
  amount_not_exact: "amountNotPayable",
  reason_required: "reasonNeeded",
  status_changed: "statusChangedMeanwhile",
  bad_amount: "badAmount",
  payment_unknown: "paymentUnknown",
  own_booking: "ownBooking",
  no_payment_page: "paymentPageFailed",
  payment_unavailable: "paymentUnavailable",
  payment_unclear: "paymentUnclear",
  payment_busy: "paymentBusy",
  payment_in_review: "payReturnCheck",
  too_many_attempts: "tooManyPayments",
  customer_incomplete: "customerIncomplete",
  too_many_checks: "tooManyChecks",
  refunds_disabled: "refundsDisabled",
  second_admin_needed: "secondAdminNeeded",
  not_a_finance_admin: "financeOnly",
  decide_payment_first: "decidePaymentFirst",
  step_not_allowed: "statusChangedMeanwhile",
  reference_missing: "referenceMissing",
  reference_reused: "referenceReused",
  no_partial_refund: "noPartialRefund",
  chat_over: "chatIsOver",
};
export const refusalKey = (error, fallback = "actionFailed") => REFUSALS[error?.message] || fallback;
