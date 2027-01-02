// @vitest-environment jsdom
// The pages against the mock: which action calls which function, and what is shown after.
// The rules themselves are tested against a real database.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, waitFor, within } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';
import { bookingNow, payTimeLeft } from '../src/utils/bookingState';
import { hoursProblem, outsideHours, toSlot } from '../src/utils/availability';
import { noteLink, noteText } from '../src/utils/notificationText';
import { returnMessage } from '../src/utils/paymentReturn';
import { translations } from '../src/translations';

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
const FRESH = { status: 'pending', payment_status: 'unpaid', payment_verified_at: null, accepted_at: null, booking_date: '2099-02-01', consultation_started_at: null, consultation_completed_at: null };
const PAID = { ...FRESH, status: 'accepted', payment_status: 'paid', payment_verified_at: '2026-01-01T00:00:00Z', accepted_at: '2026-01-01T00:00:00Z', booking_date: '2099-02-02' };
const reset = () => Promise.all([change('b1', { ...FRESH, created_at: new Date().toISOString() }), change('b2', PAID)]);
const card = async (date) => (await screen.findByText(date, { selector: 'dd' })).closest('article');
const press = async (where, name) => userEvent.click(within(where).getByRole('button', { name }));
const dialog = () => document.querySelector('dialog');
const calls = async (name) => (await api.log()).filter((r) => r.p === `/rest/v1/rpc/${name}`);
const booking = async (id) => (await api.db()).bookings.find((b) => b.id === id);

describe('rules the pages mirror', () => {
  const row = { booking_state: 'accepted', checked_at: '2027-01-01T10:00:00Z', payment_deadline_at: '2027-01-01T10:00:05Z', can_pay: true };

  it('counts down with the clock of the server and stops exactly at the deadline', () => {
    const read = 1000; // this device believes it is 1970
    expect(payTimeLeft(row, read, read + 4999)).toBe(1);
    expect(bookingNow(row, read, read + 4999)).toBe(row);
    expect(bookingNow(row, read, read + 5000)).toMatchObject({ booking_state: 'expired', can_pay: false });
    expect(payTimeLeft({ ...row, booking_state: 'confirmed' }, read, read)).toBeNull();
    expect(payTimeLeft({ ...row, payment_deadline_at: null }, read, read)).toBeNull();
  });

  it('never calls a payment successful because the address says so', () => {
    expect(returnMessage('success', null, true)).toMatchObject({ type: 'info', key: 'payReturnWaiting' });
    expect(returnMessage('success', { payment_state: 'unpaid' }, false)).toMatchObject({ type: 'info', key: 'payReturnLate' });
    expect(returnMessage('success', { payment_state: 'recorded' }, false).type).toBe('info');
    expect(returnMessage('success', { payment_state: 'verified', booking_state: 'pending' }).key).toBe('payReturnVerified');
    expect(returnMessage('success', { payment_state: 'verified', booking_state: 'confirmed' }).key).toBe('payReturnConfirmed');
    expect(returnMessage('failed', { payment_state: 'verified', booking_state: 'pending' }).type).toBe('success'); // the record wins
    expect(returnMessage('failed', { payment_state: 'unpaid' }).type).toBe('error');
    expect(returnMessage('success', { payment_state: 'refund_pending' }).key).toBe('payReturnReview');
    expect(returnMessage('something', null).key).toBe('payReturnProblem');
  });

  it('finds overlapping hours only where a length is set', () => {
    expect(toSlot('00:05')).toBe('12:05 AM');
    expect(toSlot('12:30')).toBe('12:30 PM');
    expect(toSlot('24:00')).toBeNull();
    const day = { Monday: ['10:30 AM', '10:00 AM'] };
    expect(hoursProblem(day, '')).toBeNull();
    expect(hoursProblem(day, 30)).toBeNull();
    expect(hoursProblem(day, 31)).toBe('slotsOverlap');
    expect(hoursProblem({ Monday: ['9:00 AM', '09:00 AM'] }, '')).toBe('slotsOverlap');
    expect(hoursProblem({ Monday: ['noon'] }, '')).toBe('slotsUnreadable');
    expect(hoursProblem({}, 4)).toBe('lengthInvalid');
    expect(hoursProblem({}, 30.5)).toBe('lengthInvalid');
    const monday = { booking_date: '2027-02-01', booking_time: '10:00 AM' };
    expect(outsideHours([monday], day)).toEqual([]);
    expect(outsideHours([monday], { Monday: ['9:00 AM'] })).toEqual([monday]);
  });

  it('has a sentence in both languages for every kind of notification the database sends', () => {
    const kinds = ['booking_requested', 'booking_accepted', 'booking_rejected', 'booking_cancelled', 'booking_expired', 'booking_confirmed', 'payment_verified',
      'payment_deadline', 'consultation_upcoming', 'consultation_completed', 'completion_reminder', 'follow_up_ending', 'follow_up_ended', 'reschedule_requested',
      'reschedule_approved', 'reschedule_rejected', 'reschedule_failed', 'cancellation_requested', 'cancellation_rejected', 'cancellation_to_review', 'refund_requested',
      'refund_approved', 'refund_rejected', 'refund_refunded', 'refund_to_review', 'completion_to_review', 'lawyer_to_review', 'identity_changed', 'lawyer_approved', 'lawyer_rejected', 'lawyer_suspended'];
    for (const words of Object.values(translations)) {
      const t = (key) => words[key] || key;
      for (const kind of kinds) {
        const text = noteText({ kind, other_name: 'X' }, t);
        expect(text, kind).not.toBe(t('note_other'));
        expect(text, kind).not.toMatch(/[{}]/);
      }
      expect(noteText({ kind: 'from_the_future' }, t)).toBe(t('note_other'));
    }
    expect(noteLink({ kind: 'booking_accepted', booking_id: 'b', ref: 'UC-1' }, 'client')).toBe('/profile?q=UC-1');
    expect(noteLink({ kind: 'refund_to_review' }, 'admin')).toBe('/admin/refund-requests');
  });
});

