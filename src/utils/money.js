// Amounts arrive as exact decimals. An unknown value is never shown as 0.
export const bdt = (n, unknown) => (n === null || n === undefined ? unknown : `${Number(n)} BDT`);

// What the payment gateway accepts for one payment. The server decides (private.amount_refused);
// this only tells a lawyer while the fee is typed.
export const PAYABLE = { min: 10, max: 500000 };

export const MODES = ["mock", "sandbox", "live"];

const YELLOW = "bg-yellow-100 text-yellow-800", GREEN = "bg-green-100 text-green-800", RED = "bg-red-100 text-red-800",
  BLUE = "bg-blue-100 text-blue-800", GRAY = "bg-gray-200 text-gray-700";

// What became of one visit to the payment page (private.transactions in the database)
export const TRANSACTION_COLOR = {
  open: BLUE, abandoned: GRAY, failed: RED, cancelled: GRAY, start_failed: GRAY, verified: GREEN, old: GRAY, dismissed: GRAY,
  booking_closed: YELLOW, already_paid: YELLOW, amount_mismatch: YELLOW, booking_missing: YELLOW, risk_rejected: YELLOW, risk_review: RED, quarantined: RED,
};
export const TRANSACTION_STATES = Object.keys(TRANSACTION_COLOR);
