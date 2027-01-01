// The one way a payment becomes known, for the browser's return, the notification (IPN), the
// daily job and an admin alike: ask the gateway, then let the database decide.
import type { Config } from "./config.ts";
import type { Db } from "./db.ts";
import { type Gateway, GatewayError } from "./gateway.ts";
import type { Log } from "./log.ts";

export type Claim = "success" | "failed" | "cancelled" | null;
export type Deps = { config: Config; db: Db; gateway: Gateway; log: Log; requestId: string };

// What the sender says happened. It only decides what to ask and which words to show.
export const claimOf = (status: unknown): Claim => {
  const s = String(status || "").toUpperCase();
  return s === "VALID" || s === "VALIDATED" ? "success" : s === "FAILED" ? "failed" : s === "CANCELLED" ? "cancelled" : null;
};

export async function settle({ config, db, gateway, log, requestId }: Deps, { tranId, valId, claimed = null, source, again = false }: { tranId: string; valId?: string; claimed?: Claim; source: string; again?: boolean }) {
  const shop = { p_environment: config.mode, p_store_ref: config.storeRef };
  const attempt = await db.rpc("payment_attempt", { p_tran_id: tranId });
  const done = (result: string) => { log("payment_checked", { tran_id: tranId, source, result }); return { result, bookingId: attempt?.booking_id as string | undefined }; };

  if (attempt && (attempt.environment !== config.mode || attempt.store_ref !== config.storeRef)) return done("other_environment");
  // A repeated message about finished business costs no question to the gateway.
  if (attempt?.outcome && !again) return done(attempt.outcome === "applied" ? "duplicate" : attempt.outcome);
  // Not ours, and nothing to ask about
  if (!attempt && (!valId || !(await db.rpc("allow_request", { p_key: "unknown payment", p_max: 100 })))) return done("unknown");

  try {
    let facts = valId ? await gateway.validate(valId) : null;
    // A validation id of another transaction proves nothing about this one.
    if (!facts || facts.tran_id !== tranId) {
      if (!attempt) return done("unknown");
      const found = await gateway.query(tranId);
      facts = found;
      if (found.status === "success") {
        if (found.several) log("several_payments_in_one_session", { tran_id: tranId });
        const confirmed = found.val_id ? await gateway.validate(found.val_id) : null;
        if (confirmed?.status !== "success") throw new GatewayError("not_confirmed", true);
        facts = confirmed;
      }
    }
    return done(await db.rpc("settle_payment", { p_tran_id: tranId, ...shop, p_source: source, p_claimed: claimed, p_facts: facts, p_request_id: requestId }));
  } catch (err) {
    if (!(err instanceof GatewayError)) throw err; // the database: the sender must try again
    log("gateway_unclear", { tran_id: tranId, source, code: err.code });
    if (attempt) await db.rpc("payment_unclear", { p_tran_id: tranId, p_source: source, p_claimed: claimed, p_code: err.code, p_request_id: requestId });
    return done("unclear");
  }
}
