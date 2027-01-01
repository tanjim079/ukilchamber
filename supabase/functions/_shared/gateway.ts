// Everything that knows how SSLCommerz speaks (API v4). It decides nothing about bookings.
// The gateway wants the shop's password in the address of some requests, so an address and the
// text of a network error are never logged or passed on: callers only see a short code.
import type { Config } from "./config.ts";

// uncertain: the request may or may not have had an effect
export class GatewayError extends Error {
  code: string; uncertain: boolean;
  constructor(code: string, uncertain: boolean) { super(code); this.code = code; this.uncertain = uncertain; }
}

export type Facts = {
  status: "success" | "failed" | "cancelled" | "pending" | "none"; tran_id?: string; amount?: string; currency?: string; original_amount?: string; original_currency?: string;
  val_id?: string; bank_tran_id?: string; risk_level?: string; method?: string; store_amount?: string; paid_at?: string;
};
export type Customer = { name: string; email: string; phone: string; address: string; city: string; postcode: string };
export type Gateway = {
  openSession: (p: { tran_id: string; amount: string; currency: string; ref: string; customer: Customer }) => Promise<{ url: string; sessionKey: string }>;
  validate: (valId: string) => Promise<Facts | null>;
  // paid: every successful payment of this visit, not only the first
  query: (tranId: string) => Promise<Facts & { paid?: Facts[] }>;
  refund: (p: RefundOrder & { remarks: string }) => Promise<{ result: "processing" | "failed"; ref?: string; code: string }>;
  refundStatus: (ref: string, of: RefundOrder) => Promise<{ result: "refunded" | "processing" | "review"; code: string; facts: RefundFacts }>;
};
// What we know about a refund from our own records. Every answer is held against it.
export type RefundOrder = { bank_tran_id: string; tran_id: string; refund_trans_id: string; amount: string };
export type RefundFacts = { refund_ref_id?: string; bank_tran_id?: string; tran_id?: string };

const TIMEOUT = 10_000;
const text = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : String(v));
const REFUSED = ["INVALID_REQUEST", "FAILED", "INACTIVE"]; // the three documented words for "not accepted"
const STATUS: Record<string, Facts["status"]> = { VALID: "success", VALIDATED: "success", FAILED: "failed", CANCELLED: "cancelled", PENDING: "pending", UNATTEMPTED: "pending", EXPIRED: "pending" };

// "200.5" and "200.50" are the same amount; anything that is not an amount equals nothing.
const cents = (v: unknown) => { const m = /^(\d{1,12})(?:\.(\d{1,2})0*)?$/.exec(String(v).trim()); return m ? `${BigInt(m[1])}.${(m[2] || "").padEnd(2, "0")}` : NaN; };

