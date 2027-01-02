// Takes waiting emails from the database and gives them to the mail provider. Called by a schedule
// or by hand, with a secret. Several runs at once share the work; a run that dies leaves its emails
// to the next one, with the same keys.
import { readSite } from "../_shared/config.ts";
import { json, requireJob, serve } from "../_shared/http.ts";
import { contactMail, makeMailer } from "../_shared/mail.ts";

const BUDGET = 40_000;

export const handler = serve("send-mail", async (req, { config, db, log }, w) => {
  await requireJob(req, w.env("MAIL_JOB_SECRET"));
  const mailer = makeMailer(w.env, w.fetch), found = { checked: 0, changed: 0, failed: 0 };
  if (!mailer) { log("mail_off"); return json(config, 200, { ...found, off: true }); }
  for (const until = Date.now() + BUDGET; Date.now() < until; ) {
    const [mail] = await db.rpc("claim_mail", { p_provider: mailer.name, p_limit: 1 }); // one at a time, so that a lease always covers one email
    if (!mail) break;
    found.checked++;
    const answer = await mailer.send({ key: mail.id, to: mail.to, ...contactMail(mail.ref, config.frontendUrl) });
    const status = await db.rpc("finish_mail", { p_id: mail.id, p_attempt: mail.attempt, p_result: answer.result, p_provider_id: "id" in answer ? answer.id : null, p_error: "code" in answer ? answer.code : null });
    if (status === "accepted") found.changed++; else found.failed++;
  }
  log("mail_sent", found);
  return json(config, 200, found);
}, readSite);
