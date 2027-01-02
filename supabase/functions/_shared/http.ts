import { ConfigError, readConfig, sha256, type Config, type Env } from "./config.ts";
import { DbError, makeDb } from "./db.ts";
import { makeGateway } from "./gateway.ts";
import { makeLog } from "./log.ts";
import type { Deps } from "./settle.ts";

export type World = { env: Env; fetch: typeof fetch; write: (line: string) => void };
export const world = (): World => ({ env: (n) => (globalThis as any).Deno.env.get(n), fetch: (...a) => fetch(...a), write: (line) => console.log(line) });

// A refusal with a short code for the page to put into words
export class Refusal extends Error {
  code: string; status: number; more: Record<string, unknown>;
  constructor(code: string, status = 400, more: Record<string, unknown> = {}) { super(code); this.code = code; this.status = status; this.more = more; }
}

const cors = (config: Config | null) => ({
  ...(config ? { "Access-Control-Allow-Origin": config.frontendUrl } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST", Vary: "Origin", "Cache-Control": "no-store",
});
export const json = (config: Config | null, status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(config), "Content-Type": "application/json" } });

export async function readBody(req: Request, max = 65_536) {
  const body = await req.text();
  if (body.length > max) throw new Refusal("bad_request", 413);
  return body;
}
export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
export const isReference = (v: unknown): v is string => typeof v === "string" && /^[\w.-]{6,100}$/.test(v);

const SIGN_IN = ["login_required", "client_required", "not_a_finance_admin", "not_an_admin", "own_booking", "second_admin_needed"];

// Settings, database, gateway and log for one request, and one place that turns failures into answers.
export const serve = (name: string, work: (req: Request, deps: Deps, w: World) => Promise<Response>, settings = readConfig) => (w: World) => async (req: Request) => {
  const requestId = crypto.randomUUID(), log = makeLog(name, requestId, w.write);
  let config: Config | null = null;
  try {
    config = await settings(w.env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(config) });
    if (req.method !== "POST") throw new Refusal("bad_request", 405);
    return await work(req, { config, db: makeDb(config, w.fetch), gateway: makeGateway(config, w.fetch), log, requestId }, w);
  } catch (err) {
    if (err instanceof ConfigError) { log("not_configured", { code: err.message }); return json(config, 503, { error: settings === readConfig ? "payment_unavailable" : "server_error", request_id: requestId }); }
    const code = err instanceof Refusal || err instanceof DbError ? err.code : "server_error";
    const status = err instanceof Refusal ? err.status : code === "server_error" ? 503 : code === "payment_unavailable" ? 503 : SIGN_IN.includes(code) ? 403 : 409;
    log("refused", { code });
    return json(config, status, { error: code, request_id: requestId, ...(err instanceof Refusal ? err.more : {}) });
  }
};

// The person behind a request of our own pages, and its JSON body
export async function person(req: Request, { db }: Deps) {
  const id = await db.userId((req.headers.get("authorization") || "").replace(/^Bearer /i, ""));
  if (!id) throw new Refusal("login_required", 401);
  let body: any;
  try { body = JSON.parse(await readBody(req, 4096)); } catch (err) { throw err instanceof Refusal ? err : new Refusal("bad_request"); }
  return { id, body: body && typeof body === "object" ? body : {} };
}

// For jobs, which a schedule calls with a secret instead of a person's token. Hashes have equal
// lengths, so the comparison tells nothing about the secret.
export async function requireJob(req: Request, secret = "") {
  const [a, b] = await Promise.all([sha256(secret), sha256(req.headers.get("x-reconcile-secret") || req.headers.get("x-job-secret") || "")]);
  let different = 0;
  for (let i = 0; i < a.length; i++) different |= a.charCodeAt(i) ^ b.charCodeAt(i);
  if (secret.length < 32 || different) throw new Refusal("login_required", 401);
}
