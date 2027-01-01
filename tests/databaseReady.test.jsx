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
  expect(statuses.length).toBeGreaterThan(0); // one request tells the role, where it took two
  expect(statuses.filter((s) => s >= 400)).toEqual([]);
});

it('a returning Google user keeps the existing profile row', async () => {
  await signIn('lawyer');
  const row = async () => (await api.db()).lawyers.find((l) => l.id === IDS.lawyer);
  const before = await row();
  await api.log();
  await show('/auth/callback?role=client');
  await waitFor(() => expect(window.location.pathname).toBe('/dashboard'));
  // The profile is not even touched any more, whichever login page was used.
  const writes = (await api.log()).filter((r) => r.p === '/rest/v1/lawyers' || r.p.includes('register_profile'));
  expect(writes.filter((r) => r.m !== 'GET')).toEqual([]);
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
  const row = (await screen.findByText('2027-06-01')).closest('article');
  expect(row.textContent).toMatch(/মেয়াদ শেষ/);
  expect([...row.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['বিস্তারিত দেখুন']);
});
