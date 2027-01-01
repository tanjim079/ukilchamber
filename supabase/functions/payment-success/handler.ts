// The browser coming back from the payment page: paid, failed or cancelled. What it brings along is
// a claim. The answer in the address is for the first sentence on the page only; the booking shows
// what the database knows.
import { isReference, readBody, serve } from "../_shared/http.ts";
import { claimOf, settle } from "../_shared/settle.ts";

const WORD: Record<string, string> = {
  applied: "success", duplicate: "success", failed: "failed", cancelled: "cancelled", pending: "pending", unclear: "pending",
  risk_review: "review", quarantined: "review", risk_rejected: "review", booking_closed: "review", already_paid: "review", amount_mismatch: "review",
};

export const handler = serve("payment-success", async (req, deps) => {
  const { config, db, log } = deps;
  const back = (word: string, id?: string) => {
    const url = new URL("/profile", config.frontendUrl);
    url.searchParams.set("payment", word);
    if (id) url.searchParams.set("booking_id", id);
    return new Response(null, { status: 303, headers: { Location: url.href, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  };
  try {
    const form = new URLSearchParams(await readBody(req)), tranId = form.get("tran_id"), valId = form.get("val_id");
    if (!isReference(tranId)) return back("error");
    if (!(await db.rpc("allow_request", { p_key: `return ${tranId}`, p_max: 30 }))) return back("pending");
    const claimed = claimOf(form.get("status"));
    const { result, bookingId } = await settle(deps, { tranId, valId: isReference(valId) ? valId : undefined, claimed, source: "return" });
    // Where the person comes from, not what became of the money: the booking keeps saying that the
    // result is open until the gateway itself has one.
    if (result === "pending" && (claimed === "failed" || claimed === "cancelled")) return back(claimed, bookingId);
    return back(WORD[result] || "error", bookingId);
  } catch (err) { // the person gets a page in any case; the notification and the daily job ask again
    log("return_failed", { code: (err as { code?: string }).code || "server_error" });
    return back("pending");
  }
});
