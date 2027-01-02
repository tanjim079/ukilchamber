// @vitest-environment jsdom
// The pages of Phase 6 against the mock: what is sent, what is shown, and who gets in.
// The rules are tested against a real database in production-work/phase6.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, waitFor, within } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';
import { site } from '../src/translations/site';
import { translations } from '../src/translations';
import { noteLink, noteText } from '../src/utils/notificationText';
import { actionText } from '../src/utils/adminActions';

let api;
beforeAll(async () => { api = await startBackend(); });
beforeEach(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await api.change({ contactOpen: true, contacts: [], deletions: [], freshSignIn: true, chatCases: [], admins: [{ user_id: '66666666-6666-4666-8666-666666666666', role: 'super_admin', active: true }] });
  await api.log();
});
afterEach(async () => { hide(); localStorage.clear(); await api.set({}); await signOut(); vi.restoreAllMocks(); });
afterAll(() => api.stop());

const SEND = 'POST /rest/v1/rpc/submit_contact';
const calls = async (name) => (await api.log()).filter((r) => r.p === `/rest/v1/rpc/${name}`);
const dialog = () => [...document.querySelectorAll('dialog')].at(-1);
const press = (where, name) => userEvent.click(within(where).getByRole('button', { name }));
const field = (label) => screen.findByLabelText(label);
const fill = async (values = {}) => {
  const v = { name: 'রহিম', email: 'rahim@example.test', subject: 'প্রশ্ন', message: 'ওয়েবসাইট নিয়ে একটি প্রশ্ন আছে', ...values };
  fireEvent.change(await field('আপনার নাম'), { target: { value: v.name } });
  fireEvent.change(await field('আপনার ইমেইল ঠিকানা'), { target: { value: v.email } });
  fireEvent.change(await field('বিষয়'), { target: { value: v.subject } });
  fireEvent.change(await field('বার্তা'), { target: { value: v.message } });
};
const send = () => userEvent.click(screen.getByRole('button', { name: /বার্তা পাঠান/ }));

it('words: both languages have the same texts, and one for every state the database knows', () => {
  expect(Object.keys(site.bn)).toEqual(Object.keys(site.en));
  for (const lang of ['en', 'bn']) {
    const keys = [
      ...['no_destination', 'queued', 'sending', 'accepted', 'failed', 'delivered'].map((s) => `mail_${s}`),
      ...['requested', 'under_review', 'info_needed', 'withdrawn', 'rejected', 'approved', 'completed'].flatMap((s) => [`del_${s}`, `deletion_${s}`]),
      ...['new', 'in_progress', 'resolved'].map((s) => `contact_${s}`),
      ...['appointments', 'follow_up_chats', 'booking_requests', 'refunds', 'payments_under_way', 'payments_on_hold', 'payment_disputes', 'open_balances', 'last_super_admin', 'unknown_bookings', 'lawyer_earnings', 'bookings', 'payments', 'chats', 'messages', 'documents'].map((s) => `fact_${s}`),
    ];
    for (const key of keys) expect(translations[lang][key], key).toBeTruthy();
    const t = (k) => translations[lang][k] ?? k;
    for (const kind of ['contact_received', 'deletion_to_review', 'deletion_approved', 'deletion_rejected', 'deletion_info_needed', 'chat_to_decide', 'chat_waits', 'chat_allow', 'chat_read_only']) expect(noteText({ kind, other_name: 'X' }, t), kind).not.toBe(t('note_other'));
    for (const a of ['chat_allow', 'chat_read_only', 'contact_in_progress', 'contact_resolved', 'contact_mail_retry', 'deletion_under_review', 'deletion_info_needed', 'deletion_approved', 'deletion_rejected']) expect(actionText(a, t), a).not.toBe(a);
  }
  expect(['chat_to_decide', 'contact_received', 'deletion_to_review', 'deletion_approved'].map((kind) => noteLink({ kind }, 'admin'))).toEqual(['/admin/chat-decisions', '/admin/contacts?status=new', '/admin/deletion-requests', '/account/delete']);
});

