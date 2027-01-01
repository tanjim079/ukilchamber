// One JSON line per event. Only the fields named here can be written, so a payload, an address
// with a password in it, a token or a customer's details cannot slip in.
const FIELDS = ["code", "result", "source", "tran_id", "refund_trans_id", "action", "checked", "changed", "failed", "left", "new_issues", "open_issues", "ms"];
export type Log = (event: string, fields?: Record<string, unknown>) => void;

export const makeLog = (fn: string, requestId: string, write: (line: string) => void): Log => (event, fields = {}) =>
  write(JSON.stringify({ fn, request_id: requestId, event, ...Object.fromEntries(FIELDS.filter((k) => fields[k] !== undefined).map((k) => [k, clean(fields[k])])) }));

const clean = (v: unknown) => (typeof v === "number" || typeof v === "boolean" ? v : String(v).replace(/[^\w.:-]/g, "_").slice(0, 80));
