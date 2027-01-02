// @vitest-environment jsdom
// CHAT-07: only what was on the screen counts as read. What is on the screen is said by the test.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { waitFor, within } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';

let api, supabase, chats = 0;
beforeAll(async () => {
  api = await startBackend();
  ({ supabase } = await import('../src/services/supabaseClient'));
});
beforeEach(async () => { vi.spyOn(console, 'error').mockImplementation(() => {}); await signIn('client'); });
afterEach(async () => { globalThis.onScreen = null; hide(); await api.set({}); await signOut(); vi.restoreAllMocks(); });
afterAll(() => api.stop());

const wait = (ms) => act(() => new Promise((done) => setTimeout(done, ms)));
// A chat of its own. who: L (the lawyer) or C (the reader) per message; "=": the next one has the same time
const talk = async (who) => {
  const id = `7777${String(++chats).padStart(4, '0')}-0000-4000-8000-000000000000`, ids = [];
  await supabase.from('conversations').insert({ id, client_id: IDS.client, lawyer_id: IDS.lawyer, booking_id: null });
  let at = 0;
  const rows = [];
  for (const x of who) {
    if (x === '=') { at--; continue; }
    const mid = `${id.slice(0, 8)}-${String(ids.length).padStart(4, '0')}`;
    ids.push(mid);
    rows.push({ id: mid, conversation_id: id, sender_id: x === 'L' ? IDS.lawyer : IDS.client, content: `n${ids.length}`, created_at: new Date(Date.UTC(2026, 11, 2, 0, 0, at++)).toISOString() });
  }
  await supabase.from('messages').insert(rows);
  return { id, ids };
};
const place = async (c) => (await api.db()).chat_reads.find((r) => r.conversation_id === c && r.user_id === IDS.client)?.read_id;
const calls = async (name = 'mark_chat_read') => (await api.log()).filter((r) => r.p === `/rest/v1/rpc/${name}`);
const on = (ids, set) => { const shown = new Set(set ?? ids); globalThis.onScreen = (el) => shown.has(el.dataset.end); return { add: (...more) => act(async () => { more.flat().forEach((x) => shown.add(x)); globalThis.lookAgain(); }), only: (more) => act(async () => { shown.clear(); more.forEach((x) => shown.add(x)); globalThis.lookAgain(); }) }; };
const UP = 'প্রথম না-পড়া বার্তায় যান', ALL = 'সব পড়া হিসেবে ধরুন';

describe('opening', () => {
  it.each([[40, false], [41, true], [60, true], [100, true]])('%i unread: nothing that was not loaded becomes read', async (n, above) => {
    const { id, ids } = await talk('L'.repeat(n));
    on(ids, ids.slice(-8));
    await api.log();
    await show(`/chat/${id}`);
    await screen.findByText(`n${n}`);
    await wait(1200);
    expect(await place(id)).toBeUndefined();
    expect(!!screen.queryByText('উপরে আরও না-পড়া বার্তা আছে।')).toBe(true);
    expect(!!screen.queryByText('নতুন বার্তা')).toBe(!above); // the line before the first new message, where it is loaded
    expect((await calls()).length).toBeLessThanOrEqual(1);
  });

  it('goes to the first unread message over several pages, and only then counts', async () => {
    const { id, ids } = await talk(`CC${'L'.repeat(100)}`), eyes = on(ids, ids.slice(-5));
    await show(`/chat/${id}`);
    await userEvent.click(await screen.findByText(UP));
    await screen.findByText('নতুন বার্তা');
    expect(screen.getAllByText(/^n\d+$/).length).toBeGreaterThanOrEqual(100);
    await eyes.add(ids.slice(2, 12));
    await waitFor(async () => expect(await place(id)).toBe(ids[11]));
    await wait(1200);
    expect(await place(id)).toBe(ids[11]); // the newest five were seen too, but 85 in between were not
    await eyes.add(ids);
    await waitFor(async () => expect(await place(id)).toBe(ids.at(-1)));
    await waitFor(() => expect(screen.queryByText(UP)).toBeNull());
  });

  it('says “further up” only while the first unread one really is above what is on the screen', async () => {
    const { id, ids } = await talk('L'.repeat(41)), eyes = on(ids, ids.slice(-7)), notice = () => screen.queryByText('উপরে আরও না-পড়া বার্তা আছে।');
    await show(`/chat/${id}`);
    await userEvent.click(await screen.findByText(UP));
    await screen.findByText('n1');
    await eyes.only(ids.slice(0, 7)); // now at the top: 8 to 34 are unread, and below
    await waitFor(async () => expect(await place(id)).toBe(ids[6]));
    await wait(300);
    expect(notice()).toBeNull();
    await eyes.only(ids.slice(-7)); // a jump over them
    expect(notice()).toBeTruthy();
    await eyes.only([...ids.slice(5, 12)]);
    await waitFor(() => expect(notice()).toBeNull());
  });

  it('goes on where the reader stopped last time, over own messages and equal times', async () => {
    const { id, ids } = await talk('LLCL=L=LCL'), eyes = on(ids, ids.slice(0, 5)); // the fourth to sixth have one time
    await show(`/chat/${id}`);
    await waitFor(async () => expect(await place(id)).toBe(ids[4]));
    hide();
    await show(`/chat/${id}`);
    const line = (await screen.findByText('নতুন বার্তা')).closest('li');
    expect(line.nextElementSibling.textContent).toContain('n6');
    await eyes.add(ids);
    await waitFor(async () => expect(await place(id)).toBe(ids.at(-1)));
  });
});

