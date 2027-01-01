// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { waitFor } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';

const ACCOUNT = 'POST /rest/v1/rpc/my_account';
const REGISTER = 'POST /rest/v1/rpc/register_profile';
let api;
beforeAll(async () => {
  api = await startBackend();
});
beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(async () => {
  hide();
  await api.set({});
  await signOut();
  sessionStorage.clear();
  vi.restoreAllMocks();
});
afterAll(() => api.stop());

const path = () => window.location.pathname;
const at = (page) => waitFor(() => expect(path()).toBe(page));
const field = (name) => document.querySelector(`[name="${name}"]`);
const fill = async (values) => {
  for (const [name, value] of Object.entries(values)) {
    if (field(name).tagName === 'SELECT') await userEvent.selectOptions(field(name), value);
    else await userEvent.type(field(name), value);
  }
};
const submit = () => userEvent.click(document.querySelector('form [type=submit]'));
const rowOf = async (table, email) => (await api.db())[table].find((r) => r.email === email);
const setLawyer = async (changes) => {
  const { supabase } = await import('../src/services/supabaseClient');
  await supabase.from('lawyers').update(changes).eq('id', IDS.lawyer);
};

const person = (email) => ({ firstName: 'New', lastName: 'Person', email, phone: '01700000001', password: 'secret123', confirmPassword: 'secret123' });

describe('registration', () => {
  it('a client ends up with a profile on the client start page', async () => {
    await show('/client-signup');
    await fill(person('c-new@example.test'));
    await submit();
    await at('/lawyers');
    expect(await rowOf('clients', 'c-new@example.test')).toMatchObject({ first_name: 'New', phone: '01700000001' });
  });

  it('a lawyer ends up on the dashboard, waiting for review', async () => {
    await show('/lawyer-signup');
    await fill({ ...person('l-new@example.test'), barNumber: 'B-9', specialization: 'Tax Law', experience: '4' });
    await submit();
    await at('/dashboard');
    expect(await screen.findByText(/যাচাইয়ের অপেক্ষায়/)).toBeTruthy();
    expect(screen.queryByText('বুকিং ও পরামর্শ')).toBeNull();
    expect(await rowOf('lawyers', 'l-new@example.test')).toMatchObject({ approval_status: 'pending', bar_number: 'B-9' });
  });

  it.each([
    ['a short password', { password: 'abc12', confirmPassword: 'abc12' }, /অন্তত ৮টি অক্ষর/],
    ['a password without a number', { password: 'abcdefghi', confirmPassword: 'abcdefghi' }, /অন্তত ৮টি অক্ষর/],
    ['two different passwords', { confirmPassword: 'secret124' }, /মিলছে না|মেলেনি|মিলে/],
    ['a bad phone number', { phone: '12ab' }, /সঠিক ফোন নম্বর/],
  ])('refuses %s before sending anything', async (_, change, message) => {
    await show('/client-signup');
    await fill({ ...person('never@example.test'), ...change });
    await api.log();
    await submit();
    expect((await screen.findByRole('alert')).textContent).toMatch(message);
    expect(await api.log()).toEqual([]);
  });

  it('asks to confirm the email address when the server wants that', async () => {
    await api.set({ confirmEmail: true });
    await show('/client-signup');
    await fill(person('confirm@example.test'));
    await submit();
    expect(await screen.findByText('আপনার ইমেইল দেখুন')).toBeTruthy();
    expect(path()).toBe('/client-signup');
  });

  it('an interrupted sign-up can be finished, with the answers still there', async () => {
    await api.set({ fail: { [REGISTER]: 500 } });
    await show('/lawyer-signup');
    await fill({ ...person('half@example.test'), barNumber: 'B-7', specialization: 'Tax Law', experience: '4' });
    await submit();
    await at('/complete-profile');
    await waitFor(() => expect(field('barNumber')?.value).toBe('B-7'));
    expect(await rowOf('lawyers', 'half@example.test')).toBeUndefined();
    await api.set({});
    await submit();
    await at('/dashboard');
    expect(await rowOf('lawyers', 'half@example.test')).toMatchObject({ bar_number: 'B-7', approval_status: 'pending' });
  });
});

