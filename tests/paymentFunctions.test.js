// The server functions with a made-up network: settings, the SSLCommerz adapter and the
// answers to the browser. No address in here is ever contacted.
import { describe, expect, it } from 'vitest';
import { readConfig } from '../supabase/functions/_shared/config.ts';
import { makeGateway } from '../supabase/functions/_shared/gateway.ts';
import { makeLog } from '../supabase/functions/_shared/log.ts';
import { ORDER, payment, refundRequested, refundStatus, severalPaid, transactions, validation } from './fixtures/sslcommerz';
import { handler as initiate } from '../supabase/functions/initiate-payment/handler.ts';
import { handler as back } from '../supabase/functions/payment-success/handler.ts';
import { handler as ipn } from '../supabase/functions/payment-ipn/handler.ts';

const SANDBOX = { PAYMENT_GATEWAY: 'sandbox', SUPABASE_URL: 'https://project.example.test', SUPABASE_SERVICE_ROLE_KEY: 'service-secret', FRONTEND_URL: 'https://site.example.test', SSL_STORE_ID: 'shop', SSL_STORE_PASSWORD: 'shop-secret' };
const env = (values) => (name) => values[name];
const config = (values) => readConfig(env({ ...SANDBOX, ...values }));
// network: answers in order, or a function; keeps what was asked
const network = (answer) => {
  const asked = [];
  const fetch = async (url, init = {}) => {
    asked.push({ url: String(url), ...init });
    const a = typeof answer === 'function' ? answer(String(url), init) : answer;
    if (a instanceof Error) throw a;
    return a instanceof Response ? a : new Response(JSON.stringify(a), { status: 200 });
  };
  return { asked, fetch };
};
const gateway = async (answer, values) => { const n = network(answer); return { ...n, g: makeGateway(await config(values), n.fetch) }; };
const CUSTOMER = { name: 'A B', email: 'a@example.test', phone: '01711000000', address: 'Road', city: 'Dhaka', postcode: '1205' };
const SESSION = { tran_id: 'UC1', amount: '700.50', currency: 'BDT', ref: 'UC-1', customer: CUSTOMER };

describe('settings', () => {
  it('stops when anything about the gateway is missing or contradictory; there is no default', async () => {
    for (const [change, why] of [
      [{ PAYMENT_GATEWAY: undefined }, /PAYMENT_GATEWAY is missing/], [{ PAYMENT_GATEWAY: 'production' }, /must be mock, sandbox or live/],
      [{ SSL_STORE_PASSWORD: ' ' }, /SSL_STORE_PASSWORD is missing/], [{ FRONTEND_URL: undefined }, /FRONTEND_URL is missing/], [{ FRONTEND_URL: 'http://site.example.test' }, /must use https/],
      [{ SSL_IS_LIVE: 'true' }, /contradicts/], [{ PAYMENT_GATEWAY: 'live', SSL_IS_LIVE: 'false' }, /contradicts/],
      [{ PAYMENT_GATEWAY: 'mock', MOCK_GATEWAY_URL: 'http://127.0.0.1:1' }, /only works on a local stack/],
    ]) await expect(config(change), JSON.stringify(change)).rejects.toThrow(why);
  });
  it('knows the two real addresses and gives each shop and mode its own fingerprint, not its name', async () => {
    const [s, l, o] = [await config(), await config({ PAYMENT_GATEWAY: 'live' }), await config({ SSL_STORE_ID: 'other' })];
    expect([s.gatewayUrl, l.gatewayUrl]).toEqual(['https://sandbox.sslcommerz.com', 'https://securepay.sslcommerz.com']);
    expect(new Set([s.storeRef, l.storeRef, o.storeRef]).size).toBe(3);
    expect(s.storeRef).not.toContain('shop');
  });
});

