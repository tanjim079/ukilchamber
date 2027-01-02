// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { waitFor, within } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';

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

const saveFailed = /পরিবর্তন সংরক্ষণ হয়নি/;
const named = (name) => document.querySelector(`[name="${name}"]`);

describe('client profile form', () => {
  it.each([['server error', { fail: { 'PATCH /rest/v1/clients': 403 } }], ['network failure', { fail: { 'PATCH /rest/v1/clients': 'network' } }]])(
    'keeps the typed text and reports a %s, then saves on retry',
    async (_, failure) => {
      await signIn('client');
      await show('/edit-profile');
      await screen.findByText('Save Changes');
      const phone = named('phone');
      await userEvent.clear(phone);
      await userEvent.type(phone, '01811');
      await api.set(failure);
      await userEvent.click(screen.getByText('Save Changes'));
      expect((await screen.findByRole('alert')).textContent).toMatch(saveFailed);
      expect(window.location.pathname).toBe('/edit-profile');
      expect(named('phone').value).toBe('01811');
      await api.set({});
      await userEvent.click(screen.getByText('Save Changes'));
      await waitFor(() => expect(window.location.pathname).toBe('/profile'));
      expect((await api.db()).clients.find((c) => c.id === IDS.client).phone).toBe('01811');
    }
  );

  it('reports an update that changed nothing', async () => {
    await signIn('client');
    await show('/edit-profile');
    await screen.findByText('Save Changes');
    await api.set({ empty: ['clients'] });
    await userEvent.click(screen.getByText('Save Changes'));
    expect((await screen.findByRole('alert')).textContent).toMatch(saveFailed);
  });

  it('does not offer an empty form when the profile could not be read', async () => {
    await signIn('client');
    await api.set({ fail: { 'GET /rest/v1/clients': 500 } });
    await show('/edit-profile');
    await screen.findByRole('alert');
    expect(screen.queryByText('Save Changes')).toBeNull();
    await api.set({});
    await userEvent.click(screen.getByText('আবার চেষ্টা করুন'));
    await screen.findByText('Save Changes');
  });

  it('sends one update for a double click', async () => {
    await signIn('client');
    await show('/edit-profile');
    await screen.findByText('Save Changes');
    await api.set({ delay: { 'PATCH /rest/v1/clients': 200 } });
    await api.log();
    await userEvent.dblClick(screen.getByText('Save Changes'));
    await waitFor(() => expect(window.location.pathname).toBe('/profile'));
    expect((await api.log()).filter((r) => r.m === 'PATCH')).toHaveLength(1);
  });
});

describe('lawyer pages', () => {
  it('reports a failed profile save, and a successful one', async () => {
    await signIn('lawyer');
    await show('/lawyer/edit-profile');
    await screen.findByText('প্রোফাইল সংরক্ষণ করুন');
    await api.set({ fail: { 'PATCH /rest/v1/lawyers': 500 } });
    await userEvent.click(screen.getByText('প্রোফাইল সংরক্ষণ করুন'));
    expect((await screen.findByRole('alert')).textContent).toMatch(saveFailed);
    await api.set({});
    await userEvent.click(screen.getByText('প্রোফাইল সংরক্ষণ করুন'));
    expect((await screen.findByRole('status')).textContent).toMatch('প্রোফাইল সংরক্ষণ হয়েছে');
  });

  it('creates no lawyer row after a failed read', async () => {
    await signIn('lawyer');
    await api.set({ fail: { 'POST /rest/v1/rpc/my_lawyer_profile': 500 } });
    await api.log();
    await show('/lawyer/edit-profile');
    await screen.findByRole('alert');
    expect((await api.log()).filter((r) => r.m === 'POST' && r.p.includes('lawyers'))).toEqual([]);
  });

  it('reports a booking that could not be accepted', async () => {
    await signIn('lawyer');
    await show('/lawyer/bookings');
    await api.set({ fail: { 'POST /rest/v1/rpc/answer_booking': 500 } });
    await userEvent.click(await screen.findByText('গ্রহণ করুন'));
    const button = within(document.querySelector('dialog')).getByText('গ্রহণ করুন');
    await userEvent.click(button);
    expect((await screen.findByRole('alert')).textContent).toMatch(/কাজটি হয়নি/);
    await waitFor(() => expect(button.disabled).toBe(false));
  });

  it('never shows zero earnings after a failed request', async () => {
    await signIn('lawyer');
    await api.set({ fail: { 'POST /rest/v1/rpc/my_earnings': 500 } });
    await show('/payments');
    await screen.findByRole('alert');
    expect(screen.queryByText('সব যাচাই করা পেমেন্ট')).toBeNull();
    await api.set({});
    await userEvent.click(screen.getByText('আবার চেষ্টা করুন'));
    expect((await screen.findByText('সব যাচাই করা পেমেন্ট')).parentElement.textContent).toContain('700 BDT');
  });
});

// Phase 6: the form works once its receiving end is approved (owner decision). Until then the
// database says it is closed, and there is nothing to fill in. The open form: phase6Pages.test.jsx.
it('the contact form accepts nothing and claims nothing while it is closed', async () => {
  await api.change({ contactOpen: false });
  await api.log();
  await show('/contact');
  expect(await screen.findByText(/ফর্মটি এখন খোলা নেই/)).toBeTruthy();
  for (const name of ['name', 'email', 'subject', 'message']) expect(named(name)).toBeNull();
  expect(screen.queryByRole('button', { name: /বার্তা পাঠান/ })).toBeNull();
  expect(screen.queryByText(/জমা হয়েছে|পাঠানো হয়েছে/)).toBeNull();
  expect((await api.log()).filter((r) => !r.p.endsWith('/rpc/contact_form'))).toEqual([]);
  await api.change({ contactOpen: true });
});

it('shows a payment warning in its own style', async () => {
  await signIn('client');
  await show('/profile?payment=cancelled');
  const title = await screen.findByText(/পেমেন্ট বাতিল হয়েছে/);
  expect(title.closest('.bg-yellow-50')).toBeTruthy();
});
