// Looks at a file that somebody has just uploaded for a chat, before it can be sent. The database
// decides who may (chat_file_rules); this decides what the file is. Needs nothing of the payment
// settings, so a payment that is not set up does not stop the chats.
import { readSite } from "../_shared/config.ts";
import { DbError } from "../_shared/db.ts";
import { checkFile } from "../_shared/fileCheck.ts";
import { isUuid, json, person, Refusal, serve } from "../_shared/http.ts";

const PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|jpg|png|doc|docx)$/;

// At most one byte more than allowed is ever read.
async function read(res: Response, max: number) {
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = res.body!.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { await reader.cancel(); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  parts.reduce((at, p) => (all.set(p, at), at + p.length), 0);
  return all;
}

export const handler = serve("chat-file", async (req, deps, w) => {
  const { config, db, log } = deps, { id, body } = await person(req, deps);
  if (!isUuid(body.conversation_id) || typeof body.path !== "string" || !PATH.test(body.path) || typeof body.name !== "string") throw new Refusal("bad_request");
  const ask = { p_user: id, p_conversation: body.conversation_id, p_path: body.path };
  const rules = await db.rpc<{ done?: boolean; max_bytes: number; types: string[] }>("chat_file_rules", ask);
  if (rules.done !== undefined) { // checked before: the answer got lost on the way
    if (!rules.done) throw new Refusal("file_missing", 409);
    return json(config, 200, { ok: true });
  }
  const address = `${config.supabaseUrl}/storage/v1/object/chat-files/${body.path}`, headers = { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}` };
  let bytes: Uint8Array | null;
  try {
    const res = await w.fetch(address, { headers, signal: AbortSignal.timeout(30_000) });
    if (!res.ok || !res.body) { await res.body?.cancel(); throw new DbError("server_error"); }
    bytes = await read(res, rules.max_bytes);
  } catch { throw new DbError("server_error"); }

  const found = bytes ? checkFile(bytes) : { refused: "file_too_big" };
  const refused = "refused" in found ? found.refused : !rules.types.includes(found.type) || !body.path.endsWith(`.${found.type}`) ? "file_wrong_type" : null;
  if (refused) {
    // Nobody could ever send or open it, so it does not stay. Should this fail, the file report counts it.
    await w.fetch(address, { method: "DELETE", headers, signal: AbortSignal.timeout(10_000) }).then((r) => r.body?.cancel()).catch(() => {});
    log("file_refused", { code: refused });
    throw new Refusal(refused, 422);
  }
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
  await db.rpc("chat_file_checked", { ...ask, p_name: body.name.slice(0, 300), p_type: (found as { type: string }).type, p_bytes: bytes!.length, p_sha256: [...hash].map((b) => b.toString(16).padStart(2, "0")).join("") });
  return json(config, 200, { ok: true });
}, readSite);
