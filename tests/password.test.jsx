// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { hide, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';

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

const submit = () => userEvent.click(document.querySelector('form [type=submit]'));
const box = (name) => document.querySelector(`[name="${name}"]`);

it('the request page says the same for every address, and sends one request', async () => {
  const answers = [];
  for (const email of ['client@example.test', 'unknown@example.test']) {
    await show('/forgot-password');
    await userEvent.type(box('email'), email);
    await api.set({ delay: { 'POST /auth/v1/recover': 100 } });
    await api.log();
    await userEvent.dblClick(document.querySelector('form [type=submit]'));
    answers.push((await screen.findByRole('status')).textContent);
    expect((await api.log()).filter((r) => r.p === '/auth/v1/recover')).toHaveLength(1);
    hide();
  }
  expect(answers[0]).toBe(answers[1]);
});

it('a bad address or a failed request is reported', async () => {
  await show('/forgot-password');
  await userEvent.type(box('email'), 'nonsense');
  await submit();
  expect((await screen.findByRole('alert')).textContent).toMatch(/সঠিক ইমেইল/);
  await userEvent.clear(box('email'));
  await userEvent.type(box('email'), 'client@example.test');
  await api.set({ fail: { 'POST /auth/v1/recover': 'network' } });
  await submit();
  expect(await screen.findByText(/অনুরোধটি পাঠানো যায়নি/)).toBeTruthy();
  expect(box('email').value).toBe('client@example.test');
});

it.each([['nobody signed in', null], ['somebody signed in', 'client']])('without a reset link there is no password form: %s', async (_, who) => {
  if (who) await signIn(who);
  await show('/reset-password');
  expect((await screen.findByRole('alert')).textContent).toMatch(/লিংকটি কাজ করছে না/);
  expect(box('newPassword')).toBeNull();
  expect(document.querySelector('a[href="/forgot-password"]')).toBeTruthy();
});

it('after a working link: checks, shows and saves the password, then signs out', async () => {
  const { supabase } = await import('../src/services/supabaseClient');
  await signIn('client');
  const { data } = await supabase.auth.getUser();
  sessionStorage.setItem('passwordRecoveryFor', data.user.id); // what a used link leaves behind; the link itself is tested in a browser
  await show('/reset-password');
  const first = await screen.findByLabelText('নতুন পাসওয়ার্ড');
  expect(first.type).toBe('password');
  await userEvent.click(screen.getAllByLabelText('পাসওয়ার্ড দেখান')[0]);
  expect(first.type).toBe('text');

  await userEvent.type(first, 'newsecret1');
  await userEvent.type(box('confirmPassword'), 'newsecret2');
  await api.log();
  await submit();
  await screen.findByRole('alert');
  expect(await api.log()).toEqual([]);

  await userEvent.clear(box('confirmPassword'));
  await userEvent.type(box('confirmPassword'), 'newsecret1');
  await submit();
  expect((await screen.findByRole('status')).textContent).toMatch(/নতুন পাসওয়ার্ড দিয়ে লগইন/);
  const log = await api.log();
  expect(log.find((r) => r.m === 'PUT' && r.p === '/auth/v1/user').b.password).toBe('newsecret1');
  expect(log.find((r) => r.p === '/auth/v1/logout').s).toContain('scope=global');
  expect((await supabase.auth.getSession()).data.session).toBeNull();
  expect(sessionStorage.getItem('passwordRecoveryFor')).toBeNull();
});