export function makeGateway(config: Config, fetcher: typeof fetch): Gateway {
  const ask = async (path: string, init: RequestInit, tries: number): Promise<any> => {
    for (let n = 1; ; n++) {
      try {
        // redirect: the password must not follow a redirect to another place
        const res = await fetcher(config.gatewayUrl + path, { ...init, redirect: "error", signal: AbortSignal.timeout(TIMEOUT) });
        if (!res.ok) { await res.body?.cancel(); throw new GatewayError(`http_${res.status}`, true); }
        let body;
        try { body = await res.json(); } catch { throw new GatewayError("unreadable_answer", true); }
        if (!body || typeof body !== "object") throw new GatewayError("unreadable_answer", true);
        return body;
      } catch (err) {
        const known = err instanceof GatewayError ? err : new GatewayError((err as Error)?.name === "TimeoutError" ? "timeout" : "network", true);
        if (n >= tries) throw known;
        await new Promise((r) => setTimeout(r, 300 * n));
      }
    }
  };
  const login = { store_id: config.storeId, store_passwd: config.storePassword, v: "1", format: "json" };
  const get = (file: string, params: Record<string, string>, tries = 2) => ask(`/validator/api/${file}?${new URLSearchParams({ ...params, ...login })}`, { method: "GET" }, tries);
  const QUERY = "merchantTransIDvalidationAPI.php";

  // DONE means that the request was understood; anything else that the shop was refused.
  const connected = (body: any) => {
    if (body.APIConnect !== undefined && body.APIConnect !== "DONE") throw new GatewayError(`refused_${String(body.APIConnect).toLowerCase()}`, false);
  };
  const facts = (e: any): Facts => {
    const status = STATUS[String(e.status).toUpperCase()];
    if (!status) throw new GatewayError("unknown_status", true);
    if (e.store_id !== undefined && e.store_id !== config.storeId) throw new GatewayError("other_shop", true);
    return {
      status, tran_id: text(e.tran_id), amount: text(e.amount), currency: text(e.currency), original_amount: text(e.currency_amount), original_currency: text(e.currency_type),
      val_id: text(e.val_id), bank_tran_id: text(e.bank_tran_id), risk_level: text(e.risk_level), method: text(e.card_type)?.slice(0, 60), store_amount: text(e.store_amount), paid_at: text(e.tran_date),
    };
  };
  // For which refund an answer is. Names differ: trans_id when a refund is requested, tran_id when
  // it is asked about. Both answers name these three fields in the documentation. Amount, currency,
  // shop and our own refund number are not among them, so they are compared only if they are there.
  const refundFacts = (body: any): RefundFacts => ({ refund_ref_id: text(body.refund_ref_id), bank_tran_id: text(body.bank_tran_id), tran_id: text(body.tran_id ?? body.trans_id) });
  const otherRefund = (body: any, of: RefundOrder) => {
    const f = refundFacts(body), differs = (given: unknown, ours: string) => text(given) !== undefined && String(given) !== ours;
    return differs(f.bank_tran_id, of.bank_tran_id) || differs(f.tran_id, of.tran_id) || differs(body.refund_trans_id, of.refund_trans_id) || differs(body.store_id, config.storeId) ||
      differs(body.currency, "BDT") || (text(body.refund_amount) !== undefined && cents(body.refund_amount) !== cents(of.amount));
  };
  const pageAllowed = (value: unknown) => {
    let url;
    try { url = new URL(String(value)); } catch { return null; }
    if (config.mode === "mock") return url.origin === config.gatewayUrl || url.hostname === "127.0.0.1" ? url.href : null;
    if (url.protocol !== "https:" || url.username || url.port || !url.hostname.endsWith(".sslcommerz.com")) return null;
    return config.mode === "live" && url.hostname.startsWith("sandbox") ? null : url.href;
  };

  return {
    async openSession({ tran_id, amount, currency, ref, customer }) {
      const back = `${config.callbackUrl}/functions/v1/payment-success`;
      const form = new URLSearchParams({
        store_id: config.storeId, store_passwd: config.storePassword, tran_id, total_amount: amount, currency,
        success_url: back, fail_url: back, cancel_url: back, ipn_url: `${config.callbackUrl}/functions/v1/payment-ipn`,
        cus_name: customer.name.slice(0, 50), cus_email: customer.email.slice(0, 50), cus_phone: customer.phone.slice(0, 20), cus_add1: customer.address.slice(0, 50), cus_city: customer.city.slice(0, 50),
        cus_postcode: customer.postcode, cus_country: "Bangladesh",
        shipping_method: "NO", num_of_item: "1", product_name: `Legal consultation ${ref}`, product_category: "Service", product_profile: "general",
      });
      // One try only: a second one could open a second page for the same attempt.
      const body = await ask("/gwprocess/v4/api.php", { method: "POST", body: form }, 1);
      if (String(body.status).toUpperCase() !== "SUCCESS") throw new GatewayError("session_refused", false);
      const url = pageAllowed(body.GatewayPageURL);
      if (!url) throw new GatewayError("page_address_refused", false);
      return { url, sessionKey: String(body.sessionkey || "").slice(0, 100) };
    },

    // Null: the gateway does not know this validation id.
    async validate(valId) {
      const body = await get("validationserverAPI.php", { val_id: valId });
      if (String(body.status).toUpperCase() === "INVALID_TRANSACTION") return null;
      connected(body);
      const found = facts(body);
      if (found.val_id && found.val_id !== valId) throw new GatewayError("other_validation", true);
      return found;
    },

    async query(tranId) {
      const body = await get(QUERY, { tran_id: tranId });
      connected(body);
      const list: Facts[] = (Array.isArray(body.element) ? body.element : []).map(facts).filter((f: Facts) => f.tran_id === tranId);
      if (!list.length) {
        if (Number(body.no_of_trans_found) !== 0) throw new GatewayError("unreadable_answer", true);
        return { status: "none" };
      }
      const paid = list.filter((f) => f.status === "success");
      const best = paid[0] || list.find((f) => f.status === "pending") || list[0];
      // The same payment may be listed twice; payments differ when either reference differs.
      return { ...best, paid: paid.filter((f, i) => paid.findIndex((g) => g.val_id === f.val_id && g.bank_tran_id === f.bank_tran_id) === i) };
    },

    // One try only, and "success" means that the request was taken, not that money has moved.
    async refund({ remarks, ...order }) {
      const { bank_tran_id, amount, refund_trans_id } = order;
      const body = await get(QUERY, { bank_tran_id, refund_amount: amount, refund_remarks: remarks, refe_id: refund_trans_id, refund_trans_id }, 1);
      if (REFUSED.includes(body.APIConnect)) return { result: "failed", code: `refused_${body.APIConnect.toLowerCase()}` };
      if (body.APIConnect !== "DONE") throw new GatewayError("unreadable_answer", true);
      if (otherRefund(body, order)) throw new GatewayError("other_refund", true); // neither a yes nor a no for ours
      const status = String(body.status).toLowerCase(), ref = text(body.refund_ref_id);
      if (status === "failed") return { result: "failed", code: "refund_refused" };
      if (["success", "processing"].includes(status) && ref) return { result: "processing", ref, code: status };
      throw new GatewayError("unknown_refund_answer", true);
    },

    // "refunded" alone completes nothing: the answer must name this refund, this payment and its
    // bank transaction. The documentation describes "cancelled" with the same words as "refunded"
    // ("has been proceeded successfully"), so it proves neither and a person looks at it.
    async refundStatus(ref, of) {
      const body = await get(QUERY, { refund_ref_id: ref });
      if (REFUSED.includes(body.APIConnect)) throw new GatewayError(`refused_${body.APIConnect.toLowerCase()}`, true); // about the question, not about the money
      if (body.APIConnect !== "DONE") throw new GatewayError("unreadable_answer", true);
      const f = refundFacts(body), status = String(body.status).toLowerCase();
      if ((f.refund_ref_id && f.refund_ref_id !== ref) || otherRefund(body, of)) throw new GatewayError("other_refund", true);
      if (status === "processing") return { result: "processing", code: status, facts: f };
      if (status === "cancelled") return { result: "review", code: status, facts: f };
      if (status === "refunded") {
        if (!f.refund_ref_id || !f.bank_tran_id || !f.tran_id) throw new GatewayError("refund_identity_missing", true);
        return { result: "refunded", code: status, facts: f };
      }
      throw new GatewayError("unknown_status", true);
    },
  };
}
