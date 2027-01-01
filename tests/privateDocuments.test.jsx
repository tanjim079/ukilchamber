// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';

let api;
const saved = [];
beforeAll(async () => {
  api = await startBackend();
});
beforeEach(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  URL.createObjectURL = vi.fn(() => 'blob:test'); // missing in jsdom
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { saved.push(this.download); });
  await signIn('client');
});
afterEach(async () => {
  hide();
  await api.set({});
  await signOut();
  vi.restoreAllMocks();
});
afterAll(() => api.stop());

it('stores where the file is, never a public address', async () => {
  await show(`/chat/${IDS.conversation}`);
  await screen.findByPlaceholderText('বার্তা লিখুন...');
  const file = new File(['x'], 'my case.PDF', { type: 'application/pdf' });
  // user-event compares endings case-sensitively, browsers do not
  await userEvent.setup({ applyAccept: false }).upload(document.querySelector('input[type=file]'), file);
  await userEvent.click(screen.getByText('পাঠান'));
  await waitFor(async () => expect((await api.db()).documents.at(-1).file_name).toBe('my case.PDF'));
  const { messages, documents } = await api.db();
  for (const row of [messages.at(-1), documents.at(-1)]) {
    expect(row.storage_path).toMatch(new RegExp(`^${IDS.conversation}/[0-9a-f-]{36}\\.pdf$`));
    expect(row.file_url ?? null).toBeNull();
  }
  await api.log();
  await userEvent.click(await screen.findByText(/my case\.PDF/));
  // Downloaded with the login of this moment; no link that would work for somebody else is ever made
  await waitFor(() => expect(saved).toEqual(['my case.PDF']));
  const asked = (await api.log()).filter((r) => r.p.startsWith('/storage/'));
  expect(asked.map((r) => [r.m, r.p])).toEqual([['GET', `/storage/v1/object/chat-files/${messages.at(-1).storage_path}`]]);
  expect(asked[0].auth).toMatch(/^Bearer /);
});

it('says so when a file cannot be opened', async () => {
  await show(`/chat/${IDS.conversation}`);
  const { supabase } = await import('../src/services/supabaseClient');
  await supabase.from('messages').insert({ conversation_id: IDS.conversation, sender_id: IDS.client, content: 'lost.pdf', file_url: 'https://example.test/lost.pdf', created_at: new Date().toISOString() });
  hide();
  await show(`/chat/${IDS.conversation}`);
  await userEvent.click(await screen.findByText(/lost\.pdf/));
  expect((await screen.findByRole('alert')).textContent).toMatch(/খোলা যায়নি/);
});
