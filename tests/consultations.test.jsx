// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { waitFor, within } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';
import { formatLeft, stateNow, timeLeft } from '../src/utils/chatState';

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

const change = async (id, values) => {
  const { supabase } = await import('../src/services/supabaseClient');
  await supabase.from('bookings').update(values).eq('id', id);
};
const DAY = 864e5;
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const box = () => screen.queryByPlaceholderText('বার্তা লিখুন...');
const chat = `/chat/${IDS.conversation}`;

it('measures the follow-up with the clock of the server', () => {
  const row = { chat_state: 'follow_up', checked_at: '2027-01-08T10:00:00Z', chat_expires_at: '2027-01-08T10:00:10Z' };
  const read = 5_000_000; // this device's clock is decades off
  expect(timeLeft(row, read, read + 4000)).toBe(6000);
  expect(stateNow(row, read, read + 9999)).toBe('follow_up');
  expect(stateNow(row, read, read + 10_000)).toBe('expired');
  expect(stateNow({ chat_state: 'open' }, read, read + 10 * DAY)).toBe('open');
  expect(formatLeft(6.5 * DAY, 'en')).toBe('6 days 12 hours');
  expect(formatLeft(36e5 + 6e4, 'en')).toBe('1 hour 1 minute');
  expect(formatLeft(1, 'bn')).toBe('১ মিনিট');
});

it('accepting and paying are shown as two separate facts', async () => {
  await change('b1', { payment_status: 'paid', payment_verified_at: ago(0) });
  await signIn('client');
  await show('/profile');
  const row = () => within(document.body).getByText('2027-02-01').closest('article');
  await screen.findByText('2027-02-01');
  expect(row().textContent).toMatch(/পেমেন্ট যাচাই হয়েছে/);
  expect(row().textContent).toMatch(/আইনজীবীর উত্তরের অপেক্ষায়/);
  expect(row().querySelector('a[href^="/chat"]')).toBeNull();
  hide();
  await signOut();

  await signIn('lawyer');
  await show('/lawyer/bookings');
  await userEvent.click(await screen.findByText('গ্রহণ করুন'));
  await userEvent.click(within(document.querySelector('dialog')).getByText('গ্রহণ করুন'));
  await waitFor(() => expect(row().querySelector('a[href^="/chat"]')).toBeTruthy());
});

it('a successful payment does not claim that the booking is accepted', async () => {
  await signIn('client');
  await show('/profile?payment=success&booking_id=b1');
  expect((await screen.findByText(/যাচাইয়ের আগে কিছুই নিশ্চিত নয়/))).toBeTruthy();
  await waitFor(() => expect(window.location.search).toBe('')); // a refresh does not repeat it
  hide();
  await change('b1', { status: 'pending', payment_status: 'paid', payment_verified_at: ago(0) });
  await show('/profile?payment=success&booking_id=b1');
  expect(await screen.findByText(/আইনজীবীকে এখনো বুকিং গ্রহণ করতে হবে/)).toBeTruthy();
});

it('the lawyer sees names, never contact details', async () => {
  await signIn('lawyer');
  for (const [page, view] of [['/lawyer/bookings'], ['/payments'], ['/dashboard', 'clients'], ['/dashboard', 'consultations'], ['/dashboard', 'messages']]) {
    await show(page, { state: { view } });
    await screen.findAllByText(/Test Client/);
    expect(document.body.textContent).not.toMatch(/client2?@example\.test|\b000\b/);
    hide();
  }
});

it('only the lawyer can complete, and only after the start', async () => {
  await change('b2', { booking_date: '2099-01-01' });
  await signIn('lawyer');
  await show('/dashboard', { state: { view: 'consultations' } });
  await screen.findByText('2099-01-01');
  expect(screen.queryByText('সম্পন্ন হিসেবে চিহ্নিত করুন')).toBeNull();
  hide();
  await change('b2', { booking_date: '2026-12-01' });
  await show('/dashboard', { state: { view: 'consultations' } });
  // Started only when the lawyer says so
  await userEvent.click(await screen.findByText('পরামর্শ শুরু করুন'));
  await userEvent.click(within(document.querySelector('dialog')).getByText('পরামর্শ শুরু করুন', { selector: 'button' }));
  await screen.findByText('পরামর্শ চলছে');
  await userEvent.click(screen.getByText('সম্পন্ন হিসেবে চিহ্নিত করুন'));
  await userEvent.click(within(document.querySelector('dialog')).getByText('সম্পন্ন হিসেবে চিহ্নিত করুন', { selector: 'button' }));
  await screen.findByText('ফলো-আপ চ্যাট চালু');
  expect(screen.getByText(/বাকি সময়/).textContent).toMatch(/৭ দিন|৬ দিন ২৩ ঘণ্টা/);
});

it('a follow-up that ends while the chat is open closes the form and keeps the history', async () => {
  await change('b2', { consultation_completed_at: ago(7 * DAY - 2500) });
  await signIn('client');
  await show(chat);
  await waitFor(() => expect(box()).toBeTruthy());
  await waitFor(() => expect(box()).toBeNull(), { timeout: 5000 });
  expect(screen.getByText(/পরের ৭ দিন শেষ/)).toBeTruthy();
  expect(screen.getByText('hello')).toBeTruthy();
  expect(screen.getByText('আবার বুক করুন').getAttribute('href')).toBe(`/lawyers/${IDS.lawyer}/book`);
  await change('b2', { consultation_completed_at: null });
});

it('a message the database refuses is not shown as sent', async () => {
  await signIn('client');
  await show(chat);
  await waitFor(() => expect(box()).toBeTruthy());
  await userEvent.type(box(), 'too late');
  await api.set({ fail: { 'POST /rest/v1/messages': { status: 403, code: '42501', message: 'new row violates row-level security policy' } } });
  await userEvent.click(screen.getByText('পাঠান'));
  expect((await screen.findByRole('alert')).textContent).toMatch(/কিছু পাঠানো হয়নি/);
  expect(box().value).toBe('too late');
});

it('an answer lost on the way does not store the message twice', async () => {
  await signIn('client');
  await show(chat);
  await waitFor(() => expect(box()).toBeTruthy());
  await userEvent.type(box(), 'exactly one');
  const real = globalThis.fetch;
  let lost = false;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const answer = await real(url, init);
    if (!lost && init?.method === 'POST' && new URL(url).pathname === '/rest/v1/messages') {
      lost = true;
      throw new TypeError('connection lost');
    }
    return answer;
  });
  await userEvent.click(screen.getByText('পাঠান'));
  await screen.findByRole('alert');
  expect(lost).toBe(true);
  await userEvent.click(await screen.findByText('পাঠান'));
  await waitFor(() => expect(box().value).toBe(''));
  await screen.findByText(/পাঠানো হয়েছে/);
  expect((await api.db()).messages.filter((m) => m.content === 'exactly one')).toHaveLength(1);
});

it.each([['notes.exe', 10, /PDF, JPG/], ['big.pdf', 10 * 1024 * 1024 + 1, /১০ MB/]])('refuses %s before uploading', async (name, size, message) => {
  await signIn('client');
  await show(chat);
  await waitFor(() => expect(box()).toBeTruthy());
  const file = new File(['x'], name);
  Object.defineProperty(file, 'size', { value: size });
  await userEvent.setup({ applyAccept: false }).upload(document.querySelector('input[type=file]'), file);
  expect((await screen.findByRole('alert')).textContent).toMatch(message);
  expect(screen.queryByText(/যোগ করা হয়েছে:/)).toBeNull();
});
