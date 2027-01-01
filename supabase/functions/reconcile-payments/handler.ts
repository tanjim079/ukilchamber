// The daily check. It asks the gateway about everything unfinished, then lets the database compare
// its own records. It finds and reports; it repairs, accepts and refunds nothing.
import { sha256 } from "../_shared/config.ts";
import { json, Refusal, serve } from "../_shared/http.ts";
import { checkRefund } from "../_shared/refund.ts";
import { settle } from "../_shared/settle.ts";

const BUDGET = 50_000; // stay within the time a function may run

export const handler = serve("reconcile-payments", async (req, deps, { env }) => {
  const { config, db, log } = deps;
  const secret = env("RECONCILE_SECRET") || "", given = req.headers.get("x-reconcile-secret") || "";
  // Hashes have equal lengths, so the comparison tells nothing about the secret.
  const [a, b] = await Promise.all([sha256(secret), sha256(given)]);
  let different = 0;
  for (let i = 0; i < a.length; i++) different |= a.charCodeAt(i) ^ b.charCodeAt(i);
  if (secret.length < 32 || different) throw new Refusal("login_required", 401);

  const until = Date.now() + BUDGET, found = { checked: 0, changed: 0, failed: 0 };
  const list = await db.rpc("payments_to_check", { p_environment: config.mode, p_store_ref: config.storeRef, p_limit: 50 });
  const each = async (items: any[], work: (item: any) => Promise<boolean>) => {
    for (const item of items) {
      if (Date.now() > until) return;
      found.checked++;
      try { if (await work(item)) found.changed++; } catch { found.failed++; } // one bad item does not stop the rest
    }
  };
  await each(list.payments, async (tranId) => !["pending", "unclear", "duplicate"].includes((await settle(deps, { tranId, source: "daily" })).result));
  await each(list.refunds, async (refund) => ["refunded", "failed"].includes(await checkRefund(deps, refund)));
  const issues = await db.rpc("reconcile_payments");
  log("reconciled", { ...found, ...issues });
  return json(config, 200, { ...found, ...issues });
});
