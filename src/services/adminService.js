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