describe('the role comes from the database', () => {
  it.each([
    ['/client-login', 'lawyer', '/dashboard'],
    ['/lawyer-login', 'client', '/lawyers'],
    ['/client-login', 'admin', '/admin/dashboard'],
    ['/client-login', 'nobody', '/complete-profile'],
  ])('%s with a %s account opens %s', async (page, who, home) => {
    await show(page);
    await fill({ email: `${who}@example.test`, password: 'local-test-pass' });
    await submit();
    await at(home);
  });

  it('a wrong password is reported and keeps the form', async () => {
    await show('/client-login');
    await fill({ email: 'client@example.test', password: 'wrong' });
    await submit();
    expect((await screen.findByRole('alert')).textContent).toMatch(/ভুল|সঠিক নয়|অবৈধ/);
    expect(field('email').value).toBe('client@example.test');
  });

  it('a signed-in person does not see login pages', async () => {
    await signIn('client');
    await show('/lawyer-login');
    await at('/lawyers');
  });

  it('role hints in the sign-up data open nothing', async () => {
    const { supabase } = await import('../src/services/supabaseClient');
    await supabase.auth.signUp({ email: 'faker@example.test', password: 'local-test-pass', options: { data: { role: 'super_admin' } } });
    await show('/admin/dashboard');
    await at('/complete-profile');
  });

  it.each(['//evil.example', 'https://evil.example', '/\\evil.example'])('never returns to %s', async (from) => {
    await signIn('client');
    await show('/client-login', { state: { from } });
    await at('/lawyers');
  });

  it.each([
    ['client', '/admin/dashboard', '/lawyers'],
    ['lawyer', '/admin/lawyers', '/dashboard'],
    ['lawyer', '/profile', '/dashboard'],
    ['admin', '/dashboard', '/admin/dashboard'],
    ['nobody', '/profile', '/complete-profile'],
  ])('a %s opening %s lands on %s', async (who, page, home) => {
    await signIn(who);
    await show(page);
    await at(home);
  });
});

describe('Google and confirmation links', () => {
  it('a new account chooses the role itself and continues to the wanted page', async () => {
    await signIn('nobody');
    sessionStorage.setItem('returnAfterLogin', '/client-messages');
    await show('/auth/callback?role=lawyer');
    await at('/complete-profile');
    await waitFor(() => expect(document.querySelector('[value=lawyer]')?.checked).toBe(true));
    await userEvent.click(document.querySelector('[value=client]'));
    await fill({ firstName: 'Go', lastName: 'Ogle', phone: '01700000002' });
    await submit();
    await at('/client-messages');
    const { clients, lawyers } = await api.db();
    expect(clients.filter((c) => c.email === 'nobody@example.test')).toHaveLength(1);
    expect(lawyers.some((l) => l.email === 'nobody@example.test')).toBe(false);
  });

  it('a cancelled sign-in is explained', async () => {
    await show('/auth/callback?error=access_denied');
    expect((await screen.findByRole('alert')).textContent).toMatch(/আবার লগইন করুন/);
  });
});

describe('when the role cannot be read', () => {
  it('a failed check offers a retry, never a new profile', async () => {
    await signIn('client');
    await api.set({ fail: { [ACCOUNT]: 500 } });
    await show('/profile');
    await screen.findByText('আপনার একাউন্টের তথ্য আনা যায়নি');
    expect(path()).toBe('/profile');
    await api.set({});
    await userEvent.click(screen.getByText('আবার চেষ্টা করুন'));
    expect(await screen.findByText('ব্যক্তিগত তথ্য')).toBeTruthy();
  });

  it('a database without the new functions shows the maintenance page', async () => {
    await signIn('client');
    await api.set({ fail: { [ACCOUNT]: { status: 404, code: 'PGRST202' } } });
    await show('/profile');
    expect(await screen.findByText('ওয়েবসাইট আপডেট হচ্ছে')).toBeTruthy();
  });

  it('a failed check in the background leaves the page alone', async () => {
    await signIn('client');
    await show('/edit-profile');
    await screen.findByText('Save Changes');
    await api.set({ fail: { [ACCOUNT]: 500 } });
    await api.log();
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(async () => expect((await api.log()).some((r) => r.p.includes('my_account'))).toBe(true));
    await new Promise((done) => setTimeout(done, 100));
    expect(screen.getByText('Save Changes')).toBeTruthy();
  });
});

