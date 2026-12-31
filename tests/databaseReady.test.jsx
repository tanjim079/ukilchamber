// @vitest-environment jsdom
// Things the pages must already do before the database rules are tightened.
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend } from './helpers';

let api;
beforeAll(async () => {
  api = await startBackend();
});
beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(async () => {
  hide();
  await api.set({});
  await signOut();
  vi.restoreAllMocks();
});
afterAll(() => api.stop());

const lawyerReads = async () =>
  (await api.log()).filter((r) => r.m === 'GET' && r.p === '/rest/v1/lawyers').map((r) => new URLSearchParams(r.s).get('select'));

it.each([['/lawyers'], [`/lawyers/${IDS.lawyer}`], [`/lawyers/${IDS.lawyer}/book`]])(
  '%s never asks for the email or phone of a lawyer',
  async (path) => {
    await api.log();
    await show(path);
    await screen.findAllByText(/700|Test Lawyer/);
    const reads = await lawyerReads();
    expect(reads.length).toBeGreaterThan(0);
    for (const columns of reads) expect(columns).not.toMatch(/\*|email|phone/);
  }
);

it('two tabs opening the same chat end up in the same conversation', async () => {
  await signIn('client');
  const { getOrCreateConversation } = await import('../src/services/chatService');
  await api.set({ delay: { 'GET /rest/v1/conversations': 100 } });
  const [a, b] = await Promise.all([1, 2].map(() => getOrCreateConversation(IDS.client, IDS.lawyerWithoutFee)));
  expect(a.id).toBe(b.id);
  const same = (await api.db()).conversations.filter((c) => c.lawyer_id === IDS.lawyerWithoutFee);
  expect(same).toHaveLength(1);
});

it('the menu of a lawyer loads without a failed request', async () => {
  await signIn('lawyer');
  const real = globalThis.fetch;
  const statuses = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (...args) => {
    const answer = await real(...args);
    statuses.push(answer.status);
    return answer;
  });
  await show('/faq');
  await waitFor(() => expect(document.querySelector('a[href="/dashboard"]')).toBeTruthy());
  expect(statuses.length).toBeGreaterThan(1);
  expect(statuses.filter((s) => s >= 400)).toEqual([]);
});

it('a returning Google user keeps the existing profile row', async () => {
  await signIn('lawyer');
  const row = async () => (await api.db()).lawyers.find((l) => l.id === IDS.lawyer);
  const before = await row();
  await api.log();
  await show('/auth/callback?role=lawyer');
  await waitFor(() => expect(window.location.pathname).toBe('/dashboard'));
  const sent = (await api.log()).find((r) => r.m === 'POST' && r.p === '/rest/v1/lawyers');
  expect(sent.b).toEqual({ id: IDS.lawyer, email: 'lawyer@example.test' });
  expect(sent.prefer).toContain('ignore-duplicates');
  expect(await row()).toEqual(before);
});

it('a hold released by the server shows as expired and cannot be paid', async () => {
  await signIn('client');
  const { supabase } = await import('../src/services/supabaseClient');
  await supabase.from('bookings').insert({
    lawyer_id: IDS.lawyer, client_id: IDS.client, client_name: 'client@example.test', lawyer_name: 'Released Hold',
    booking_date: '2027-06-01', booking_time: '9:00 AM', status: 'expired', payment_status: 'unpaid',
  });
  await show('/profile');
  const row = (await screen.findByText('Released Hold')).closest('tr');
  expect(row.textContent).toMatch(/Time Expired/);
  expect(row.querySelector('button')).toBeNull();
});
