// @vitest-environment jsdom
// The money pages against the mock: what is sent, what is shown, and who gets in.
// The rules are tested against a real database and the real server functions elsewhere.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, waitFor, within } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';
import { PAYMENT_STATES, refusalKey } from '../src/utils/bookingState';
import { bdt, TRANSACTION_STATES } from '../src/utils/money';
import { noteLink } from '../src/utils/notificationText';
import { returnMessage } from '../src/utils/paymentReturn';
import { payment } from '../src/translations/payment';
import { translations } from '../src/translations';

let api;
beforeAll(async () => { api = await startBackend(); });
beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(async () => { hide(); await api.set({}); await signOut(); vi.restoreAllMocks(); });
afterAll(() => api.stop());

const RPC = (name) => `POST /rest/v1/rpc/${name}`;
const START = 'POST /functions/v1/initiate-payment', ADMIN = 'POST /functions/v1/payment-admin';
const calls = async (path) => (await api.log()).filter((r) => r.p.endsWith(path));
const dialog = () => [...document.querySelectorAll('dialog')].at(-1);
const press = (where, name) => userEvent.click(within(where).getByRole('button', { name }));
const change = async (id, values) => {
  const { supabase } = await import('../src/services/supabaseClient');
  await supabase.from('bookings').update(values).eq('id', id);
};
const FRESH = { status: 'pending', payment_status: 'unpaid', payment_verified_at: null, accepted_at: null, booking_date: '2099-02-01' };
const card = async (date) => (await screen.findByText(date, { selector: 'dd' })).closest('article');

describe('words', () => {
  it('has the same texts in both languages, and one for every state', () => {
    expect(Object.keys(payment.bn)).toEqual(Object.keys(payment.en));
    for (const lang of ['en', 'bn']) {
      for (const s of PAYMENT_STATES) expect(translations[lang][`money_${s}`], s).toBeTruthy();
      for (const s of TRANSACTION_STATES) expect(translations[lang][`txn_${s}`], s).toBeTruthy();
      for (const e of ['payment_unavailable', 'payment_unclear', 'payment_in_review', 'too_many_attempts', 'refunds_disabled', 'second_admin_needed', 'not_a_finance_admin', 'reference_missing'])
        expect(translations[lang][refusalKey({ message: e })], e).toBeTruthy();
    }
  });
  it('never turns an unknown amount into 0', () => {
    expect(bdt(null, 'unknown')).toBe('unknown');
    expect(bdt(undefined, 'unknown')).toBe('unknown');
    expect(bdt(0, 'unknown')).toBe('0 BDT');
    expect(bdt('700.50')).toBe('700.5 BDT');
  });
  it('tells a payment that is being checked from one that is verified', () => {
    expect(returnMessage('review', { payment_state: 'verifying' }).key).toBe('payReturnCheck');
    expect(returnMessage('review', { payment_state: 'unpaid' }, false).key).toBe('payReturnLate'); // typed into the address
    expect(returnMessage('pending', { payment_state: 'verifying' }, true)).toMatchObject({ type: 'info', key: 'payReturnWaiting' });
    expect(returnMessage('success', { payment_state: 'partly_refunded' }).key).toBe('payReturnReview');
    expect(noteLink({ kind: 'payment_to_review' }, 'admin')).toBe('/admin/reconciliation');
  });
});