describe('the SSLCommerz adapter', () => {
  it('opens a session with the given values only, never follows a redirect, asks once', async () => {
    const { g, asked } = await gateway({ status: 'SUCCESS', sessionkey: 'K', GatewayPageURL: 'https://sandbox.sslcommerz.com/EasyCheckOut/x' });
    expect(await g.openSession(SESSION)).toEqual({ url: 'https://sandbox.sslcommerz.com/EasyCheckOut/x', sessionKey: 'K' });
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ url: 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php', method: 'POST', redirect: 'error' });
    expect(asked[0].signal).toBeInstanceOf(AbortSignal);
    expect(Object.fromEntries(asked[0].body)).toMatchObject({ total_amount: '700.50', currency: 'BDT', tran_id: 'UC1', cus_phone: '01711000000', ipn_url: 'https://project.example.test/functions/v1/payment-ipn' });
  });
  it.each(['https://evil.test/x', 'https://sslcommerz.com.evil.test/x', 'https://evilsslcommerz.com/x', 'http://sandbox.sslcommerz.com/x', 'https://sandbox.sslcommerz.com:8443/x', 'https://a:b@sandbox.sslcommerz.com/x', 'javascript:alert(1)', '', null])('refuses the page address %s', async (GatewayPageURL) => {
    const { g } = await gateway({ status: 'SUCCESS', GatewayPageURL });
    await expect(g.openSession(SESSION)).rejects.toMatchObject({ code: 'page_address_refused' });
  });
  it('does not send a live customer to the sandbox', async () => {
    const { g } = await gateway({ status: 'SUCCESS', GatewayPageURL: 'https://sandbox.sslcommerz.com/x' }, { PAYMENT_GATEWAY: 'live' });
    await expect(g.openSession(SESSION)).rejects.toMatchObject({ code: 'page_address_refused' });
  });
  it('keeps amounts as text, so nothing is rounded', async () => {
    const { g } = await gateway({ status: 'VALIDATED', tran_id: 'UC1', amount: '1150.10', currency: 'BDT', currency_amount: '1150.10', currency_type: 'BDT', val_id: 'V', bank_tran_id: 'B', risk_level: '0', APIConnect: 'DONE' });
    expect(await g.validate('V')).toMatchObject({ status: 'success', amount: '1150.10', original_amount: '1150.10', risk_level: '0' });
  });
  it('a question is asked twice, a refund or a session never', async () => {
    for (const [work, times] of [[(g) => g.validate('V'), 2], [(g) => g.query('UC1'), 2], [(g) => g.refundStatus('R'), 2], [(g) => g.openSession(SESSION), 1], [(g) => g.refund({ bank_tran_id: 'B', amount: '1.00', refund_trans_id: 'RF1', remarks: 'x' }), 1]]) {
      const { g, asked } = await gateway(new TypeError('secret address shop-secret'));
      const err = await work(g).catch((e) => e);
      expect([err.code, err.uncertain, asked.length]).toEqual(['network', true, times]);
      expect(String(err) + JSON.stringify(err)).not.toContain('shop-secret');
    }
  });
  it('an unknown word, another shop or a page instead of data decides nothing', async () => {
    for (const [answer, code] of [[{ status: 'MAYBE' }, 'unknown_status'], [{ status: 'VALID', store_id: 'other' }, 'other_shop'], [new Response('<html>'), 'unreadable_answer'], [{ status: 'VALID', APIConnect: 'INACTIVE' }, 'refused_inactive']]) {
      const { g } = await gateway(() => (answer instanceof Response ? answer.clone() : answer));
      await expect(g.validate('V')).rejects.toMatchObject({ code });
    }
    expect(await (await gateway({ status: 'INVALID_TRANSACTION' })).g.validate('V')).toBeNull();
  });
  it('reads a search: money first, then waiting; two payments in one session are noticed', async () => {
    const e = (status, bank_tran_id) => ({ tran_id: 'UC1', status, bank_tran_id, val_id: `V${bank_tran_id}` });
    const ask = async (element, no = element.length) => (await gateway({ APIConnect: 'DONE', no_of_trans_found: no, element })).g.query('UC1');
    expect(await ask([])).toEqual({ status: 'none' });
    expect(await ask([e('FAILED', '1'), e('VALID', '2')])).toMatchObject({ status: 'success', bank_tran_id: '2', paid: [{ val_id: 'V2' }] });
    expect(await ask([e('VALID', '1'), e('VALID', '2')])).toMatchObject({ paid: [{ val_id: 'V1' }, { val_id: 'V2' }] });
    expect((await ask([e('VALID', '1'), e('VALIDATED', '1')])).paid).toHaveLength(1); // the same payment listed twice
    expect(await ask([e('FAILED', '1'), e('PENDING', '2')])).toMatchObject({ status: 'pending' });
    await expect(ask([], 1)).rejects.toMatchObject({ code: 'unreadable_answer' });
  });
  it('a refund request is never reported as finished', async () => {
    const send = async (answer) => (await gateway(answer)).g.refund({ bank_tran_id: 'B', amount: '200.25', refund_trans_id: 'RF1', remarks: 'x' });
    expect(await send({ APIConnect: 'DONE', status: 'success', refund_ref_id: 'R1' })).toMatchObject({ result: 'processing', ref: 'R1' });
    expect(await send({ APIConnect: 'DONE', status: 'failed', errorReason: 'text of the bank' })).toEqual({ result: 'failed', code: 'refund_refused' });
    expect(await send({ APIConnect: 'INVALID_REQUEST' })).toMatchObject({ result: 'failed' });
    await expect(send({ APIConnect: 'DONE', status: 'success' })).rejects.toMatchObject({ uncertain: true }); // no reference
    await expect((await gateway({ APIConnect: 'DONE', status: 'refunded', refund_ref_id: 'R2' })).g.refundStatus('R1', { ...ORDER })).rejects.toMatchObject({ code: 'other_refund' });
  });
});

