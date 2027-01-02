// Sending one email through a provider. Every provider is the same small thing: it takes an email
// with a key and says accepted, try again later, or never. Only a pretend one exists: which real
// one to use, and from which address, is for the owner to decide.
import { ConfigError, type Env } from "./config.ts";

export type Mail = { key: string; to: string; subject: string; text: string };
export type Answer = { result: "accepted"; id: string } | { result: "retry" | "failed"; code: string };
export type Mailer = { name: string; send: (mail: Mail) => Promise<Answer> };

export function makeMailer(env: Env, fetcher: typeof fetch): Mailer | null {
  const name = env("MAIL_PROVIDER")?.trim() || "off";
  if (name === "off") return null;
  if (name !== "mock") throw new ConfigError("MAIL_PROVIDER must be off or mock");
  // A hosted project always has an https address, so nothing hosted can lose emails in the mock.
  if (!env("SUPABASE_URL")?.startsWith("http://")) throw new ConfigError("the mock mail provider only works on a local stack");
  const address = env("MOCK_MAIL_URL")?.trim();
  if (!address) throw new ConfigError("MOCK_MAIL_URL is missing");
  return {
    name,
    async send({ key, ...mail }) {
      let res;
      try {
        // The same key for every attempt: a provider that got the first one does not send a second.
        res = await fetcher(`${address}/mail/send`, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify(mail), signal: AbortSignal.timeout(5_000) });
      } catch { return { result: "retry", code: "no_answer" }; }
      if (res.status === 429 || res.status >= 500) { await res.body?.cancel(); return { result: "retry", code: `http_${res.status}` }; }
      if (!res.ok) { await res.body?.cancel(); return { result: "failed", code: `http_${res.status}` }; }
      const id = (await res.json().catch(() => null))?.id;
      return typeof id === "string" && id ? { result: "accepted", id } : { result: "retry", code: "no_id" }; // "fine" without an id proves nothing
    },
  };
}

// What an admin gets: that there is something, and where to read it. Not who wrote, nor what.
export const contactMail = (ref: string, site: string) => ({
  subject: `New contact message ${ref}`,
  text: `A new message came in through the contact form.\n\nReference: ${ref}\nSign in to read it: ${site}/admin/contacts?q=${encodeURIComponent(ref)}\n\nThis email has no details on purpose. Please do not forward message contents by email.\n`,
});