describe('contact form', () => {
  it('shows the number only after the message is stored, and is empty for the next one', async () => {
    await show('/contact');
    await fill();
    await send();
    expect(await screen.findByText('CT-0000000001')).toBeTruthy();
    const [sent] = await calls('submit_contact');
    expect(sent.b).toMatchObject({ p_name: 'রহিম', p_language: 'bn', p_website: null, p_request_key: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    await userEvent.click(screen.getByText('আরেকটি বার্তা লিখুন'));
    expect((await field('বার্তা')).value).toBe('');
    expect(JSON.stringify(localStorage) + JSON.stringify(sessionStorage)).not.toContain('রহিম');
  });

  it('two quick clicks send one message', async () => {
    await api.set({ delay: { [SEND]: 200 } });
    await show('/contact');
    await fill();
    const form = screen.getByRole('button', { name: /বার্তা পাঠান/ }).closest('form');
    fireEvent.submit(form);
    fireEvent.submit(form);
    await screen.findByText('CT-0000000001');
    expect(await calls('submit_contact')).toHaveLength(1);
  });

  it('a lost answer keeps the text, and the next try has the same key; a changed text gets a new one', async () => {
    await show('/contact');
    await fill();
    await api.set({ fail: { [SEND]: 'network' } });
    await send();
    expect((await screen.findByRole('alert')).textContent).toContain('আপনার লেখা এখানেই আছে');
    expect(screen.queryByText(/^CT-/)).toBeNull();
    await send();
    await screen.findByRole('alert');
    fireEvent.change(await field('বার্তা'), { target: { value: 'অন্য একটি লম্বা প্রশ্ন আছে আমার' } });
    await api.set({});
    await send();
    await screen.findByText('CT-0000000001');
    const keys = (await calls('submit_contact')).map((c) => c.b.p_request_key);
    expect(keys).toHaveLength(3);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it('names what is wrong, next to the field, and sends nothing', async () => {
    await show('/contact');
    await fill({ name: ' ', email: 'rahim@', message: 'ছোট' });
    await send();
    for (const label of ['আপনার নাম', 'আপনার ইমেইল ঠিকানা', 'বার্তা']) {
      const input = await field(label);
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(document.getElementById(input.getAttribute('aria-describedby').split(' ')[0]).textContent).toMatch(/লিখুন/);
    }
    expect(document.activeElement.id).toBe('name');
    expect(await calls('submit_contact')).toHaveLength(0);
    await fill({ email: 'a@bad.test' }); // refused by the database only
    await send();
    await waitFor(async () => expect((await field('আপনার ইমেইল ঠিকানা')).getAttribute('aria-invalid')).toBe('true'));
  });

  it.each([['contact_too_many', /এক ঘণ্টা পরে/], ['something new', /আবার পাঠান/]])('explains %s and keeps the text', async (message, text) => {
    await api.set({ fail: { [SEND]: { status: 400, message } } });
    await show('/contact');
    await fill();
    await send();
    expect((await screen.findByRole('alert')).textContent).toMatch(text);
    expect((await field('বিষয়')).value).toBe('প্রশ্ন');
  });

  it('closed: no form, but the other ways. Not known: says so and can ask again', async () => {
    await api.change({ contactOpen: false });
    await show('/contact');
    expect(await screen.findByText(/ফর্মটি এখন খোলা নেই/)).toBeTruthy();
    expect(document.querySelector('form textarea')).toBeNull();
    expect(screen.getByRole('link', { name: /@/ }).getAttribute('href')).toMatch(/^mailto:/);
    expect(document.body.textContent).not.toMatch(/placeholder|map/i);
    hide();
    await api.set({ fail: { 'POST /rest/v1/rpc/contact_form': 500 } });
    await show('/contact');
    expect(await screen.findByText(/জানা যায়নি/)).toBeTruthy();
    await api.change({ contactOpen: true });
    await api.set({});
    await userEvent.click(screen.getByRole('button', { name: 'আবার চেষ্টা করুন' }));
    expect(await field('বার্তা')).toBeTruthy();
  });

  it('is there in English too', async () => {
    localStorage.setItem('language', 'en');
    await show('/contact');
    expect(await field('Your email address')).toBeTruthy();
    expect(screen.getByText(/do not write details of a legal case/)).toBeTruthy();
  });
});

const CONTACT = (n, more = {}) => ({ id: `0000000${n}-0000-4000-8000-000000000000`, ref: `CT-000000000${n}`, name: `Sender ${n}`, email: `s${n}@example.test`, subject: `Subject ${n}`, body: '<img src=x onerror=alert(1)> body', status: 'new', request_key: `k${n}`, created_at: '2026-12-01T00:00:00Z', history: [], mail: { status: 'no_destination', attempts: 0, last_error: null }, ...more });

describe('contact messages, admin', () => {
  it('opens one message by the link in the email, shows it as plain text and moves its status', async () => {
    await api.change({ contacts: [CONTACT(1), CONTACT(2)] });
    await signIn('admin');
    await show('/admin/contacts?q=CT-0000000002');
    await userEvent.click(await screen.findByRole('button', { name: 'CT-0000000002' }));
    expect(screen.queryByText('Sender 1')).toBeNull();
    expect(await screen.findByText(/<img src=x onerror/)).toBeTruthy();
    expect(document.querySelector('img[src="x"]')).toBeNull();
    expect(screen.getAllByText('এখানে জমা আছে। কোনো ইমেইল ঠিকানা ঠিক করা নেই').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: 'কাজ চলছে হিসেবে চিহ্নিত করুন' }));
    await screen.findByText('সিদ্ধান্ত লেখা হয়েছে।').catch(() => screen.findByRole('status'));
    expect((await calls('set_contact_status'))[0].b).toEqual({ p_id: CONTACT(2).id, p_from: 'new', p_to: 'in_progress' });
    expect((await api.db()).contacts[1].status).toBe('in_progress');
  });

  it('offers to send the email again only when it failed, and says accepted is not arrived', async () => {
    await api.change({ contacts: [CONTACT(1, { mail: { status: 'failed', attempts: 6, last_error: 'http_500' } }), CONTACT(2, { mail: { status: 'accepted', attempts: 1, last_error: null } })] });
    await signIn('admin');
    await show('/admin/contacts');
    await userEvent.click(await screen.findByRole('button', { name: 'CT-0000000002' }));
    await screen.findByText(/<img src=x/);
    expect(screen.queryByRole('button', { name: 'ইমেইল আবার পাঠান' })).toBeNull();
    expect(screen.getAllByText(/পৌঁছেছে কি না, নিশ্চিত নয়/).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: 'CT-0000000001' }));
    await userEvent.click(await screen.findByRole('button', { name: 'ইমেইল আবার পাঠান' }));
    await screen.findByText('ইমেইলটি আবার পাঠানোর অপেক্ষায় আছে।');
    expect(await calls('retry_contact_mail')).toHaveLength(1);
  });

  it.each(['client', 'lawyer'])('a %s does not get in', async (role) => {
    await api.change({ contacts: [CONTACT(1)] });
    await signIn(role);
    for (const page of ['contacts', 'chat-decisions', 'deletion-requests']) { await show(`/admin/${page}`); await new Promise((done) => setTimeout(done, 100)); hide(); }
    expect((await api.log()).filter((r) => /admin_(contact|chat|deletion)/.test(r.p))).toEqual([]);
  });
});

