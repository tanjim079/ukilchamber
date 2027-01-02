// @vitest-environment jsdom
// The list of chats, older messages, search, states and a change of person
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { waitFor, within } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';

let api, supabase;
beforeAll(async () => {
  api = await startBackend();
  ({ supabase } = await import('../src/services/supabaseClient'));
  const rows = Array.from({ length: 95 }, (_, i) => ({
    id: `0000${i}`.slice(-4), conversation_id: IDS.conversation, sender_id: i % 2 ? IDS.client : IDS.lawyer, sender_type: i % 2 ? 'Client' : 'Lawyer',
    content: `row ${i}`, created_at: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString(),
  }));
  await signIn('client');
  await supabase.from('messages').insert(rows);
  await signOut();
});
beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(async () => {
  hide();
  await api.set({});
  await signOut();
  vi.restoreAllMocks();
});
afterAll(() => api.stop());

const chat = `/chat/${IDS.conversation}`;
const box = () => screen.findByPlaceholderText('বার্তা লিখুন...');
const rpc = async (name) => (await api.log()).filter((r) => r.p === `/rest/v1/rpc/${name}`);

it('marks the unread chat in the menu and in the list, and it is gone after reading', async () => {
  await signIn('client');
  await show('/faq');
  await waitFor(() => expect(document.querySelector('a[aria-label^="চ্যাট: 1"]')).toBeTruthy());
  hide();
  await show('/client-messages');
  expect((await screen.findByText(/টি না-পড়া বার্তা/)).textContent).toMatch(/^48/);
  hide();
  await show(chat);
  await screen.findByText('row 94');
  // CHAT-07: 20 of the 48 were loaded. Until Phase 5 opening the chat made all 48 read.
  await act(() => new Promise((done) => setTimeout(done, 300)));
  expect((await api.db()).chat_reads).toHaveLength(0);
  await userEvent.click(await screen.findByText('প্রথম না-পড়া বার্তায় যান'));
  await waitFor(async () => expect((await api.db()).chat_reads).toHaveLength(1));
  hide();
  await show('/client-messages');
  await screen.findByText(/শেষ বার্তা/);
  expect(screen.queryByText(/টি না-পড়া বার্তা/)).toBeNull();
});

it('loads the newest 40, older ones on demand, each once', async () => {
  await signIn('client');
  await show(chat);
  await screen.findByText('row 94');
  expect(screen.getAllByText(/^row \d+$/)).toHaveLength(39); // and one from the start of this test database
  await userEvent.click(screen.getByText('আগের বার্তা দেখুন'));
  await userEvent.click(await screen.findByText('আগের বার্তা দেখুন'));
  await screen.findByText('row 0');
  const shown = screen.getAllByText(/^row \d+$/).map((e) => Number(e.textContent.slice(4)));
  expect(shown).toEqual(Array.from({ length: 95 }, (_, i) => i));
  expect(screen.queryByText('আগের বার্তা দেখুন')).toBeNull();
});

it('a page in the background does not say that it was read', async () => {
  await signIn('lawyer');
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  await api.log();
  await show(chat);
  await screen.findByText('row 94');
  await act(() => new Promise((done) => setTimeout(done, 300)));
  expect(await rpc('mark_chat_read')).toHaveLength(0);
});

it('searches through the server, in this chat only', async () => {
  await signIn('client');
  await show(chat);
  await screen.findByText('row 94');
  await userEvent.click(screen.getByLabelText('এই চ্যাটে খুঁজুন'));
  await api.log();
  await userEvent.type(screen.getByRole('searchbox'), 'row 7');
  const found = await screen.findByRole('region', { name: 'পাওয়া বার্তা' });
  await waitFor(() => expect(within(found).getAllByText(/^row 7/)).toHaveLength(11));
  const asked = await rpc('chat_messages');
  expect(asked.at(-1).b).toMatchObject({ p_conversation: IDS.conversation, p_find: 'row 7' });
});

it('a refund in review closes the form, says why, and keeps the history', async () => {
  await signIn('client');
  await api.set({ answer: { 'POST /rest/v1/rpc/my_chat': { conversation_id: IDS.conversation, booking_id: 'b2', side: 'Client', client_id: IDS.client, lawyer_id: IDS.lawyer, other_name: 'Test Lawyer', chat_state: 'refund_review', checked_at: new Date().toISOString(), unread: 0, my_read: { created_at: '-infinity', id: '0' } } } });
  await show(chat);
  await screen.findByText(/রিফান্ডের কাজ চলছে/);
  expect(screen.queryByPlaceholderText('বার্তা লিখুন...')).toBeNull();
  await screen.findByText('row 94');
});

it('a failed reload says that the list may not be complete, and keeps it', async () => {
  await signIn('client');
  await show(chat);
  await screen.findByText('row 94');
  await api.set({ fail: { 'POST /rest/v1/rpc/chat_messages': 500 } });
  await act(async () => window.dispatchEvent(new Event('online')));
  await screen.findByText(/তালিকাটি অসম্পূর্ণ/);
  expect(screen.getByText('row 94')).toBeTruthy();
  await api.set({});
  await userEvent.click(screen.getByText('আবার চেষ্টা করুন'));
  await waitFor(() => expect(screen.queryByText(/তালিকাটি অসম্পূর্ণ/)).toBeNull());
});

it('a draft waits in its chat, and a logout takes everything away', async () => {
  await signIn('client');
  await show(chat);
  await userEvent.type(await box(), 'half a sentence');
  hide();
  await show(chat);
  expect((await box()).value).toBe('half a sentence');
  const removed = vi.spyOn(supabase, 'removeAllChannels');
  await act(async () => void (await supabase.auth.signOut()));
  await waitFor(() => expect(screen.queryByText('row 94')).toBeNull());
  expect(removed).toHaveBeenCalled();
  hide();
  await signIn('client');
  await show(chat);
  expect((await box()).value).toBe('');
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/half a sentence|row \d/);
});

it('the documents of a lawyer are listed in the chosen language', async () => {
  await signIn('lawyer');
  await show('/dashboard', { state: { view: 'documents' } });
  await screen.findByText('x.pdf');
  expect(screen.getByText('আপনার চ্যাটের ডকুমেন্ট')).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/Uploaded By|Client Documents/);
});

it('a new message becomes a notification without its text', async () => {
  const { noteText, noteLink } = await import('../src/utils/notificationText');
  const note = { kind: 'new_message', booking_id: 'b2', ref: 'UC-1', other_name: 'Test Lawyer' };
  expect(noteText(note, (k) => ({ note_new_message: '{name} আপনাকে বার্তা পাঠিয়েছেন।' })[k] || k)).toBe('Test Lawyer আপনাকে বার্তা পাঠিয়েছেন।');
  expect(noteLink(note, 'client')).toBe('/messages');
});
