// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { waitFor, within } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';

let api;
beforeAll(async () => {
  api = await startBackend();
  // jsdom has the dialog element, but not these two functions.
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
});
beforeEach(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await signIn('admin');
});
afterEach(async () => {
  hide();
  await api.set({});
  await signOut();
  vi.restoreAllMocks();
});
afterAll(() => api.stop());

const REVIEW = 'POST /rest/v1/rpc/review_lawyer';
const lawyer = async () => (await api.db()).lawyers.find((l) => l.id === IDS.lawyer);
const dialog = () => within(document.querySelector('dialog'));

it('the dashboard shows stored counts, and no zero after a failure', async () => {
  await api.set({ fail: { 'POST /rest/v1/rpc/admin_overview': 500 } });
  await show('/admin');
  await screen.findByRole('alert');
  expect(screen.queryByText('0')).toBeNull();
  await api.set({});
  await userEvent.click(screen.getByText('আবার চেষ্টা করুন'));
  expect((await screen.findByText('মোট আইনজীবী')).closest('a').textContent).toContain('2');
  expect(window.location.pathname).toBe('/admin/dashboard');
});

it('searches and filters, and keeps both in the address', async () => {
  await show('/admin/lawyers');
  await screen.findByText('Test Lawyer');
  await userEvent.type(screen.getByRole('searchbox'), 'nofee{Enter}');
  await waitFor(() => expect(screen.queryByText('Test Lawyer')).toBeNull());
  expect(screen.getByText('Nofee Lawyer')).toBeTruthy();
  await userEvent.selectOptions(screen.getByLabelText('অবস্থা'), 'rejected');
  expect(await screen.findByText('কিছু পাওয়া যায়নি।')).toBeTruthy();
  expect(window.location.search).toBe('?q=nofee&status=rejected');
});

it('suspending needs a reason, is sent once, and is recorded', async () => {
  await show(`/admin/lawyers/${IDS.lawyer}`);
  await userEvent.click(await screen.findByText('স্থগিত করুন'));
  await api.log();
  await userEvent.click(dialog().getByText('স্থগিত করুন'));
  expect((await dialog().findByRole('alert')).textContent).toMatch(/কারণ লিখুন/);
  expect(await api.log()).toEqual([]);

  await userEvent.type(dialog().getByLabelText('কারণ'), 'Complaint 12');
  await api.set({ delay: { [REVIEW]: 150 } });
  await userEvent.dblClick(dialog().getByText('স্থগিত করুন'));
  await screen.findByText('আইনজীবী স্থগিত হয়েছেন।');
  await waitFor(() => expect(document.querySelector('dialog')).toBeNull());
  expect((await api.log()).filter((r) => r.p.endsWith('review_lawyer'))).toHaveLength(1);
  expect(await lawyer()).toMatchObject({ approval_status: 'suspended', status_reason: 'Complaint 12' });
  await waitFor(() => expect(screen.getAllByText('Complaint 12')).toHaveLength(2)); // the status and the history
  hide();
  await show('/admin/activity-logs');
  expect(await screen.findByText('আইনজীবী স্থগিত')).toBeTruthy();
});

it('a refused decision keeps the dialog and says why', async () => {
  await show(`/admin/lawyers/${IDS.lawyer}`);
  await userEvent.click(await screen.findByText('অনুমোদন দিন'));
  await api.set({ fail: { [REVIEW]: { status: 400, message: 'status_changed' } } });
  await userEvent.click(dialog().getByText('অনুমোদন দিন'));
  expect((await dialog().findByRole('alert')).textContent).toMatch(/অন্য অ্যাডমিন/);
  await api.set({});
  await userEvent.click(dialog().getByText('অনুমোদন দিন'));
  await waitFor(async () => expect((await lawyer()).approval_status).toBe('approved'));
});

it('an incomplete profile cannot be approved', async () => {
  const { supabase } = await import('../src/services/supabaseClient');
  await supabase.from('lawyers').update({ approval_status: 'pending', bar_number: '' }).eq('id', IDS.lawyerWithoutFee);
  await show(`/admin/lawyers/${IDS.lawyerWithoutFee}`);
  expect((await screen.findByText('অনুমোদন দিন')).disabled).toBe(true);
  hide();
  await show('/admin/lawyer-verifications'); // and is not in the queue
  expect(await screen.findByText('কোনো প্রোফাইল সিদ্ধান্তের অপেক্ষায় নেই।')).toBeTruthy();
});

it('the client list shows no contact details', async () => {
  await show('/admin/clients');
  await screen.findByText('Test Client');
  expect(document.body.textContent).not.toContain('client@example.test');
  expect(document.body.textContent).not.toContain('000');
});