// Phase 4.5. MOCK VERIFIED: shaped like the documentation, never sent to or received from the gateway.
describe('which money an answer is about', () => {
  const status = async (answer, of = ORDER) => (await gateway(answer)).g.refundStatus('REF1', of);
  const code = (promise) => promise.then((r) => r.result, (e) => e.code);

  it('a refund is complete only with our reference, our payment and its bank transaction', async () => {
    expect(await status(refundStatus())).toEqual({ result: 'refunded', code: 'refunded', facts: { refund_ref_id: 'REF1', bank_tran_id: 'BANK1', tran_id: 'UC1' } });
    for (const name of ['refund_ref_id', 'bank_tran_id', 'tran_id']) {
      expect(await code(status(refundStatus({ [name]: undefined }))), name).toBe('refund_identity_missing');
      expect(await code(status(refundStatus({ [name]: '' }))), name).toBe('refund_identity_missing');
      expect(await code(status(refundStatus({ [name]: 'OTHER' }))), name).toBe('other_refund');
    }
  });
  it('what is not documented is compared only when it is there', async () => {
    for (const same of [{ refund_trans_id: 'RF1' }, { refund_amount: '700.5' }, { refund_amount: 700.5 }, { currency: 'BDT' }, { store_id: 'shop' }]) expect(await code(status(refundStatus(same))), JSON.stringify(same)).toBe('refunded');
    for (const other of [{ refund_trans_id: 'RF2' }, { refund_amount: '700.49' }, { refund_amount: 'all' }, { currency: 'USD' }, { store_id: 'shop2' }]) expect(await code(status(refundStatus(other))), JSON.stringify(other)).toBe('other_refund');
  });
  it('cancelled is for a person, processing waits, and no other word is understood', async () => {
    expect(await code(status(refundStatus({ status: 'cancelled' })))).toBe('review');
    expect(await code(status(refundStatus({ status: 'processing', refunded_on: '' })))).toBe('processing');
    for (const word of ['success', 'failed', 'reversed', '', undefined]) expect(await code(status(refundStatus({ status: word }))), String(word)).toBe('unknown_status');
    expect(await code(status(refundStatus({ APIConnect: undefined })))).toBe('unreadable_answer');
    await expect(status(refundStatus({ APIConnect: 'INACTIVE' }))).rejects.toMatchObject({ uncertain: true }); // says nothing about the money
  });
  it('only a documented no to a request is a no; everything else stays open', async () => {
    const send = async (answer) => (await gateway(answer)).g.refund({ ...ORDER, remarks: 'x' });
    expect(await send(refundRequested())).toMatchObject({ result: 'processing', ref: 'REF1' });
    expect(await send(refundRequested({ status: 'processing' }))).toMatchObject({ result: 'processing', ref: 'REF1' });
    for (const a of [refundRequested({ status: 'failed' }), { APIConnect: 'INVALID_REQUEST' }, { APIConnect: 'FAILED' }, { APIConnect: 'INACTIVE' }]) expect(await send(a)).toMatchObject({ result: 'failed' });
    for (const a of [{}, { status: 'failed' }, { APIConnect: 'MAINTENANCE', status: 'failed' }, refundRequested({ status: 'queued' }), refundRequested({ refund_ref_id: '' }), refundRequested({ bank_tran_id: 'OTHER' }), refundRequested({ trans_id: 'OTHER' }), new Response('busy', { status: 502 })])
      await expect(send(a)).rejects.toMatchObject({ uncertain: true });
  });
  it('a search keeps every payment of the visit, and a confirmation must be the one we asked for', async () => {
    const { g } = await gateway(transactions(payment({ status: 'FAILED', val_id: 'V0' }), payment(), payment({ val_id: 'VAL2', bank_tran_id: 'BANK2' }), payment({ tran_id: 'OTHER', val_id: 'V9' })));
    expect((await g.query('UC1')).paid.map((p) => p.val_id)).toEqual(['VAL1', 'VAL2']);
    expect((await (await gateway(severalPaid())).g.query('UC1')).paid.map((p) => [p.val_id, p.risk_level])).toEqual([['VAL1', '0'], ['VAL2', '1'], ['VAL3', '0'], ['VAL5', '0']]);
    expect(await (await gateway(validation())).g.validate('VAL1')).toMatchObject({ status: 'success', val_id: 'VAL1', paid_at: '2027-01-02 12:00:00' });
    await expect((await gateway(validation({ val_id: 'VAL2' }))).g.validate('VAL1')).rejects.toMatchObject({ code: 'other_validation', uncertain: true });
  });
});

