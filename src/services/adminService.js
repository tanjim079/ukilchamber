import { supabase } from "./supabaseClient";

// The database checks the admin role in every one of these functions.
// They return no messages, documents or contact details of clients.
async function call(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

// Lists carry the total in every row, so one request fills a page and its pager.
const page = (rows) => ({ rows, total: Number(rows[0]?.total || 0) });
const range = (number, size) => ({ p_limit: size, p_offset: (number - 1) * size });

export const getOverview = () => call("admin_overview");

export const getLawyers = async ({ status, search, ready, number, size }) =>
  page(await call("admin_lawyers", { p_status: status || null, p_search: search || null, p_ready: ready, ...range(number, size) }));

export const getLawyer = (id) => call("admin_lawyer", { p_lawyer_id: id });

export const getClients = async ({ search, number, size }) =>
  page(await call("admin_clients", { p_search: search || null, ...range(number, size) }));

export const getActivity = async ({ number, size }) => page(await call("admin_activity_log", range(number, size)));

// from: the status on screen. If another admin was faster, the database refuses.
export const reviewLawyer = (id, from, to, reason) =>
  call("review_lawyer", { p_lawyer_id: id, p_from: from, p_to: to, p_reason: reason || null });

// Bookings: these functions count and page in the database and give { rows, total }.
const dates = ({ from, to, search }) => ({ p_search: search || null, p_from: from || null, p_to: to || null });

export const getBookingCounts = () => call("admin_booking_counts");
export const getBooking = (id) => call("admin_booking", { p_booking_id: id });
export const getBookings = ({ view, number, size, ...filter }) => call("admin_bookings", { p_view: view || "all", ...dates(filter), ...range(number, size) });
// kind: "cancellation" or "reschedule"
export const getRequests = ({ kind, status, number, size, ...filter }) =>
  call("admin_requests", { p_kind: kind, p_status: status || null, ...dates(filter), ...range(number, size) });
export const getRefunds = ({ status, environment, number, size, ...filter }) => call("admin_refunds", { p_status: status || null, p_environment: environment || null, ...dates(filter), ...range(number, size) });

export const decideCancellation = (id, approve, reason) => call("decide_cancellation", { p_request_id: id, p_approve: approve, p_reason: reason });
// Records a decision. Nothing here sends money.
export const reviewRefund = (id, from, to, reason, amount) =>
  call("review_refund", { p_case_id: id, p_from: from, p_to: to, p_reason: reason || null, p_amount: amount ?? null });

// Money. Only the super admin and admins with that right get an answer.
// by: "verified" makes the days mean the day of the confirmation instead of the start
export const getTransactions = ({ status, environment, by, number, size, ...filter }) => call("admin_payments", { p_state: status || null, p_environment: environment || null, p_by: by === "verified" ? by : "started", ...dates(filter), ...range(number, size) });
export const getTransaction = (id) => call("admin_payment", { p_id: id });
export const getIssues = ({ status, kind, environment, from, to, number, size }) =>
  call("admin_issues", { p_status: status || null, p_kind: kind || null, p_environment: environment || null, p_from: from || null, p_to: to || null, ...range(number, size) });
export const getFinance = ({ environment, from, to }) => call("admin_financial_summary", { p_environment: environment || null, p_from: from || null, p_to: to || null });
export const getLedgerDays = ({ environment, from, to }) => call("admin_ledger_days", { p_environment: environment, p_from: from || null, p_to: to || null });
// action: "accept", "refund" or "dismiss"
export const decidePayment = (id, action, reason) => call("decide_held_payment", { p_payment_id: id, p_action: action, p_reason: reason });
export const openRefund = (paymentId, reason) => call("open_refund", { p_payment_id: paymentId, p_reason: reason });
// action: "found" (with the gateway's reference) or "not_sent"
export const resolveRefund = (caseId, action, reference, reason) =>
  call("resolve_unclear_refund", { p_case_id: caseId, p_action: action, p_provider_ref: reference || null, p_reason: reason });
export const resolveIssue = (id, reason) => call("resolve_issue", { p_issue_id: id, p_reason: reason });
// A refund that was sent in the gateway's merchant panel, and the proof that it is finished
export const recordManualRefund = (caseId, reference, reason) => call("record_manual_refund", { p_case_id: caseId, p_provider_ref: reference || null, p_reason: reason });
export const confirmRefundByHand = (caseId, evidence) => call("confirm_refund_by_hand", { p_case_id: caseId, p_evidence: evidence });
// action: "remind" or "not_held"
export const resolveOverdue = (id, action, reason) => call("resolve_overdue", { p_booking_id: id, p_action: action, p_reason: reason });

// Messages from the contact form
export const getContacts = ({ status, search, number, size }) => call("admin_contacts", { p_status: status || null, p_search: search || null, ...range(number, size) });
export const getContact = (id) => call("admin_contact", { p_id: id });
export const setContactStatus = (id, from, to) => call("set_contact_status", { p_id: id, p_from: from, p_to: to });
export const retryContactMail = (id) => call("retry_contact_mail", { p_id: id });

// The chat of a booking after a partial refund. refund: the newest partial refund on screen; last: the decision on screen, or null
export const getChatDecisions = ({ status, search, number, size }) => call("admin_chat_decisions", { p_status: status, p_search: search || null, ...range(number, size) });
export const decideChat = ({ bookingId, refund, last }, decision, reason) => call("decide_chat", { p_booking_id: bookingId, p_refund_case_id: refund, p_decision: decision, p_reason: reason, p_last: last });

// Requests to delete an account: decisions only. Nothing here deletes anything.
export const getDeletions = ({ status, number, size }) => call("admin_deletions", { p_status: status, ...range(number, size) });
export const reviewDeletion = ({ id, version }, to, reason) => call("review_deletion", { p_id: id, p_version: version, p_to: to, p_reason: reason || null });
