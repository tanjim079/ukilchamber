// Opens the payment page for the client's own booking. The page sends the booking and nothing
// else: amount, currency, customer and reference come from the database.
import { GatewayError } from "../_shared/gateway.ts";
import { isUuid, json, person, Refusal, serve } from "../_shared/http.ts";
import { settle } from "../_shared/settle.ts";

const WAIT = 400, TURNS = 25;

export const handler = serve("initiate-payment", async (req, deps) => {
  const { config, db, gateway, log, requestId } = deps;
  const { id, body } = await person(req, deps);
  if (!isUuid(body.booking_id)) throw new Refusal("bad_request");
  const begin = async (checked: boolean) => {
    const next = await db.rpc("begin_payment", { p_booking_id: body.booking_id, p_client: id, p_environment: config.mode, p_store_ref: config.storeRef, p_request_id: requestId, p_checked: checked });
    if (next.action === "refused") throw new Refusal(next.code, next.code === "payment_unavailable" ? 503 : 409, next.missing ? { missing: next.missing } : {});
    return next;
  };

  let next = await begin(false);
  // A second click waits for the page that the first one is opening.
  for (let i = 0; next.action === "wait" && i < TURNS; i++) {
    await new Promise((r) => setTimeout(r, WAIT));
    next = await begin(false);
  }
  if (next.action === "check") { // an older page is still open: it may have been paid
    const { result } = await settle(deps, { tranId: next.tran_id, source: "start" });
    if (result === "unclear") throw new Refusal("payment_unclear", 503);
    if (["duplicate", "applied", "already_paid"].includes(result)) throw new Refusal("already_paid", 409);
    next = await begin(true);
  }
  if (next.action === "wait") throw new Refusal("payment_busy", 409);
  if (next.action === "open") return json(config, 200, { url: next.url });
  if (next.action !== "create") throw new Refusal("server_error", 503);

  try {
    const { url, sessionKey } = await gateway.openSession(next);
    if (!(await db.rpc("open_payment", { p_tran_id: next.tran_id, p_url: url, p_session_key: sessionKey }))) throw new Refusal("payment_busy", 409);
    log("payment_page_opened", { tran_id: next.tran_id });
    return json(config, 200, { url });
  } catch (err) {
    if (!(err instanceof GatewayError)) throw err;
    log("payment_page_failed", { tran_id: next.tran_id, code: err.code });
    await db.rpc("fail_payment_start", { p_tran_id: next.tran_id, p_code: err.code, p_uncertain: err.uncertain });
    throw new Refusal("no_payment_page", 502);
  }
});
