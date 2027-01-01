// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, waitFor } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';

let api;
beforeAll(async () => {
  api = await startBackend();
});
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // 03:00 on 11 January in Dhaka, still 10 January in UTC
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-10T21:00:00Z') });
});
afterEach(async () => {
  hide();
  await api.set({});
  // One unpaid booking per lawyer is the limit, so the next test needs a free place.
  const { supabase } = await import('../src/services/supabaseClient');
  await supabase.from('bookings').update({ status: 'cancelled' }).eq('client_id', IDS.client).eq('payment_status', 'unpaid');
  await signOut();
  sessionStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
afterAll(() => api.stop());

const page = (id = IDS.lawyer) => `/lawyers/${id}/book`;
const pickDate = async (date) => fireEvent.change(await screen.findByLabelText('তারিখ বেছে নিন'), { target: { value: date } });
const slot = async (time) => {
  const button = await screen.findByRole('button', { name: new RegExp(`^${time}`) });
  await waitFor(() => expect(button.disabled).toBe(false));
  return button;
};
const pick = async (date, time) => {
  await pickDate(date);
  await userEvent.click(await slot(time));
};
const click = (name) => userEvent.click(screen.getByText(name));
const bookings = async (date) => (await api.db()).bookings.filter((b) => b.booking_date === date);

it('uses the Dhaka date as today and refuses yesterday', async () => {
  await signIn('client');
  await show(page());
  expect((await screen.findByLabelText('তারিখ বেছে নিন')).min).toBe('2027-01-11');
  await pickDate('2027-01-10');
  expect((await screen.findByRole('alert')).textContent).toMatch(/পার হয়ে গেছে/);
  expect(screen.queryByText('9:00 AM')).toBeNull();
  await click('পরে পেমেন্ট করব');
  expect(await bookings('2027-01-10')).toEqual([]);
});

it('refuses a slot that starts while the page is open', async () => {
  await signIn('client');
  await show(page());
  await pick('2027-01-11', '9:00 AM');
  vi.setSystemTime(new Date('2027-01-11T03:00:00Z')); // 09:00 in Dhaka
  await click('পরে পেমেন্ট করব');
  expect((await screen.findByRole('alert')).textContent).toMatch(/পার হয়ে গেছে/);
  expect(await bookings('2027-01-11')).toEqual([]);
});

it('creates nothing without a slot, or for a lawyer without a fee', async () => {
  await signIn('client');
  await show(page());
  await pickDate('2027-02-10');
  await slot('9:00 AM');
  await click('পরে পেমেন্ট করব');
  expect((await screen.findByRole('alert')).textContent).toMatch(/খালি সময় বেছে নিন/);
  hide();
  await show(page(IDS.lawyerWithoutFee));
  await pick('2027-02-10', '9:00 AM');
  for (const name of ['এখনই পেমেন্ট করুন', 'পরে পেমেন্ট করব']) {
    expect(screen.getByText(name).disabled).toBe(true);
    await click(name);
  }
  expect(screen.getByRole('status').textContent).toMatch(/পরামর্শ ফি ঠিক করেননি/);
  expect(await bookings('2027-02-10')).toEqual([]);
});

it('books once for a double click', async () => {
  await signIn('client');
  await show(page());
  await pick('2027-02-11', '10:00 AM');
  await api.set({ delay: { 'POST /rest/v1/rpc/create_booking': 200 } });
  await userEvent.dblClick(screen.getByText('পরে পেমেন্ট করব'));
  expect((await screen.findByRole('status')).textContent).toMatch(/অনুরোধ পাঠানো হয়েছে/);
  expect(await bookings('2027-02-11')).toHaveLength(1);
  await waitFor(() => expect(screen.getByText(/খালি নেই/)).toBeTruthy());
});

it('does not treat an unknown answer as a free slot', async () => {
  await signIn('client');
  await show(page());
  await pick('2027-02-12', '9:00 AM');
  await api.set({ fail: { 'POST /rest/v1/rpc/create_booking': 500, 'POST /rest/v1/rpc/occupied_slots': 500 } });
  await click('পরে পেমেন্ট করব');
  expect((await screen.findByRole('alert')).textContent).toMatch(/বুকিং হয়নি/);
  await pickDate('2027-02-13');
  expect((await screen.findByRole('alert')).textContent).toMatch(/খালি আছে তা জানা যায়নি/);
  expect(await bookings('2027-02-12')).toEqual([]);
});

it('says the booking exists when only the payment page fails', async () => {
  await signIn('client');
  await show(page());
  await pick('2027-02-14', '9:00 AM');
  await click('এখনই পেমেন্ট করুন');
  expect((await screen.findByRole('alert')).textContent).toMatch(/অনুরোধ জমা হয়েছে/);
  expect(await bookings('2027-02-14')).toHaveLength(1);
});

it('keeps the chosen slot while a guest logs in', async () => {
  await show(page());
  await pick('2027-02-15', '3:00 PM');
  await click('পরে পেমেন্ট করব');
  await waitFor(() => expect(window.location.pathname).toBe('/client-login'));
  await waitFor(() => expect(document.querySelector('[name=email]')).not.toBeNull());
  await userEvent.type(document.querySelector('[name=email]'), 'client@example.test');
  await userEvent.type(document.querySelector('[name=password]'), 'local-test-pass');
  await userEvent.click(document.querySelector('form [type=submit]'));
  await waitFor(() => expect(screen.getByLabelText('তারিখ বেছে নিন').value).toBe('2027-02-15'));
  expect(await bookings('2027-02-15')).toEqual([]); // nothing is booked without a new click
  await slot('3:00 PM');
  await click('পরে পেমেন্ট করব');
  await screen.findByRole('status');
  expect((await bookings('2027-02-15'))[0]).toMatchObject({ booking_time: '3:00 PM', client_id: IDS.client, payment_status: 'unpaid' });
});

it('shows the slots of the date chosen last, not of the slowest answer', async () => {
  await signIn('client');
  await show(page());
  await api.set({ delay: { 'POST /rest/v1/rpc/occupied_slots': 400 } });
  await pickDate('2027-02-01'); // 9:00 AM is taken on this date
  await new Promise((done) => setTimeout(done, 100));
  await api.set({});
  await pickDate('2027-02-08');
  await slot('9:00 AM');
  await new Promise((done) => setTimeout(done, 500));
  expect((await slot('9:00 AM')).textContent).not.toMatch(/খালি নেই/);
});
