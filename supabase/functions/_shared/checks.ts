// One round of questions to the gateway about everything unfinished. The frequent job, the daily
// job and an admin's button all use it. Nothing is repaired, accepted or refunded here.
import { checkRefund } from "./refund.ts";
import { type Deps, settle } from "./settle.ts";

const BUDGET = 50_000; // no new item after this, well inside the time a function may run
const SIDE_BY_SIDE = 4;

export async function askAbout(deps: Deps, source: string, limit = 50) {
  const { config, db } = deps, until = Date.now() + BUDGET, found = { checked: 0, changed: 0, failed: 0, left: 0 };
  // The database hands each item out once: a second run at the same time gets others, and what a
  // broken-off run had taken is due again after a while.
  const list = await db.rpc("payments_to_check", { p_environment: config.mode, p_store_ref: config.storeRef, p_limit: limit });
  const payments = list.payments.map((tranId: string) => async () => !["pending", "unclear", "duplicate"].includes((await settle(deps, { tranId, source, again: true })).result));
  const refunds = list.refunds.map((refund: any) => async () => ["refunded", "review"].includes(await checkRefund(deps, refund)));
  // In turns, so that many payments cannot keep the refunds waiting, nor the other way round.
  const work: (() => Promise<boolean>)[] = [];
  for (let i = 0; i < Math.max(payments.length, refunds.length); i++) work.push(...[refunds[i], payments[i]].filter(Boolean));
  await Promise.all(Array.from({ length: SIDE_BY_SIDE }, async () => {
    while (work.length && Date.now() < until) {
      const item = work.shift()!;
      found.checked++;
      try { if (await item()) found.changed++; } catch { found.failed++; } // one bad item does not stop the rest
    }
  }));
  return { ...found, left: work.length };
}