const CASE = (more = {}) => ({ booking_id: 'b2', can_decide: true, hold: 'partly', chat_expires_at: null, paid: { amount: 700, currency: 'BDT', environment: 'mock' }, refunds: [{ id: 'r1', amount: 200, cause: 'booking_cancelled', decision_reason: null, refunded_at: '2026-12-01T00:00:00Z', before_rule: false }], history: [], ...more });

describe('chat after a partial refund, admin', () => {
  it('needs a reason, sends the refund and decision that were on screen', async () => {
    await api.change({ chatCases: [CASE()] });
    await signIn('admin');
    await show('/admin/chat-decisions');
    await userEvent.click(await screen.findByRole('button', { name: 'অন্য বাধা না থাকলে চ্যাট চলবে' }));
    await press(dialog(), 'অন্য বাধা না থাকলে চ্যাট চলবে');
    expect(within(dialog()).getByRole('alert')).toBeTruthy();
    await userEvent.type(dialog().querySelector('textarea'), 'agreed');
    await press(dialog(), 'অন্য বাধা না থাকলে চ্যাট চলবে');
    await waitFor(async () => expect(await screen.findByText(/কিছু পাওয়া যায়নি|কোনো/)).toBeTruthy());
    const sent = await calls('decide_chat');
    expect(sent.map((c) => c.b)).toEqual([{ p_booking_id: 'b2', p_refund_case_id: 'r1', p_decision: 'allow', p_reason: 'agreed', p_last: null }]);
  });

  it('a decision somebody else made first is not overwritten', async () => {
    await api.change({ chatCases: [CASE()] });
    await signIn('admin');
    await show('/admin/chat-decisions');
    await userEvent.click(await screen.findByRole('button', { name: 'শুধু পড়া যাবে' }));
    await api.change({ chatCases: [CASE({ history: [{ id: 'd1', decision: 'allow', reason: 'x', decided_at: '2026-12-02T00:00:00Z' }] })] });
    await userEvent.type(dialog().querySelector('textarea'), 'no');
    await press(dialog(), 'শুধু পড়া যাবে');
    expect((await within(dialog()).findByRole('alert')).textContent).toMatch(/অন্য একজন অ্যাডমিন|আবার দেখুন/);
    expect((await api.db()).chatCases[0].history).toHaveLength(1);
  });

  it('offers nothing where there is nothing to decide, and only the other answer later', async () => {
    await api.change({ chatCases: [CASE({ can_decide: false, history: [{ id: 'd1', decision: 'allow', reason: 'x', decided_at: '2026-12-02T00:00:00Z' }] }), CASE({ booking_id: 'b1', history: [{ id: 'd2', decision: 'allow', reason: 'x', decided_at: '2026-12-02T00:00:00Z' }] })] });
    await signIn('admin');
    await show('/admin/chat-decisions?status=all');
    expect(await screen.findByText(/অন্য কারণে চ্যাটটি বন্ধ/)).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: 'অন্য বাধা না থাকলে চ্যাট চলবে' })).toHaveLength(0);
    expect(screen.getAllByRole('button', { name: 'শুধু পড়া যাবে' })).toHaveLength(1);
  });
});