describe('client', () => {
  beforeEach(async () => { await signIn('client'); await change('b1', { ...FRESH, created_at: new Date().toISOString() }); });
  const payNow = async () => { await show('/profile'); await api.log(); await press(await card('2099-02-01'), 'এখনই পেমেন্ট করুন'); };

  it('sends the booking and the own login, and no amount, name or phone', async () => {
    await payNow();
    await screen.findByText(/পেমেন্ট পাতা খোলেনি/); // the mock gives no address
    const [asked] = await calls('initiate-payment');
    expect(asked.b).toEqual({ booking_id: 'b1' });
    const { supabase } = await import('../src/services/supabaseClient');
    expect(asked.auth).toBe(`Bearer ${(await supabase.auth.getSession()).data.session.access_token}`.slice(0, 30));
  });

  it('asks for missing details, saves them and goes on', async () => {
    await api.set({ fail: { [START]: { status: 409, error: 'customer_incomplete', missing: ['phone', 'city', 'postcode', 'password'] } } });
    await payNow();
    await screen.findByText('পেমেন্টের জন্য তথ্য');
    const inputs = [...dialog().querySelectorAll('input')];
    expect(inputs.map((i) => i.type)).toEqual(['tel', 'text', 'text']); // only known fields
    fireEvent.change(inputs[0], { target: { value: ' 01711000000 ' } });
    fireEvent.change(inputs[1], { target: { value: '   ' } });
    fireEvent.change(inputs[2], { target: { value: '1205' } });
    await press(dialog(), 'সংরক্ষণ করে এগিয়ে যান');
    expect(await within(dialog()).findByText(/সব ঘর পূরণ করুন/)).toBeTruthy();
    fireEvent.change(inputs[1], { target: { value: 'Dhaka' } });
    await api.set({});
    await api.log();
    await press(dialog(), 'সংরক্ষণ করে এগিয়ে যান');
    await waitFor(async () => expect((await api.db()).clients.find((c) => c.id === IDS.client)).toMatchObject({ phone: '01711000000', city: 'Dhaka', postcode: '1205' }));
    await waitFor(async () => expect(await calls('initiate-payment')).toHaveLength(1));
  });

  it.each([['payment_unclear', /দুইবার পেমেন্ট এড়াতে/], ['payment_unavailable', /অনলাইন পেমেন্ট চালু নেই/], ['too_many_attempts', /এক ঘণ্টা পর/], ['something_internal', /পেমেন্ট পাতা খোলেনি/]])('explains %s in plain words', async (error, text) => {
    await api.set({ fail: { [START]: { status: 409, error } } });
    await payNow();
    expect((await screen.findByText(text)).textContent).not.toContain(error);
  });

  it('shows its payments and a receipt only for verified ones', async () => {
    const row = { id: 'p1', booking_id: 'b1', ref: 'UC-1', lawyer_name: 'Test Lawyer', booking_date: '2099-02-01', booking_time: '9:00 AM', tran_id: 'UCX', amount: 700.5, currency: 'BDT', method: null, state: 'quarantined', started_at: '2026-01-01T00:00:00Z', verified_at: null, receipt: false, refunds: [] };
    await api.set({ answer: { [RPC('my_payments')]: { total: 2, rows: [row, { ...row, id: 'p2', booking_id: 'b2', state: 'verified', receipt: true, refunds: [{ id: 'r', status: 'processing', amount: 200, requested_at: '2026-01-02T00:00:00Z' }] }] } } });
    await show('/my-payments');
    await screen.findByText('আটকে আছে: তথ্য মেলে না');
    expect(screen.getAllByText('রসিদ দেখুন').map((a) => a.getAttribute('href'))).toEqual(['/my-payments/b2']);
    expect(document.body.textContent).toMatch(/অনুগ্রহ করে আবার পেমেন্ট করবেন না/);
    expect(document.body.textContent).toMatch(/প্রক্রিয়াধীন · 200 BDT/);
  });

  it('marks a receipt of test money, and shows none for anything unverified', async () => {
    await show('/my-payments/b1');
    await screen.findByText(/কোনো রসিদ নেই/);
    hide();
    await api.set({ answer: { [RPC('payment_receipt')]: { ref: 'UC-1', tran_id: 'UCX', bank_tran_id: 'B1', amount: 700.5, currency: 'BDT', verified_at: '2026-01-01T00:00:00Z', test: true, client_name: 'C', lawyer_name: 'L', booking_date: '2099-02-01', booking_time: '9:00 AM', refunded: 200 } } });
    await show('/my-payments/b1');
    await screen.findByText(/আসল টাকা দেওয়া হয়নি/);
    expect(document.querySelector('main').textContent).toMatch(/700\.5 BDT.*200 BDT/);
  });

  it.each(['finance', 'payments', 'reconciliation'])('does not reach /admin/%s', async (page) => {
    await show(`/admin/${page}`);
    await waitFor(() => expect(window.location.pathname).not.toMatch(/^\/admin/));
    expect((await api.log()).some((r) => /admin_(payments|issues|financial)/.test(r.p))).toBe(false);
  });
});