it('a session that ends elsewhere asks for a new login and comes back', async () => {
  await signIn('client');
  await show('/edit-profile');
  await screen.findByText('Save Changes');
  await act(signOut);
  await at('/client-login');
  expect((await screen.findByRole('status')).textContent).toMatch(/আবার লগইন করুন/);
  await fill({ email: 'client@example.test', password: 'local-test-pass' });
  await submit();
  await at('/edit-profile');
});

describe('lawyer status', () => {
  afterEach(async () => setLawyer({ approval_status: 'approved', status_reason: null }));

  it('a rejected lawyer sees the reason and can ask again', async () => {
    await setLawyer({ approval_status: 'rejected', status_reason: 'Bar number is wrong' });
    await signIn('lawyer');
    await show('/dashboard');
    expect(await screen.findByText(/Bar number is wrong/)).toBeTruthy();
    await userEvent.click(screen.getByText('আবার যাচাইয়ের অনুরোধ করুন'));
    expect(await screen.findByText(/যাচাইয়ের অপেক্ষায়/)).toBeTruthy();
    expect((await rowOf('lawyers', 'lawyer@example.test')).approval_status).toBe('pending');
  });

  it('a suspended lawyer cannot open the booking requests or ask for a review', async () => {
    await setLawyer({ approval_status: 'suspended', status_reason: 'Complaint' });
    await signIn('lawyer');
    await show('/lawyer/bookings');
    await at('/dashboard');
    expect(await screen.findByText(/Complaint/)).toBeTruthy();
    expect(screen.queryByText('আবার যাচাইয়ের অনুরোধ করুন')).toBeNull();
  });

  it('a decision made meanwhile shows when the tab is opened again', async () => {
    await signIn('lawyer');
    await show('/dashboard');
    await screen.findByText('বুকিং ও পরামর্শ');
    await setLawyer({ approval_status: 'suspended', status_reason: 'Complaint' });
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    expect(await screen.findByText(/Complaint/)).toBeTruthy();
    expect(screen.queryByText('বুকিং ও পরামর্শ')).toBeNull();
  });

  it('a lawyer who is not approved is not on the public list', async () => {
    await setLawyer({ approval_status: 'pending' });
    await signIn('lawyer');
    await show('/lawyers');
    await screen.findByText('Nofee Lawyer');
    expect(screen.queryByText('Test Lawyer')).toBeNull();
  });
});

describe('logout', () => {
  const logout = async () => {
    if (!screen.queryByText('লগআউট')) await userEvent.click(await screen.findByText('C', { selector: 'nav *' }));
    await userEvent.click(screen.getAllByText('লগআউট')[0]);
  };

  it('says so when the server cannot be reached, and works on the next try', async () => {
    vi.stubGlobal('alert', vi.fn());
    await signIn('client');
    await show('/profile');
    await api.set({ fail: { 'POST /auth/v1/logout': 503 } });
    await logout();
    await waitFor(() => expect(alert).toHaveBeenCalledWith(expect.stringContaining('এখনও লগইন আছেন')));
    await api.set({});
    hide(); // a reload, not a second copy of the app beside the first
    await show('/profile');
    await logout();
    await at('/');
    const { supabase } = await import('../src/services/supabaseClient');
    await waitFor(async () => expect((await supabase.auth.getSession()).data.session).toBeNull());
    expect(alert).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});
