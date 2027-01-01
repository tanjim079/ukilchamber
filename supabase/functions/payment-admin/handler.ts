// What an admin does that needs the gateway. The database decides who may, and how much.
import { askAbout } from "../_shared/checks.ts";
import { GatewayError } from "../_shared/gateway.ts";
import { isReference, isUuid, json, person, Refusal, serve } from "../_shared/http.ts";
import { checkRefund } from "../_shared/refund.ts";
import { settle } from "../_shared/settle.ts";

export const handler = serve("payment-admin", async (req, deps) => {
  const { config, db, gateway, log, requestId } = deps;
  const { id, body } = await person(req, deps);
  await db.rpc("require_money_admin", { p_user: id });

  if (body.action === "check_payment" && isReference(body.tran_id)) {
    const { result } = await settle(deps, { tranId: body.tran_id, source: "admin", again: true });
    return json(config, 200, { result });
  }
  // The same round as the frequent job, by hand
  if (body.action === "check_due") {
    if (!(await db.rpc("allow_request", { p_key: "check by hand", p_max: 20 }))) throw new Refusal("too_many_checks", 429);
    const since = await db.rpc("job_started", { p_kind: "by_hand" });
    const found = await askAbout(deps, "admin", 25), issues = await db.rpc("reconcile_payments", { p_since: since });
    await db.rpc("job_finished", { p_kind: "by_hand", p_details: { ...found, ...issues } });
    return json(config, 200, { ...found, ...issues });
  }
  if (!isUuid(body.case_id)) throw new Refusal("bad_request");

  if (body.action === "check_refund") {
    const open = await db.rpc("refund_to_check", { p_case_id: body.case_id, p_admin: id });
    if (!open) throw new Refusal("step_not_allowed", 409);
    if (!open.provider_ref) throw new Refusal("reference_missing", 409); // nothing to ask with: see resolve_unclear_refund
    if (open.environment !== config.mode || open.store_ref !== config.storeRef) throw new Refusal("refunds_disabled", 409);
    return json(config, 200, { result: await checkRefund(deps, open) });
  }

  if (body.action === "send_refund") {
    const order = await db.rpc("begin_refund", { p_case_id: body.case_id, p_admin: id, p_environment: config.mode, p_store_ref: config.storeRef, p_request_id: requestId });
    let answer: { result: string; ref?: string; code: string };
    try { answer = await gateway.refund(order); } catch (err) {
      if (!(err instanceof GatewayError)) throw err;
      answer = { result: "unknown", code: err.code }; // it may have worked, so it is never sent again by itself
    }
    const result = await db.rpc("finish_refund", { p_refund_trans_id: order.refund_trans_id, p_result: answer.result, p_provider_ref: answer.ref || null, p_code: answer.code, p_request_id: requestId });
    log("refund_sent", { refund_trans_id: order.refund_trans_id, result, code: answer.code });
    return json(config, 200, { result });
  }
  throw new Refusal("bad_request");
});