describe('answers', () => {
  const run = async (handler, request, answer, values) => {
    const lines = [], n = network(answer);
    const res = await handler({ env: env({ ...SANDBOX, ...values }), fetch: n.fetch, write: (l) => lines.push(l) })(request);
    return { res, lines: lines.join('\n'), asked: n.asked };
  };
  const post = (body, headers) => new Request('https://project.example.test/functions/v1/x', { method: 'POST', body, headers });

  it('only our own site may read the answer, and a wrong setup gives no detail', async () => {
    const pre = await run(initiate, new Request('https://p.test/', { method: 'OPTIONS' }), {});
    expect([pre.res.status, pre.res.headers.get('access-control-allow-origin')]).toEqual([204, 'https://site.example.test']);
    const { res, lines } = await run(initiate, post('{}'), {}, { SSL_STORE_PASSWORD: undefined });
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: 'payment_unavailable' });
    expect(lines).toContain('not_configured');
  });
  it('a database message never reaches the visitor', async () => {
    const { res } = await run(initiate, post(JSON.stringify({ booking_id: '11111111-1111-4111-8111-111111111111' }), { authorization: 'Bearer t' }), (url) =>
      url.includes('/auth/') ? { id: 'u' } : new Response(JSON.stringify({ message: 'relation "private.settings" does not exist' }), { status: 500 }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: 'server_error' });
  });
  it('an unusable or huge return still brings the person back to the site, and claims nothing', async () => {
    for (const body of ['', 'tran_id=<script>', 'status=VALID&tran_id=', 'x'.repeat(70_000)]) {
      const { res } = await run(back, post(body), {});
      expect(res.status).toBe(303);
      expect(res.headers.get('location')).toMatch(/^https:\/\/site\.example\.test\/profile\?payment=(error|pending)$/);
    }
  });
  it('a notification that could not be stored asks to be repeated', async () => {
    const { res } = await run(ipn, post('tran_id=UC123456&val_id=V123456&status=VALID'), (url) => (url.includes('sslcommerz') ? new TypeError('x') : url.endsWith('allow_request') ? true : url.endsWith('payment_attempt') ? null : null));
    expect(res.status).toBe(503);
  });
  it('the log drops every field it does not know and cleans the rest', () => {
    let line;
    makeLog('f', 'id', (l) => { line = l; })('e', { code: 'a b\n"c', url: 'https://x?store_passwd=1', email: 'a@example.test' });
    expect(JSON.parse(line)).toEqual({ fn: 'f', request_id: 'id', event: 'e', code: 'a_b__c' });
  });
});