describe('deleting an account', () => {
  it('asks, shows what is open, and can be withdrawn. Nothing is deleted', async () => {
    await signIn('client');
    await show('/account/delete');
    expect((await screen.findByText(/চলমান অ্যাপয়েন্টমেন্ট/)).textContent).toContain('1');
    await userEvent.click(screen.getByRole('button', { name: 'মোছার অনুরোধ করুন' }));
    expect(dialog().querySelector('input')).toBeNull();
    await press(dialog(), 'মোছার অনুরোধ করুন');
    expect(await screen.findByText('আপনার অনুরোধ অ্যাডমিনের অপেক্ষায় আছে।')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'অনুরোধ ফিরিয়ে নিন' }));
    await press(dialog(), 'অনুরোধ ফিরিয়ে নিন');
    expect(await screen.findByText('আপনি অনুরোধটি ফিরিয়ে নিয়েছেন।')).toBeTruthy();
    const log = await api.log();
    expect(log.filter((r) => r.m === 'DELETE')).toEqual([]);
    expect((await api.db()).clients.some((c) => c.id === IDS.client)).toBe(true);
  });

  it('after an older sign-in it wants the password again, and a wrong one asks for nothing', async () => {
    await api.change({ freshSignIn: false });
    await signIn('client');
    await show('/account/delete');
    await userEvent.click(await screen.findByRole('button', { name: 'মোছার অনুরোধ করুন' }));
    fireEvent.change(within(dialog()).getByLabelText('পাসওয়ার্ড'), { target: { value: 'wrong-pass1' } });
    await press(dialog(), 'মোছার অনুরোধ করুন');
    expect((await within(dialog()).findByRole('alert')).textContent).toBe('পাসওয়ার্ডটি সঠিক নয়।');
    expect(await calls('request_deletion')).toHaveLength(0);
    await api.change({ freshSignIn: true });
    fireEvent.change(within(dialog()).getByLabelText('পাসওয়ার্ড'), { target: { value: 'local-test-pass' } });
    await press(dialog(), 'মোছার অনুরোধ করুন');
    expect(await screen.findByText('আপনার অনুরোধ অ্যাডমিনের অপেক্ষায় আছে।')).toBeTruthy();
  });

  it('a question from the admin can be answered', async () => {
    await api.change({ deletions: [{ id: 'd1', user_id: IDS.lawyer, role: 'lawyer', status: 'info_needed', version: 3, answer: 'কোন অ্যাকাউন্ট?', created_at: '2026-12-01T00:00:00Z', history: [] }] });
    await signIn('lawyer');
    await show('/account/delete');
    expect(await screen.findByText(/কোন অ্যাকাউন্ট\?/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'আপনার উত্তর' }));
    await userEvent.type(dialog().querySelector('textarea'), 'this one');
    await press(dialog(), 'উত্তর পাঠান');
    expect(await screen.findByText('আপনার অনুরোধ অ্যাডমিনের অপেক্ষায় আছে।')).toBeTruthy();
    expect((await calls('answer_deletion_question'))[0].b).toEqual({ p_id: 'd1', p_version: 3, p_note: 'this one' });
  });

  const D = (more) => ({ id: 'd1', user_id: IDS.lawyerWithoutFee, role: 'lawyer', status: 'under_review', version: 2, answer: null, created_at: '2026-12-01T00:00:00Z', history: [], ...more });
  it('admin: a decision is a record with a reason; blocked while something is open; never about oneself', async () => {
    await api.change({ deletions: [D(), D({ id: 'd2', user_id: IDS.client, role: 'client' }), D({ id: 'd3', user_id: '66666666-6666-4666-8666-666666666666', role: 'super_admin' })] });
    await signIn('admin');
    await show('/admin/deletion-requests');
    expect(await screen.findByText(/আর কোনো সুপার অ্যাডমিন নেই/)).toBeTruthy();
    expect(screen.getByText('এখনও কিছু কাজ বাকি, তাই এখন অনুমোদন করা যাবে না।')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'অনুমোদন করুন' })).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'অনুমোদন করুন' }));
    expect(dialog().textContent).toContain('কিছু মোছা হয় না');
    await userEvent.type(dialog().querySelector('textarea'), 'checked');
    await press(dialog(), 'অনুমোদন করুন');
    await waitFor(async () => expect((await api.db()).deletions[0].status).toBe('approved'));
    expect((await api.db()).lawyers.some((l) => l.id === IDS.lawyerWithoutFee)).toBe(true);
  });

  it('only the super admin sees the requests', async () => {
    await api.change({ admins: [{ user_id: '66666666-6666-4666-8666-666666666666', role: 'admin', active: true }], deletions: [D()] });
    await signIn('admin');
    await show('/admin/contacts');
    await screen.findByRole('link', { name: 'যোগাযোগের বার্তা' });
    expect(screen.queryByRole('link', { name: 'অ্যাকাউন্ট মোছার অনুরোধ' })).toBeNull();
    hide();
    await show('/admin/deletion-requests');
    await new Promise((done) => setTimeout(done, 100));
    expect(await calls('admin_deletions')).toHaveLength(0);
  });
});
