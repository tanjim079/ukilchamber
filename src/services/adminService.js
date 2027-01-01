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
export const getRefunds = ({ status, number, size, ...filter }) => call("admin_refunds", { p_status: status || null, ...dates(filter), ...range(number, size) });

export const decideCancellation = (id, approve, reason) => call("decide_cancellation", { p_request_id: id, p_approve: approve, p_reason: reason });
// Records a decision. Nothing here sends money.
export const reviewRefund = (id, from, to, reason, amount) =>
  call("review_refund", { p_case_id: id, p_from: from, p_to: to, p_reason: reason || null, p_amount: amount ?? null });
// action: "remind" or "not_held"
export const resolveOverdue = (id, action, reason) => call("resolve_overdue", { p_booking_id: id, p_action: action, p_reason: reason });
