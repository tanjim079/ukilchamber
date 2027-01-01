import { GatewayError, type RefundFacts, type RefundOrder } from "./gateway.ts";
import type { Deps } from "./settle.ts";

// An answer that is about another refund, or does not say about which, is not a fault of the line:
// asking again will not help, so a person gets it.
const NOT_OURS = ["other_refund", "refund_identity_missing"];

// Asks how a refund ended. Only this answer can complete it by itself, and the database holds it
// against its own records once more.
export async function checkRefund({ db, gateway, log, requestId }: Deps, { provider_ref, ...order }: RefundOrder & { provider_ref: string }): Promise<string> {
  let answer: { result: string; code: string; facts?: RefundFacts };
  try { answer = await gateway.refundStatus(provider_ref, order); } catch (err) {
    if (!(err instanceof GatewayError)) throw err;
    answer = { result: NOT_OURS.includes(err.code) ? "review" : "unknown", code: err.code };
  }
  const result = await db.rpc("finish_refund", { p_refund_trans_id: order.refund_trans_id, p_result: answer.result, p_provider_ref: provider_ref, p_code: answer.code, p_request_id: requestId, p_facts: answer.facts || null });
  log("refund_checked", { refund_trans_id: order.refund_trans_id, result, code: answer.code });
  return result;
}
