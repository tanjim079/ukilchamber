// The one way a payment becomes known, for the browser's return, the notification (IPN), the
// daily job and an admin alike: ask the gateway, then let the database decide.
import type { Config } from "./config.ts";
import type { Db } from "./db.ts";
import { type Facts, type Gateway, GatewayError } from "./gateway.ts";
import type { Log } from "./log.ts";

export type Claim = "success" | "failed" | "cancelled" | null;
export type Deps = { config: Config; db: Db; gateway: Gateway; log: Log; requestId: string };

// What the sender says happened. It only decides what to ask and which words to show.
export const claimOf = (status: unknown): Claim => {
  const s = String(status || "").toUpperCase();
  return s === "VALID" || s === "VALIDATED" ? "success" : s === "FAILED" ? "failed" : s === "CANCELLED" ? "cancelled" : null;
};

const MOST = 5; // payments of one visit that are asked about in one go; the rest follows a minute later

export async function settle({ config, db, gateway, log, requestId }: Deps, { tranId, valId, claimed = null, source, again = false }: { tranId: string; valId?: string; claimed?: Claim; source: string; again?: boolean }) {
  const shop = { p_environment: config.mode, p_store_ref: config.storeRef };
  const attempt = await db.rpc("payment_attempt", { p_tran_id: tranId });
  const known: string[] = attempt?.val_ids || [];
  const done = (result: string) => { log("payment_checked", { tran_id: tranId, source, result }); return { result, bookingId: attempt?.booking_id as string | undefined }; };
  const record = (facts: Facts): Promise<string> => db.rpc("settle_payment", { p_tran_id: tranId, ...shop, p_source: source, p_claimed: claimed, p_facts: facts, p_request_id: requestId });
  const unclear = (code: string) => {
    log("gateway_unclear", { tran_id: tranId, source, code });
    return attempt ? db.rpc("payment_unclear", { p_tran_id: tranId, p_source: source, p_claimed: claimed, p_code: code, p_request_id: requestId }) : null;
  };

  if (attempt && (attempt.environment !== config.mode || attempt.store_ref !== config.storeRef)) return done("other_environment");
  // A repeated message about a payment we have costs no question to the gateway. A validation id
  // we have never seen may be another payment on the same visit, so that one is asked about.
  const settled = attempt?.outcome && (attempt.outcome === "applied" ? "duplicate" : attempt.outcome);
  if (settled && !again && (!valId || known.includes(valId))) return done(settled);
  // Not ours, and nothing to ask about
  if (!attempt && (!valId || !(await db.rpc("allow_request", { p_key: "unknown payment", p_max: 100 })))) return done("unknown");

  const results: string[] = [];
  try {
    const named = valId && !known.includes(valId) ? await gateway.validate(valId) : null;
    // A validation id of another transaction proves nothing about this one.
    if (named?.tran_id === tranId) return done(await record(named));
    if (!attempt) return done("unknown");
    if (settled && !again) return done(settled);

    const found = await gateway.query(tranId), { paid = [], ...facts } = found;
    const fresh = paid.filter((f) => !f.val_id || !known.includes(f.val_id));
    if (!fresh.length) { // nothing new; the database still notices if the references no longer match
      for (const f of paid.length ? paid.slice(0, MOST) : [facts]) results.push(await record(f));
      return done(results[0]);
    }
    // The database says whose turn it is. Taking the first few of the list each time would let a few
    // that never get confirmed hide a good one behind them for ever.
    let open = fresh.some((f) => !f.val_id) ? "not_confirmed" : "", broken = 0, since: string | null = null, waiting = 0;
    for (let n = 0; n < MOST && broken < 2; n++) { // after two broken answers the gateway itself is in trouble
      const turn: { at: string; validate: string | null; waiting: number } = await db.rpc("next_entry", { p_tran_id: tranId, p_entries: n ? null : fresh, p_since: since });
      waiting = turn.waiting; since ??= turn.at;
      if (!turn.validate) break;
      try {
        const confirmed = await gateway.validate(turn.validate);
        if (confirmed?.status === "success") results.push(await record(confirmed));
        else open = "not_confirmed";
      } catch (err) {
        if (!(err instanceof GatewayError)) throw err;
        open = err.code; broken++;
      }
    }
    if (waiting) open = "more_payments";
    if (open) throw new GatewayError(open, true); // what was confirmed is stored; the rest is asked about again
  } catch (err) {
    if (!(err instanceof GatewayError)) throw err; // the database: the sender must try again
    await unclear(err.code);
    if (!results.length) return done("unclear");
  }
  return done(results.includes("applied") ? "applied" : results[0]);
}
