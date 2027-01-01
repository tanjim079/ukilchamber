import { GatewayError } from "./gateway.ts";
import type { Deps } from "./settle.ts";

// Asks how a refund ended. Only this answer can complete it.
export async function checkRefund({ db, gateway, log, requestId }: Deps, { refund_trans_id, provider_ref }: { refund_trans_id: string; provider_ref: string }) {
  let answer: { result: string; code: string };
  try { answer = await gateway.refundStatus(provider_ref); } catch (err) {
    if (!(err instanceof GatewayError)) throw err;
    answer = { result: "unknown", code: err.code };
  }
  await db.rpc("finish_refund", { p_refund_trans_id: refund_trans_id, p_result: answer.result, p_provider_ref: provider_ref, p_code: answer.code, p_request_id: requestId });
  log("refund_checked", { refund_trans_id, result: answer.result, code: answer.code });
  return answer.result;
}
