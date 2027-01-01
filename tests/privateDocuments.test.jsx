// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';

let api;
beforeAll(async () => {
  api = await startBackend();
});
beforeEach(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const real = globalThis.fetch;
  // jsdom's File cannot be sent by Node's fetch, so uploads are answered here.
  vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) =>
    init?.body instanceof FormData || String(url).includes('/storage/v1/object/documents/')
      ? Promise.resolve(new Response(JSON.stringify({ Id: '1', Key: 'documents/x' })))
      : real(url, init)
  );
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
  await screen.findByPlaceholderText('Type a message...');
  const file = new File(['x'], 'my case.PDF', { type: 'application/pdf' });
  // user-event compares endings case-sensitively, browsers do not
  await userEvent.setup({ applyAccept: false }).upload(document.querySelector('input[type=file]'), file);
  await userEvent.click(screen.getByText('Send'));
  await waitFor(async () => expect((await api.db()).documents.at(-1).file_name).toBe('my case.PDF'));
  const { messages, documents } = await api.db();
  for (const row of [messages.at(-1), documents.at(-1)]) {
    expect(row.storage_path).toMatch(new RegExp(`^${IDS.conversation}/[0-9a-f-]{36}\\.pdf$`));
    expect(row.file_url).toBeUndefined();
  }
  await api.log();
  await userEvent.click(await screen.findByText(/my case\.PDF/));
  await waitFor(async () => expect((await api.log()).some((r) => r.p.includes('/object/sign/documents/'))).toBe(true));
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