describe('saying it', () => {
  it('a burst is one question, not one per message', async () => {
    const { id, ids } = await talk('L'.repeat(30)), eyes = on(ids, []);
    await show(`/chat/${id}`);
    await screen.findByText('n30');
    await api.log();
    for (const x of ids) await eyes.add(x);
    await waitFor(async () => expect(await place(id)).toBe(ids.at(-1)));
    expect((await calls()).length).toBeLessThanOrEqual(2);
  });

  it('after a lost connection it is said again, and nothing unseen with it', async () => {
    const { id, ids } = await talk('LLLL');
    on(ids, ids.slice(0, 2));
    await api.set({ fail: { 'POST /rest/v1/rpc/mark_chat_read': 'network' } });
    await show(`/chat/${id}`);
    await screen.findByText('n4');
    await wait(300);
    expect(await place(id)).toBeUndefined();
    await api.set({});
    await act(async () => window.dispatchEvent(new Event('online')));
    await waitFor(async () => expect(await place(id)).toBe(ids[1]));
  });

  it('a hidden tab reads nothing; what is on the screen counts when it is shown', async () => {
    const { id, ids } = await talk('LLL');
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await show(`/chat/${id}`);
    await screen.findByText('n3');
    await wait(300);
    expect(await place(id)).toBeUndefined();
    state.mockReturnValue('visible');
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(async () => expect(await place(id)).toBe(ids.at(-1)));
  });

  it('leaving at once still saves what was seen', async () => {
    const { id, ids } = await talk('LLL');
    await show(`/chat/${id}`);
    await screen.findByText('n3');
    hide();
    await waitFor(async () => expect(await place(id)).toBe(ids.at(-1)));
  });

  it('a message that the page does not have stops it: the database counts them', async () => {
    const { id, ids } = await talk('LLLL');
    on(ids, []);
    await show(`/chat/${id}`);
    await screen.findByText('n4');
    await supabase.from('messages').insert({ id: `${ids[1]}x`, conversation_id: id, sender_id: IDS.lawyer, content: 'between', created_at: new Date(Date.UTC(2026, 11, 2, 0, 0, 1, 500)).toISOString() });
    on(ids, ids);
    await act(async () => globalThis.lookAgain());
    await wait(1200);
    expect(await place(id)).toBeUndefined();
  });
});

describe('mark all as read', () => {
  it('needs a second yes that says what it means, and then counts everything', async () => {
    const { id, ids } = await talk('L'.repeat(60));
    on(ids, ids.slice(-3));
    await show(`/chat/${id}`);
    await userEvent.click(await screen.findByText(ALL));
    const ask = await screen.findByRole('dialog', { hidden: true });
    expect(ask.textContent).toMatch(/এখনো দেখেননি.*অপর পক্ষ/);
    expect(await place(id)).toBeUndefined();
    await userEvent.click(within(ask).getByText('বন্ধ করুন'));
    expect(await place(id)).toBeUndefined();
    await userEvent.click(await screen.findByText(ALL));
    await userEvent.click(within(await screen.findByRole('dialog', { hidden: true })).getByRole('button', { name: ALL, hidden: true }));
    await waitFor(async () => expect(await place(id)).toBe(ids.at(-1)));
    await waitFor(() => expect(screen.queryByText(UP)).toBeNull());
  });

  it('jumping to the end leaves what was jumped over unread, and says so', async () => {
    const { id, ids } = await talk('L'.repeat(30)), eyes = on(ids, ids.slice(0, 5));
    await show(`/chat/${id}`);
    await waitFor(async () => expect(await place(id)).toBe(ids[4]));
    expect(screen.queryByText(UP)).toBeNull();
    await eyes.only(ids.slice(-4));
    expect(await screen.findByText(UP)).toBeTruthy();
    await wait(1200);
    expect(await place(id)).toBe(ids[4]);
  });
});

it('too many messages: says so, keeps the text, and the same message goes out later, once', async () => {
  const { id } = await talk('L');
  await show(`/chat/${id}`);
  const box = await screen.findByPlaceholderText('বার্তা লিখুন...').catch(() => null);
  expect(box).toBeNull(); // a chat without a booking is history; the real one below
  hide();
  await show(`/chat/${IDS.conversation}`);
  await userEvent.type(await screen.findByPlaceholderText('বার্তা লিখুন...'), 'too fast');
  await api.set({ fail: { 'POST /rest/v1/messages': { status: 400, message: 'too_many_messages' } } });
  await userEvent.click(await screen.findByText('পাঠান'));
  expect((await screen.findByRole('alert')).textContent).toMatch(/এক মিনিট পর/);
  expect(screen.getByPlaceholderText('বার্তা লিখুন...').value).toBe('too fast');
  await api.set({});
  await userEvent.click(await screen.findByText('পাঠান'));
  await waitFor(async () => expect((await api.db()).messages.filter((m) => m.content === 'too fast')).toHaveLength(1));
});