describe('client', () => {
  beforeEach(async () => {
    await reset();
    await signIn('client');
  });

  it('sees both bookings with their own actions, and the details with the history', async () => {
    await show('/profile');
    const pending = await card('2099-02-01'), confirmed = await card('2099-02-02');
    expect(pending.textContent).toMatch(/পেমেন্টের বাকি সময়: (৩ ঘণ্টা|২ ঘণ্টা ৫৯ মিনিট)/);
    expect(within(pending).queryByRole('button', { name: 'অন্য সময়ের অনুরোধ করুন' })).toBeNull();
    expect(within(confirmed).queryByRole('button', { name: 'এখনই পেমেন্ট করুন' })).toBeNull();
    expect(within(confirmed).getByText('নিশ্চিত')).toBeTruthy();
    await press(pending, 'বিস্তারিত দেখুন');
    expect(await within(dialog()).findByText(/কোনো ইতিহাস লিপিবদ্ধ নেই/)).toBeTruthy();
  });

  it('an unpaid booking is cancelled at once, a paid one only asks', async () => {
    await show('/profile');
    await press(await card('2099-02-01'), 'বুকিং বাতিল করুন');
    await press(dialog(), 'বুকিং বাতিল করুন');
    await screen.findByText('বুকিং বাতিল হয়েছে।');
    expect((await booking('b1')).status).toBe('cancelled');

    await press(await card('2099-02-02'), 'বাতিলের অনুরোধ করুন');
    await press(dialog(), 'বাতিলের অনুরোধ করুন');
    expect(within(dialog()).getByText(/কারণ লিখুন/)).toBeTruthy(); // not sent without a reason
    await userEvent.type(dialog().querySelector('textarea'), 'I am ill');
    await press(dialog(), 'বাতিলের অনুরোধ করুন');
    await screen.findByText(/অ্যাডমিন পর্যালোচনা করবেন/);
    expect((await booking('b2')).status).toBe('accepted');
  });

  it('asks for another time and keeps the current one', async () => {
    await change('b1', { ...PAID, booking_date: '2099-02-01' });
    await show('/profile');
    await press(await card('2099-02-01'), 'অন্য সময়ের অনুরোধ করুন');
    fireEvent.change(await within(dialog()).findByLabelText('তারিখ বেছে নিন'), { target: { value: '2099-03-02' } });
    const time = await within(dialog()).findByRole('button', { name: /^3:00 PM/ });
    await waitFor(() => expect(time.disabled).toBe(false));
    await userEvent.click(time);
    await press(dialog(), 'অনুরোধ পাঠান');
    await screen.findByText(/অনুরোধ পাঠানো হয়েছে/);
    expect(await booking('b1')).toMatchObject({ booking_date: '2099-02-01' });
    // The list is read again after the message appears, so the new time may come a moment later.
    await waitFor(async () => expect((await card('2099-02-01')).textContent).toMatch(/2099-03-02, 3:00 PM/));
  });

  it('stays honest when the payment page does not open, and never sends the amount itself', async () => {
    await show('/profile');
    await api.log();
    await press(await card('2099-02-01'), 'এখনই পেমেন্ট করুন');
    expect((await screen.findByText(/পেমেন্ট পাতা খোলেনি/))).toBeTruthy();
    const log = await api.log();
    const order = log.map((r) => r.p).filter((p) => /start_payment|initiate/.test(p));
    expect(order).toEqual(['/rest/v1/rpc/start_payment', '/functions/v1/initiate-payment']);
    expect(log.find((r) => r.p.endsWith('start_payment')).b).toEqual({ p_booking_id: 'b1' });
  });

  it('a refused payment never reaches the payment service', async () => {
    await show('/profile');
    const row = await card('2099-02-01');
    await api.set({ fail: { 'POST /rest/v1/rpc/start_payment': { status: 400, message: 'booking_expired' } } });
    await api.log();
    await press(row, 'এখনই পেমেন্ট করুন');
    await screen.findByRole('alert');
    expect((await api.log()).some((r) => r.p.includes('initiate-payment'))).toBe(false);
  });

  it('an expired booking shows no way to pay', async () => {
    await change('b1', { created_at: new Date(Date.now() - 108e5).toISOString() });
    await show('/profile');
    const row = await card('2099-02-01');
    expect(row.textContent).toMatch(/মেয়াদ শেষ/);
    expect(within(row).queryByRole('button', { name: 'এখনই পেমেন্ট করুন' })).toBeNull();
  });

  it('filters and pages on the server, and keeps them in the address', async () => {
    await show('/profile?status=confirmed');
    await card('2099-02-02');
    expect(screen.queryByText('2099-02-01', { selector: 'dd' })).toBeNull();
    await api.log();
    fireEvent.change(screen.getByLabelText('পেমেন্ট'), { target: { value: 'unpaid' } });
    await screen.findByText('এখানে কোনো বুকিং নেই।');
    expect(window.location.search).toContain('money=unpaid');
    expect((await calls('my_bookings'))[0].b).toMatchObject({ p_view: 'confirmed', p_payment: 'unpaid', p_limit: 10, p_offset: 0 });
  });

  it('explains the limit for unpaid bookings and leads to them', async () => {
    await show(`/lawyers/${IDS.lawyer}/book`);
    fireEvent.change(await screen.findByLabelText('তারিখ বেছে নিন'), { target: { value: '2099-03-03' } });
    const time = await screen.findByRole('button', { name: /^9:00 AM/ });
    await waitFor(() => expect(time.disabled).toBe(false));
    await userEvent.click(time);
    expect(screen.getByText('বুকিং মিলিয়ে নিন').closest('section').textContent).toMatch(/2099-03-03.*9:00 AM.*700 BDT/);
    await userEvent.click(screen.getByText('পরে পেমেন্ট করব'));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/একটি অপরিশোধিত বুকিং আগেই আছে/);
    await waitFor(() => expect(alert.textContent).toMatch(/পেমেন্টের বাকি সময়/));
    expect(alert.querySelector('a').getAttribute('href')).toBe('/profile');
    expect((await api.db()).bookings.some((b) => b.booking_date === '2099-03-03')).toBe(false);
  });

  it('uses one key for both attempts after a lost answer, so only one booking exists', async () => {
    await change('b1', { status: 'rejected' });
    await show(`/lawyers/${IDS.lawyer}/book`);
    fireEvent.change(await screen.findByLabelText('তারিখ বেছে নিন'), { target: { value: '2099-03-04' } });
    const time = await screen.findByRole('button', { name: /^9:00 AM/ });
    await waitFor(() => expect(time.disabled).toBe(false));
    await userEvent.click(time);
    const real = globalThis.fetch;
    let lost = false;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const answer = await real(url, init);
      if (!lost && String(url).endsWith('/rpc/create_booking')) {
        lost = true;
        throw new TypeError('connection lost');
      }
      return answer;
    });
    await userEvent.click(screen.getByText('পরে পেমেন্ট করব'));
    await screen.findByRole('alert');
    await userEvent.click(screen.getByText('পরে পেমেন্ট করব'));
    await screen.findByText(/অনুরোধ পাঠানো হয়েছে/);
    expect(lost).toBe(true);
    expect((await api.db()).bookings.filter((b) => b.booking_date === '2099-03-04')).toHaveLength(1);
  });
});

