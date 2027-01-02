// Emails to the admin, and the settings of payments and email, with made-up values and no network.
// The queue itself is tested with a real database in production-work/phase6.
import { describe, expect, it } from 'vitest';
import { readConfig, readSite } from '../supabase/functions/_shared/config.ts';
import { contactMail, makeMailer } from '../supabase/functions/_shared/mail.ts';
import { handler as sendMail } from '../supabase/functions/send-mail/handler.ts';
import { handler as reconcile } from '../supabase/functions/reconcile-payments/handler.ts';

const SECRET = 'x'.repeat(40);
const LOCAL = { SUPABASE_URL: 'http://kong:8000', SUPABASE_SERVICE_ROLE_KEY: 'service-secret', FRONTEND_URL: 'http://localhost:5173', MAIL_PROVIDER: 'mock', MOCK_MAIL_URL: 'http://mail.test', MAIL_JOB_SECRET: SECRET };
const env = (values) => (name) => values[name];
const answer = (body, status = 200) => new Response(JSON.stringify(body), { status });
const MAIL = { key: 'k1', to: 'admin@example.test', ...contactMail('CT-0123456789', 'https://site.example.test') };

describe('payment mode', () => {
  const S = { PAYMENT_GATEWAY: 'sandbox', SUPABASE_URL: 'https://p.example.test', SUPABASE_SERVICE_ROLE_KEY: 's', FRONTEND_URL: 'https://site.example.test', SSL_STORE_ID: 'shop', SSL_STORE_PASSWORD: 'pw' };
  const read = (more) => readConfig(env({ ...S, ...more })).then((c) => c.mode, (e) => e.message);
  it('the old switch alone never decides, and must agree when it is there', async () => {
    expect(await read({ PAYMENT_GATEWAY: undefined, SSL_IS_LIVE: 'true' })).toMatch(/PAYMENT_GATEWAY is missing/);
    expect(await read({ PAYMENT_GATEWAY: undefined, SSL_IS_LIVE: 'false' })).toMatch(/PAYMENT_GATEWAY is missing/);
    expect(await read({ PAYMENT_GATEWAY: '', SSL_IS_LIVE: 'false' })).toMatch(/PAYMENT_GATEWAY is missing/);
    expect(await read({})).toBe('sandbox');
    expect(await read({ SSL_IS_LIVE: 'false' })).toBe('sandbox');
    expect(await read({ PAYMENT_GATEWAY: 'live', SSL_IS_LIVE: 'true' })).toBe('live');
    expect(await read({ SSL_IS_LIVE: 'true' })).toMatch(/contradicts/);
    expect(await read({ PAYMENT_GATEWAY: 'live', SSL_IS_LIVE: 'false' })).toMatch(/contradicts/);
  });
  it.each(['1', '0', 'TRUE', 'False', 'yes', 'live', 'sandbox'])('SSL_IS_LIVE=%s could mean either, so it stops', async (value) => {
    for (const PAYMENT_GATEWAY of ['sandbox', 'live']) expect(await read({ PAYMENT_GATEWAY, SSL_IS_LIVE: value })).toMatch(/must be true or false/);
  });
  it.each(['LIVE', 'Sandbox', 'test', 'true'])('PAYMENT_GATEWAY=%s is refused', async (value) => expect(await read({ PAYMENT_GATEWAY: value })).toMatch(/must be mock, sandbox or live/));
  it('a wrong setting never appears with a value of a secret', async () => {
    for (const more of [{ FRONTEND_URL: 'pw-secret' }, { SSL_IS_LIVE: 'pw-secret' }, { PAYMENT_GATEWAY: 'pw-secret' }]) expect(await read(more)).not.toContain('pw-secret');
  });
});