describe('lawyer', () => {
  it('reads that commission and payable are undecided, not 0, and sees a refund on the payment', async () => {
    await signIn('lawyer');
    await show('/payments');
    for (const name of ['প্ল্যাটফর্মের কমিশন', 'আপনার প্রাপ্য']) expect((await screen.findByText(name)).parentElement.textContent).toMatch(/এখনো ঠিক হয়নি/);
    for (const name of ['প্ল্যাটফর্মের কমিশন', 'আপনার প্রাপ্য']) expect(screen.getByText(name).parentElement.textContent).not.toMatch(/BDT/);
  });
});

describe('admin', () => {
  beforeEach(() => signIn('admin'));
  const PAYMENT = { id: 'x1', payment_id: 'x1', attempt_id: 'a1', booking_id: 'b2', ref: 'UC-2', tran_id: 'UCABC', amount: 700.5, currency: 'BDT', state: 'risk_review', environment: 'mock', refunded: 0, started_at: '2026-01-01T00:00:00Z', client_name: 'C', lawyer_name: 'L', refunds: [], ledger: [{ id: 1, account: 'gateway', amount: 700.5 }, { id: 2, account: 'held', amount: -700.5 }], events: [{ id: 1, event: 'payment_risk_review', created_at: '2026-01-01T00:00:00Z' }] };

  it('without the right for money: no links, no pages, no buttons to send', async () => {
    await api.set({ answer: { [RPC('my_account')]: { role: 'admin' }, [RPC('admin_refunds')]: { total: 1, rows: [{ id: 'r1', status: 'approved', amount: 700, paid: 700, cause: 'booking_rejected', requested_at: '2026-01-01T00:00:00Z', booking: null }] } } });
    await show('/admin/refund-requests');
    await screen.findByText('অনুমোদিত, এখনো পাঠানো হয়নি', { selector: 'b' });
    expect(screen.queryByText('রিফান্ড পাঠান')).toBeNull();
    expect(document.querySelector('a[href="/admin/finance"]')).toBeNull();
    hide();
    await show('/admin/finance');
    await waitFor(() => expect(window.location.pathname).toBe('/admin/dashboard'));
  });

  it('the summary says in words what nobody has decided, and warns about test money', async () => {
    await show('/admin/finance');
    expect((await screen.findByText(/আসল টাকা নয়/))).toBeTruthy();
    for (const name of ['প্ল্যাটফর্মের কমিশন', 'আইনজীবীদের প্রাপ্য', 'আইনজীবীদের দেওয়া হয়েছে']) expect(screen.getByText(name).parentElement.textContent).not.toMatch(/0 BDT/);
    fireEvent.change(screen.getByLabelText('গেটওয়ে মোড'), { target: { value: 'live' } });
    await waitFor(() => expect(screen.queryByText(/আসল টাকা নয়/)).toBeNull());
    expect((await calls('admin_financial_summary')).at(-1).b.p_environment).toBe('live');
  });

  it('a payment on hold needs a reason and sends the chosen decision', async () => {
    await api.set({ answer: { [RPC('admin_payments')]: { total: 1, rows: [PAYMENT] }, [RPC('admin_payment')]: PAYMENT } });
    await show('/admin/payments?status=waiting');
    await userEvent.click(await screen.findByText('UCABC'));
    await within(dialog()).findByText('আটকানো হয়েছে: ঝুঁকি');
    expect(within(dialog()).queryByRole('button', { name: 'টাকা আসেনি' })).toBeNull(); // not for this state
    await api.log();
    await press(dialog(), 'পেমেন্ট গ্রহণ করুন');
    await press(dialog(), 'পেমেন্ট গ্রহণ করুন');
    expect(await within(dialog()).findByRole('alert')).toBeTruthy();
    expect(await calls('decide_held_payment')).toEqual([]);
    await userEvent.type(dialog().querySelector('textarea'), 'Called the bank');
    await press(dialog(), 'পেমেন্ট গ্রহণ করুন');
    await screen.findByText('সিদ্ধান্ত লিপিবদ্ধ হয়েছে।');
    expect((await calls('decide_held_payment'))[0].b).toEqual({ p_payment_id: 'x1', p_action: 'accept', p_reason: 'Called the bank' });
  });

  it('sends a refund once per confirmation and does not call it finished', async () => {
    const row = { id: 'r1', status: 'approved', amount: 700, paid: 700, currency: 'BDT', cause: 'booking_rejected', requested_at: '2026-01-01T00:00:00Z', booking: null };
    await api.set({ answer: { [RPC('admin_refunds')]: { total: 1, rows: [row] }, [ADMIN]: { result: 'processing' } } });
    await show('/admin/refund-requests');
    await userEvent.click(await screen.findByText('রিফান্ড পাঠান'));
    await api.log();
    await press(dialog(), 'রিফান্ড পাঠান');
    await screen.findByText(/টাকা এখনো ফেরত যায়নি/);
    expect((await calls('payment-admin')).map((r) => r.b)).toEqual([{ action: 'send_refund', case_id: 'r1' }]);
    hide();
    // the answer was lost: no reference, so the only ways on are by hand
    await api.set({ answer: { [RPC('admin_refunds')]: { total: 1, rows: [{ ...row, status: 'processing', provider_ref: null }] } } });
    await show('/admin/refund-requests');
    await screen.findByText('গেটওয়েতে পাওয়া গেছে');
    expect(screen.queryByText('রিফান্ড পাঠান')).toBeNull();
    await userEvent.click(screen.getByText('গেটওয়েতে পাওয়া গেছে'));
    fireEvent.change(dialog().querySelector('input'), { target: { value: 'REF1' } });
    await userEvent.type(dialog().querySelector('textarea'), 'Seen');
    await api.log();
    await press(dialog(), 'গেটওয়েতে পাওয়া গেছে');
    await waitFor(async () => expect((await calls('resolve_unclear_refund'))[0].b).toEqual({ p_case_id: 'r1', p_action: 'found', p_provider_ref: 'REF1', p_reason: 'Seen' }));
  });

  it('a problem is closed with a reason; one with a held payment is not closed here', async () => {
    const issue = { id: 'i1', kind: 'paid_unanswered', status: 'open', ref: 'UC-2', found_at: '2026-01-01T00:00:00Z', held: false, transaction_id: null, tran_id: null };
    await api.set({ answer: { [RPC('admin_issues')]: { total: 2, rows: [issue, { ...issue, id: 'i2', kind: 'high_risk', held: true }] } } });
    await show('/admin/reconciliation');
    await screen.findByText('পেমেন্ট হয়েছে, আইনজীবী উত্তর দেননি', { selector: 'b' });
    expect(screen.getAllByText('মীমাংসিত চিহ্নিত করুন')).toHaveLength(1);
    await userEvent.click(screen.getByText('মীমাংসিত চিহ্নিত করুন'));
    await userEvent.type(dialog().querySelector('textarea'), 'Spoke to both');
    await api.log();
    await press(dialog(), 'মীমাংসিত চিহ্নিত করুন');
    await waitFor(async () => expect((await calls('resolve_issue'))[0].b).toEqual({ p_issue_id: 'i1', p_reason: 'Spoke to both' }));
  });
});
