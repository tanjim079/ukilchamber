// The database through its public API, with the service role. Nothing but fetch is needed.
import type { Config } from "./config.ts";

// code: one of our own short reasons ("booking_expired"), or "server_error" for everything else,
// so that no internal message of the database reaches a visitor.
export class DbError extends Error {
  code: string;
  constructor(code: string) { super(code); this.code = code; }
}

export type Db = { rpc: <T = any>(name: string, args?: Record<string, unknown>) => Promise<T>; userId: (token: string) => Promise<string | null> };

export function makeDb(config: Config, fetcher: typeof fetch): Db {
  const headers = { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json" };
  return {
    async rpc(name, args = {}) {
      let res, body;
      try {
        res = await fetcher(`${config.supabaseUrl}/rest/v1/rpc/${name}`, { method: "POST", headers, body: JSON.stringify(args), signal: AbortSignal.timeout(10_000) });
        const text = await res.text();
        body = text ? JSON.parse(text) : null;
      } catch { throw new DbError("server_error"); }
      if (!res.ok) throw new DbError(/^[a-z_]{3,40}$/.test(body?.message || "") ? body.message : "server_error");
      return body;
    },
    // Who a token belongs to, asked at the Auth server. The public key is no person's token.
    async userId(token) {
      const res = await fetcher(`${config.supabaseUrl}/auth/v1/user`, { headers: { apikey: config.serviceKey, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) { await res.body?.cancel(); return null; }
      const user = await res.json();
      return typeof user?.id === "string" ? user.id : null;
    },
  };
}
