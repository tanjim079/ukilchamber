// Two jobs, both called by a schedule with a secret:
//   pending  every few minutes: asks the gateway about payments and refunds that are due
//   daily    once a day: the same, then the database compares all its own records
// They find and report; they repair, accept and refund nothing.
import { askAbout } from "../_shared/checks.ts";
import { json, Refusal, requireJob, serve } from "../_shared/http.ts";

export const handler = serve("reconcile-payments", async (req, deps, { env }) => {
  const { config, db, log } = deps;
  await requireJob(req, env("RECONCILE_SECRET"));
  const kind = new URL(req.url).searchParams.get("job") || "daily";
  if (!["pending", "daily"].includes(kind)) throw new Refusal("bad_request");
  const since = await db.rpc("job_started", { p_kind: kind });
  const found = await askAbout(deps, kind);
  const issues = kind === "daily" ? await db.rpc("reconcile_payments", { p_since: since }) : {};
  await db.rpc("job_finished", { p_kind: kind, p_details: { ...found, ...issues } });
  log("reconciled", { action: kind, ...found, ...issues });
  return json(config, 200, { ...found, ...issues });
});
