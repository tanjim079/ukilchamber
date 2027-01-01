// The gateway's own notification (IPN). It is a hint to go and ask, never proof. An answer other
// than 200 says "not stored yet".
import { isReference, readBody, Refusal, serve } from "../_shared/http.ts";
import { claimOf, settle } from "../_shared/settle.ts";

export const handler = serve("payment-ipn", async (req, deps) => {
  const form = new URLSearchParams(await readBody(req)), tranId = form.get("tran_id"), valId = form.get("val_id");
  if (!isReference(tranId)) throw new Refusal("bad_request");
  if (!(await deps.db.rpc("allow_request", { p_key: `ipn ${tranId}`, p_max: 60 }))) throw new Refusal("too_many_requests", 429);
  const { result } = await settle(deps, { tranId, valId: isReference(valId) ? valId : undefined, claimed: claimOf(form.get("status")), source: "ipn" });
  if (result === "unclear") throw new Refusal("try_again", 503);
  return new Response("OK", { status: 200, headers: { "Cache-Control": "no-store" } });
});
