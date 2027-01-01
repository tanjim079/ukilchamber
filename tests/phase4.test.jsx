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
    for (const p of Object.values(payment)) for (const [k, v] of Object.entries(p)) expect(v, k).toBeTruthy();
    for (const lang of ['en', 'bn']) {
      for (const s of PAYMENT_STATES) expect(translations[lang][`money_${s}`], s).toBeTruthy();
      for (const s of TRANSACTION_STATES) expect(translations[lang][`txn_${s}`], s).toBeTruthy();
      for (const e of ['payment_unavailable', 'payment_unclear', 'payment_in_review', 'too_many_attempts', 'refunds_disabled', 'second_admin_needed', 'not_a_finance_admin', 'reference_missing', 'amount_too_small', 'amount_too_large', 'amount_not_exact', 'too_many_checks'])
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
    for (const word of ['failed', 'cancelled']) { // the browser's word, and the gateway's
      expect(returnMessage(word, { payment_state: 'left' })).toEqual({ type: 'warning', key: 'payReturnLeft' });
      expect(returnMessage(word, { payment_state: word }).key).not.toBe('payReturnLeft');
    }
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
  it('sees every part of a payment that was refunded in part', async () => {
    await signIn('lawyer');
    await api.set({ answer: { [RPC('my_earnings')]: { currency: 'BDT', verified_total: 2100, verified_count: 3, completed_total: 0, completed_count: 0, not_completed_total: 0, not_accepted_total: 700, ended_total: 400, refund_pending_total: 300, beside_refund_total: 100, refunded_total: 200, after_partial_refund_total: 400, commission: null, payable: null, unverified_count: 0, amount_missing_count: 0, settled_total: null } } });
    await show('/payments');
    const shown = {};
    for (const [name, n] of [['পরিশোধিত, আপনার উত্তরের অপেক্ষায়', 700], ['রিফান্ড ছাড়া শেষ হওয়া বুকিং থেকে', 400], ['রিফান্ড অপেক্ষমাণ', 300], ['রিফান্ড অপেক্ষমাণ পেমেন্টের বাকি অংশ', 100], ['রিফান্ড হয়েছে', 200], ['আংশিক রিফান্ডের পর বাকি', 400]]) {
      const [term] = await screen.findAllByText(name, { selector: 'dt' });
      expect(term.nextElementSibling.textContent, name).toBe(`${n} BDT`);
      shown[name] = n;
    }
    expect(Object.values(shown).reduce((a, b) => a + b)).toBe(2100); // all of it, once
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

  const SUMMARY = {
    environment: 'sandbox', gross_verified: 1000.5, gross_count: 2, refunded_in_period: 50, refund_pending: 200, open_amount: 30, open_count: 1, held_now: 70, old_amount: 999, old_count: 1, old_open_issues: 4, commission: null, lawyer_payable: null, paid_out: null,
    ledger: { gateway: 950.5, booking_money: -950.5 }, ledger_balanced: true, ledger_bad_entries: 0, open_issues: 3, waiting_decisions: 1, refunds_to_decide: 1, refunds_to_send: 2, refunds_to_check: 5, refunds_enabled: true, jobs: { pending: { finished_at: '2027-01-02T06:00:00Z' } },
    cohort: { completed: 500, not_completed: 100.5, ended: 0, unassigned: 0, held: 0, refund_pending: 200, refunded: 200 },
  };
  it('numbers of some days, of now and of all time stand apart, and links keep mode and days', async () => {
    await api.set({ answer: { [RPC('admin_financial_summary')]: SUMMARY, [RPC('admin_ledger_days')]: [{ day: '2027-01-02', opening: 300, received: 700.5, sent_back: 50, gateway: 950.5 }] } });
    await show('/admin/finance?mode=sandbox&from=2027-01-01&to=2027-01-31');
    const part = async (title) => (await screen.findByRole('heading', { level: 3, name: title })).closest('section');
    const period = await part('বাছাই করা দিনে'), now = await part('এই মুহূর্তে বাকি'), books = await part('হিসাবের খাতা');
    expect(period.textContent).toContain('2027-01-01 – 2027-01-31');
    expect(period.textContent).toMatch(/1000\.5 BDT.*50 BDT/);
    const rows = [...period.querySelectorAll('tr')].map((r) => Number.parseFloat(r.lastChild.textContent));
    expect(rows.slice(0, -1).reduce((a, b) => a + b)).toBe(rows.at(-1));
    const to = (where) => [...where.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(to(period)).toEqual(['/admin/payments?mode=sandbox&by=verified&from=2027-01-01&to=2027-01-31']);
    expect(to(now).every((h) => h.includes('mode=sandbox') && !h.includes('from='))).toBe(true); // what is open now has no days
    expect(now.textContent).toContain('তারিখ এখানে খাটে না');
    expect(now.textContent).toContain('কখনো হয়নি'); // the daily job has never run
    await screen.findByText('2027-01-02', { selector: 'td' });
    expect(document.body.textContent).toMatch(/2027-01-02300 BDT700\.5 BDT50 BDT950\.5 BDT/);
    expect(books.textContent).toContain('950.5 BDT');
    expect((await calls('admin_ledger_days')).at(-1).b).toEqual({ p_environment: 'sandbox', p_from: '2027-01-01', p_to: '2027-01-31' });
    hide();
    await show('/admin/payments?mode=sandbox&by=verified&from=2027-01-01&to=2027-01-31');
    await waitFor(async () => expect((await calls('admin_payments')).at(-1)?.b).toMatchObject({ p_environment: 'sandbox', p_by: 'verified', p_from: '2027-01-01', p_to: '2027-01-31' }));
  });
  it('says so when the books do not balance', async () => {
    await api.set({ answer: { [RPC('admin_financial_summary')]: { ...SUMMARY, ledger_balanced: false, ledger_bad_entries: 2 } } });
    await show('/admin/finance');
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  const REFUND = { id: 'r1', status: 'approved', amount: 300.25, paid: 700.5, currency: 'BDT', cause: 'booking_rejected', requested_at: '2027-01-01T00:00:00Z', booking: null, environment: 'live', provider_ref: null, attention: null };
  const refunds = async (row) => { hide(); await api.set({ answer: { [RPC('admin_refunds')]: { total: 1, rows: [{ ...REFUND, ...row }] }, [ADMIN]: { result: 'review' } } }); await show('/admin/refund-requests?mode=live'); await screen.findByText(/300\.25 BDT/); };
  it('real money goes back by hand: recorded with a reference, completed with a proof', async () => {
    await refunds({});
    expect(screen.queryByText('রিফান্ড পাঠান')).toBeNull();
    expect((await calls('admin_refunds')).at(-1).b.p_environment).toBe('live');
    await userEvent.click(screen.getByText('হাতে পাঠানো রিফান্ড লিখুন'));
    expect(dialog().textContent).toContain('300.25 BDT');
    fireEvent.change(dialog().querySelector('input'), { target: { value: 'REF7' } });
    await userEvent.type(dialog().querySelector('textarea'), 'Panel');
    await api.log();
    await press(dialog(), 'হাতে পাঠানো রিফান্ড লিখুন');
    await screen.findByText(/টাকা এখনো ফেরত যায়নি/);
    expect((await calls('record_manual_refund'))[0].b).toEqual({ p_case_id: 'r1', p_provider_ref: 'REF7', p_reason: 'Panel' });
    await refunds({ status: 'processing', provider_ref: 'REF7', attention: 'merchant_panel' });
    await userEvent.click(screen.getByText('সম্পন্ন বলে নিশ্চিত করুন'));
    await userEvent.type(dialog().querySelector('textarea'), 'Statement, line 4');
    await api.log();
    await press(dialog(), 'সম্পন্ন বলে নিশ্চিত করুন');
    await screen.findByText(/আপনার নিশ্চিত করা হিসেবে/);
    expect((await calls('confirm_refund_by_hand'))[0].b).toEqual({ p_case_id: 'r1', p_evidence: 'Statement, line 4' });
  });
  it('an answer that settles nothing is called that, and offers no second request', async () => {
    await refunds({ environment: 'mock', status: 'processing', provider_ref: 'REF7', attention: 'review' });
    expect(screen.getByText('গেটওয়ের উত্তর একজনকে দেখতে হবে')).toBeTruthy();
    expect(screen.queryByText('রিফান্ড পাঠান')).toBeNull();
    await userEvent.click(screen.getByText('অবস্থা দেখুন'));
    await userEvent.click([...dialog().querySelectorAll('button')].at(-1));
    expect(await screen.findByText(/নিজে থেকে আবার পাঠানো হয় না/)).toBeTruthy();
  });
  it('asks about everything that is due, and says what came of it', async () => {
    await api.set({ answer: { [ADMIN]: { checked: 4, changed: 1, failed: 0, left: 2, new_issues: 1 } } });
    await show('/admin/reconciliation');
    await userEvent.click(await screen.findByText('খোলা পেমেন্ট এখন পরীক্ষা করুন'));
    expect(await screen.findByText(/জিজ্ঞাসা: 4\. নতুন সমস্যা: 1\. সবগুলো জিজ্ঞাসা করা যায়নি/)).toBeTruthy();
    expect((await calls('payment-admin')).at(-1).b).toEqual({ action: 'check_due' });
    fireEvent.change(screen.getByLabelText('গেটওয়ে মোড'), { target: { value: 'none' } });
    await waitFor(async () => expect((await calls('admin_issues')).at(-1)?.b.p_environment).toBe('none'));
  });
});

describe('a fee that can be paid', () => {
  it('is checked while the lawyer edits it; the database decides at the booking', async () => {
    await signIn('lawyer');
    await show('/lawyer/edit-profile');
    const fee = await waitFor(() => { const x = document.querySelector('input[aria-describedby="fee-help"]'); expect(x).toBeTruthy(); return x; });
    const save = () => userEvent.click(document.querySelector('button.w-full.bg-blue-600'));
    for (const value of ['9.99', '500001', '700.505']) {
      fireEvent.change(fee, { target: { value } });
      await api.log();
      await save();
      expect((await screen.findAllByText(/10 থেকে 500,000 BDT/)).length, value).toBe(2);
      expect((await api.log()).filter((r) => r.p.startsWith('PATCH') && r.p.includes('lawyers')), value).toEqual([]);
    }
  });
});
