// The states come from private.chat_state in the database. This file only translates them.
export const canWrite = (state) => state === "open" || state === "follow_up";

// Follow-up time left in ms, measured with the server's clock: a wrong clock on the
// device must not show time that is not there.
export function timeLeft(row, readAt, now = Date.now()) {
  if (row.chat_state !== "follow_up" || !row.chat_expires_at) return null;
  return new Date(row.chat_expires_at) - new Date(row.checked_at) - (now - readAt);
}

// The state right now: the page may have been open since before the follow-up ended.
export const stateNow = (row, readAt, now) => {
  const left = timeLeft(row, readAt, now);
  return left !== null && left <= 0 ? "expired" : row.chat_state;
};

// Translation key for a state, or null when there is nothing to say
export const stateKey = (state, inProgress) =>
  ({
    waiting_acceptance: "chatWaitingAcceptance",
    waiting_payment: "chatWaitingPayment",
    unknown: "chatUnknown",
    refund_review: "chatRefundReview",
    refund_decision: "chatRefundDecision",
    read_only: "chatReadOnly",
    paused: "chatPaused",
    open: inProgress ? "chatInProgress" : "chatAvailable",
    follow_up: "chatFollowUp",
    expired: "chatExpired",
    history: "chatHistory",
  })[state] || null;

// "3 days 4 hours": the two largest units, in the words and digits of the language
export function formatLeft(ms, language) {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  const parts = [[Math.floor(minutes / 1440), "day"], [Math.floor(minutes / 60) % 24, "hour"], [minutes % 60, "minute"]];
  const first = parts.findIndex(([n]) => n > 0);
  return parts
    .slice(first, first + 2)
    .filter(([n]) => n > 0)
    .map(([n, unit]) => new Intl.NumberFormat(language === "bn" ? "bn-BD" : "en", { style: "unit", unit, unitDisplay: "long" }).format(n))
    .join(" ");
}
