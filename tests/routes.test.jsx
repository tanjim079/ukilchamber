// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';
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

const path = () => window.location.pathname;
const field = (name) => document.querySelector(`[name="${name}"]`);
const logIn = async (role) => {
  await userEvent.type(field('email'), `${role}@example.test`);
  await userEvent.type(field('password'), 'local-test-pass');
  await userEvent.click(document.querySelector('form [type=submit]'));
};

it.each([
  ['/edit-profile', 'client'],
  [`/chat/${IDS.conversation}`, 'client'],
  ['/chat', 'client'],
  ['/client-messages', 'client'],
  ['/profile', 'client'],
  ['/messages', 'client'],
  ['/dashboard', 'lawyer'],
  ['/payments', 'lawyer'],
  ['/lawyer/bookings', 'lawyer'],
  ['/lawyer/edit-profile', 'lawyer'],
])('a guest opening %s logs in and comes back', async (page, role) => {
  await show(page);
  await waitFor(() => expect(path()).toBe(`/${role}-login`));
  await logIn(role);
  await waitFor(() => expect(path()).toBe(['/messages', '/chat'].includes(page) ? '/client-messages' : page));
  await waitFor(() => expect(document.body.textContent).not.toMatch(/Loading/));
});

it('login without an earlier page still goes to the usual place', async () => {
  await show('/client-login');
  await logIn('client');
  await waitFor(() => expect(path()).toBe('/lawyers'));
});

it('a lawyer opening /messages sees their client messages', async () => {
  await signIn('lawyer');
  await show('/messages');
  expect(await screen.findByText('চ্যাট খুলুন')).toBeTruthy();
  expect(path()).toBe('/dashboard');
});

it('logging out of the dashboard ends on the home page', async () => {
  await signIn('lawyer');
  await show('/dashboard');
  expect(await screen.findByText('Welcome, Test Lawyer')).toBeTruthy();
  await userEvent.click(screen.getByText('Logout'));
  await waitFor(() => expect(path()).toBe('/'));
});

it('a page of another role leads to the own start page', async () => {
  await signIn('client');
  await show('/dashboard');
  await waitFor(() => expect(path()).toBe('/lawyers'));
});