describe('lawyer', () => {
  beforeEach(async () => {
    await reset();
    await signIn('lawyer');
  });

  it('rejects with a reason that the client can read', async () => {
    await show('/lawyer/bookings?status=pending');
    await press(await card('2099-02-01'), 'প্রত্যাখ্যান করুন');
    await userEvent.type(dialog().querySelector('textarea'), 'In court that day');
    await press(dialog(), 'প্রত্যাখ্যান করুন');
    await screen.findByText('বুকিং প্রত্যাখ্যান করা হয়েছে।');
    expect(await booking('b1')).toMatchObject({ status: 'rejected', status_reason: 'In court that day' });
  });

  it('a start before the appointment is not offered', async () => {
    await show('/lawyer/bookings');
    const row = await card('2099-02-02');
    for (const name of ['পরামর্শ শুরু করুন', 'সম্পন্ন হিসেবে চিহ্নিত করুন']) expect(within(row).queryByRole('button', { name })).toBeNull();
  });

  it('shows settled money as unknown, never as zero', async () => {
    await show('/payments');
    expect((await screen.findByText('আপনাকে দেওয়া হয়েছে')).parentElement.textContent).not.toMatch(/0 BDT/);
    expect(screen.getByText('নিশ্চিত, এখনো সম্পন্ন হয়নি').parentElement.textContent).toMatch(/700 BDT/);
    expect(screen.getByText('সম্পন্ন পরামর্শ থেকে').parentElement.textContent).toMatch(/^সম্পন্ন পরামর্শ থেকে0 BDT/);
  });

  it('plans leave and says how many bookings stay inside it', async () => {
    await show('/lawyer/edit-profile');
    await screen.findByText('ছুটি ও বন্ধ সময়');
    const form = screen.getByText('পুরো দিন').closest('form');
    fireEvent.change(within(form).getByLabelText('শুরুর তারিখ'), { target: { value: '2099-02-01' } });
    fireEvent.change(within(form).getByLabelText('শেষ তারিখ'), { target: { value: '2099-02-02' } });
    await press(form, 'যোগ করুন');
    expect((await screen.findByText(/থেকে যাচ্ছে: 2/))).toBeTruthy();
    await userEvent.click(await screen.findByText('মুছুন'));
    await screen.findByText('কোনো ছুটি বা বন্ধ সময় ঠিক করা নেই।');
  });

  it('warns about bookings outside new weekly hours and refuses overlapping ones', async () => {
    await show('/lawyer/edit-profile');
    const sunday = (await screen.findByText('রবিবার')).closest('fieldset'); // 2099-02-01
    await press(sunday, '9:00 AM');
    await userEvent.click(screen.getByText('প্রোফাইল সংরক্ষণ করুন'));
    expect((await screen.findByText(/নতুন সময়ের বাইরে/)).textContent).toMatch(/2099-02-01/);
    fireEvent.change(screen.getByLabelText('একটি পরামর্শ কত মিনিটের'), { target: { value: '90' } });
    await userEvent.click(screen.getByText('প্রোফাইল সংরক্ষণ করুন'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/মিলে যাচ্ছে/);
  });

  it('reads notifications and marks them', async () => {
    await show('/lawyer/bookings');
    const bell = await screen.findByRole('button', { name: /নোটিফিকেশন: \d+ টি/ });
    await userEvent.click(bell);
    await userEvent.click(screen.getByText('সব পড়া হয়েছে'));
    await screen.findByRole('button', { name: 'নোটিফিকেশন' });
    expect((await api.db()).notifications.filter((n) => n.user_id === IDS.lawyer && !n.read)).toEqual([]);
  });
});

describe('admin', () => {
  const ask = async () => {
    await reset();
    await signIn('client');
    const { supabase } = await import('../src/services/supabaseClient');
    await supabase.rpc('cancel_booking', { p_booking_id: 'b2', p_reason: 'Ill' });
    await signOut();
    await signIn('admin');
  };

  it('approves a cancellation, then decides about the refund, and no money moves', async () => {
    await ask();
    await show('/admin/cancellation-requests');
    await userEvent.click(await screen.findByText('বাতিল অনুমোদন করুন'));
    await userEvent.type(dialog().querySelector('textarea'), 'Fine');
    await press(dialog(), 'বাতিল অনুমোদন করুন');
    await screen.findByText('সিদ্ধান্ত লিপিবদ্ধ হয়েছে।');
    expect((await booking('b2')).status).toBe('cancelled');
    hide();

    await show('/admin/refund-requests?status=requested');
    await api.log();
    await userEvent.click(await screen.findByText('পর্যালোচনা শুরু করুন'));
    await press(dialog(), 'পর্যালোচনা শুরু করুন');
    await waitFor(() => expect(screen.queryByText('পর্যালোচনা শুরু করুন')).toBeNull());
    hide();
    await show('/admin/refund-requests');
    await userEvent.click(await screen.findByText('রিফান্ড অনুমোদন করুন'));
    fireEvent.change(dialog().querySelector('input[type=number]'), { target: { value: '9999' } });
    await userEvent.type(dialog().querySelector('textarea'), 'Cancelled in time');
    await press(dialog(), 'রিফান্ড অনুমোদন করুন');
    expect(await within(dialog()).findByText(/পেমেন্টের সমান বা কম/)).toBeTruthy();
    fireEvent.change(dialog().querySelector('input[type=number]'), { target: { value: '700' } });
    await press(dialog(), 'রিফান্ড অনুমোদন করুন');
    await screen.findByText('অনুমোদিত, এখনো পাঠানো হয়নি', { selector: 'b' });
    expect((await api.log()).some((r) => r.p.includes('/functions/'))).toBe(false);
  });

  it.each(['bookings', 'consultations', 'reschedule-requests', 'cancellation-requests', 'refund-requests'])('shows no contact details or chats on %s', async (page) => {
    await ask();
    await show(`/admin/${page}?status=${page === 'reschedule-requests' ? 'every' : ''}`);
    await screen.findByText(/বার্তা, ডকুমেন্ট ও যোগাযোগের তথ্য এখানে দেখানো হয় না/);
    await waitFor(() => expect(document.querySelector('main').textContent).not.toMatch(/লোড হচ্ছে/));
    expect(document.querySelector('main').textContent).not.toMatch(/client2?@example\.test|hello/);
    expect(document.querySelector('main a[href^="/chat"]')).toBeNull();
  });

  it.each(['client', 'lawyer'])('keeps a %s out of the admin pages for bookings', async (role) => {
    await signIn(role);
    await show('/admin/refund-requests');
    await waitFor(() => expect(window.location.pathname).not.toMatch(/^\/admin/));
  });
});