describe('mail provider', () => {
  const mailer = (answers, more) => { const asked = []; return { asked, m: makeMailer(env({ ...LOCAL, ...more }), async (url, init) => { asked.push({ url, ...init }); const a = answers.shift(); if (a instanceof Error) throw a; return a; }) }; };
  it('is off until somebody chooses one, and the pretend one cannot run on a hosted project', () => {
    for (const MAIL_PROVIDER of [undefined, '', ' ', 'off']) expect(makeMailer(env({ ...LOCAL, MAIL_PROVIDER }), fetch)).toBeNull();
    expect(() => makeMailer(env({ ...LOCAL, MAIL_PROVIDER: 'resend' }), fetch)).toThrow(/off or mock/);
    expect(() => makeMailer(env({ ...LOCAL, SUPABASE_URL: 'https://p.supabase.example' }), fetch)).toThrow(/local stack/);
  });
  it('sends the same key each time, and counts only an id as accepted', async () => {
    const { m, asked } = mailer([answer({ id: 'm1' }), answer({}), answer({}, 500), answer({}, 429), answer({}, 422), new TypeError('gone'), new Response('<html>')]);
    const results = [];
    for (let i = 0; i < 7; i++) results.push(await m.send(MAIL));
    expect(results).toEqual([{ result: 'accepted', id: 'm1' }, { result: 'retry', code: 'no_id' }, { result: 'retry', code: 'http_500' }, { result: 'retry', code: 'http_429' }, { result: 'failed', code: 'http_422' }, { result: 'retry', code: 'no_answer' }, { result: 'retry', code: 'no_id' }]);
    expect(new Set(asked.map((a) => a.headers['Idempotency-Key']))).toEqual(new Set(['k1']));
  });
  it('the email has the reference and a link, and nothing of the message or the sender', () => {
    expect(Object.keys(contactMail('CT-1', 'https://s.test'))).toEqual(['subject', 'text']);
    expect(MAIL.text).toContain('https://site.example.test/admin/contacts?q=CT-0123456789');
    expect(contactMail.length).toBe(2); // it is never given more than these two
  });
});

describe('send-mail', () => {
  const run = async (values, queue = [], providerAnswers = [], secret = SECRET) => {
    const asked = [], lines = [];
    const fetch = async (url, init) => {
      asked.push({ url: String(url), body: JSON.parse(init.body) });
      if (String(url).endsWith('/claim_mail')) return answer(queue.splice(0, 1));
      if (String(url).endsWith('/finish_mail')) return answer(JSON.parse(init.body).p_result === 'accepted' ? 'accepted' : 'queued');
      return providerAnswers.shift();
    };
    const res = await sendMail({ env: env({ ...LOCAL, ...values }), fetch, write: (l) => lines.push(l) })(new Request('http://f.test/send-mail', { method: 'POST', headers: { 'x-job-secret': secret }, body: '{}' }));
    return { status: res.status, body: await res.json(), asked, lines: lines.join('\n') };
  };
  const waiting = (n) => ({ id: `id${n}`, ref: `CT-000000000${n}`, to: 'admin@example.test', attempt: 1 });
  it('needs its own secret, and a short or missing one is never right', async () => {
    for (const [values, secret] of [[{}, 'wrong'], [{ MAIL_JOB_SECRET: 'short' }, 'short'], [{ MAIL_JOB_SECRET: undefined }, '']]) {
      const r = await run(values, [waiting(1)], [], secret);
      expect([r.status, r.asked]).toEqual([401, []]);
    }
  });
  it('off: takes nothing out of the queue', async () => {
    const r = await run({ MAIL_PROVIDER: undefined }, [waiting(1)]);
    expect([r.status, r.body.off, r.asked]).toEqual([200, true, []]);
  });
  it('one failure does not stop the others, and the log has no address', async () => {
    const r = await run({}, [waiting(1), waiting(2)], [answer({}, 500), answer({ id: 'm2' })]);
    expect(r.body).toEqual({ checked: 2, changed: 1, failed: 1 });
    expect(r.asked.filter((a) => a.url.endsWith('/finish_mail')).map((a) => [a.body.p_id, a.body.p_result])).toEqual([['id1', 'retry'], ['id2', 'accepted']]);
    expect(r.lines).not.toMatch(/admin@example|CT-|service-secret/);
  });
  it('needs no payment settings; payments do not run on the mail settings', async () => {
    expect((await readSite(env(LOCAL))).storeId).toBe('');
    const res = await reconcile({ env: env({ ...LOCAL, RECONCILE_SECRET: SECRET }), fetch: async () => { throw Error('asked'); }, write: () => {} })(new Request('http://f.test', { method: 'POST', headers: { 'x-reconcile-secret': SECRET }, body: '{}' }));
    expect(res.status).toBe(503);
  });
});
