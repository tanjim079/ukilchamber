import { supabase } from "./supabaseClient";

// Amount, customer and reference come from the database; the page names the booking only.
// The login of the person goes along by itself. A refusal is thrown with the server's reason
// (error.message) and, for customer_incomplete, the names of the missing details (error.missing).
async function ask(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data;
  const answer = await error.context?.json?.().catch(() => null);
  throw Object.assign(new Error(typeof answer?.error === "string" ? answer.error : "no_answer"), { missing: answer?.missing });
}

export async function initiatePayment(bookingId) {
  const data = await ask("initiate-payment", { booking_id: bookingId });
  if (!data?.url) throw new Error("no_payment_page");
  return data.url;
}

// { result }: what the gateway answered and the database made of it
export const checkPayment = (tranId) => ask("payment-admin", { action: "check_payment", tran_id: tranId });
// Asks the gateway about everything that is due, like the scheduled job
export const checkDue = () => ask("payment-admin", { action: "check_due" });
export const sendRefund = (caseId) => ask("payment-admin", { action: "send_refund", case_id: caseId });
export const checkRefund = (caseId) => ask("payment-admin", { action: "check_refund", case_id: caseId });
