// What to say after the payment page. The address only says where the browser came from:
// anyone can type "payment=success". Good news comes from the database alone.
export function returnMessage(result, booking, waiting) {
  if (booking?.payment_state === "verified")
    return { type: "success", key: ["confirmed", "in_progress", "completed"].includes(booking.booking_state) ? "payReturnConfirmed" : "payReturnVerified" };
  if (result === "review" && booking?.payment_state === "verifying") return { type: "info", key: "payReturnCheck" };
  if (["refund_pending", "partly_refunded", "refunded"].includes(booking?.payment_state)) return { type: "info", key: "payReturnReview" };
  if (["success", "pending", "review"].includes(result)) return { type: "info", key: waiting ? "payReturnWaiting" : "payReturnLate" };
  // The person came back without paying, but the gateway has not said how it ended.
  if (["failed", "cancelled"].includes(result) && booking?.payment_state === "left") return { type: "warning", key: "payReturnLeft" };
  if (result === "failed") return { type: "error", key: "payReturnFailed" };
  if (result === "cancelled") return { type: "warning", key: "payReturnCancelled" };
  return { type: "error", key: "payReturnProblem" };
}
