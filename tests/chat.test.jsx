// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';
import { hide, IDS, screen, show, signIn, signOut, startBackend, userEvent } from './helpers';

let api;
let uploadWorks;
beforeAll(async () => {
  api = await startBackend();
});
beforeEach(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // jsdom's File cannot be sent by Node's fetch, so uploads are answered here.
  uploadWorks = true;
  const real = globalThis.fetch;
  vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
    if (!String(url.url || url).includes('/storage/')) return real(url, init);
    return uploadWorks
      ? Promise.resolve(new Response(JSON.stringify({ Id: '1', Key: 'documents/x' })))
      : Promise.reject(new TypeError('offline'));
  });
  await signIn('client');
});
afterEach(async () => {
  hide();
  await api.set({});
  await signOut();
  vi.restoreAllMocks();
});
afterAll(() => api.stop());

const box = () => screen.findByPlaceholderText('বার্তা লিখুন...');
const sent = async (content) => (await api.db()).messages.filter((m) => m.content === content);
const pdf = () => new File(['x'], 'papers.pdf', { type: 'application/pdf' });
const chat = `/chat/${IDS.conversation}`;

describe('no chat without a booking', () => {
  it.each([['/lawyers'], [`/lawyers/${IDS.lawyer}`]])('%s offers a booking, not a chat', async (path) => {
    await show(path);
    await screen.findAllByText('পরামর্শ বুক করুন');
    expect(screen.queryByLabelText(/^Message/)).toBeNull();
    expect(screen.queryByText('Message Lawyer')).toBeNull();
    expect(document.querySelector('a[href*="/chat"], a[href*="/messages/"]')).toBeNull();
  });

  it('an old /messages/:lawyer link leads to the lawyer, and creates nothing', async () => {
    const before = (await api.db()).conversations.length;
    await show(`/messages/${IDS.lawyer}`);
    await screen.findByText('পরামর্শ বুক করুন');
    expect(window.location.pathname).toBe(`/lawyers/${IDS.lawyer}`);
    expect((await api.db()).conversations).toHaveLength(before);
  });

  it('explains a conversation that does not exist', async () => {
    await show('/chat/99999999-9999-4999-8999-999999999999');
    expect((await screen.findByRole('alert')).textContent).toMatch(/কথোপকথন পাওয়া যায়নি/);
  });
});

describe('sending', () => {
  it('saves a message once for a double click and shows it', async () => {
    await show(chat);
    await userEvent.type(await box(), 'only once');
    await api.set({ delay: { 'POST /rest/v1/messages': 200 } });
    await userEvent.dblClick(await screen.findByText('পাঠান'));
    expect(await screen.findByText('only once')).toBeTruthy();
    expect((await box()).value).toBe('');
    expect(await sent('only once')).toHaveLength(1);
  });

  it.each([['server error', 500], ['network failure', 'network']])('keeps the text after a %s', async (name, failure) => {
    await show(chat);
    await userEvent.type(await box(), `keep ${name}`);
    await api.set({ fail: { 'POST /rest/v1/messages': failure } });
    await userEvent.click(await screen.findByText('পাঠান'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/বার্তা পাঠানো যায়নি/);
    expect((await box()).value).toBe(`keep ${name}`);
    await api.set({});
    await userEvent.click(await screen.findByText('পাঠান'));
    await waitFor(async () => expect(await sent(`keep ${name}`)).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('sends both the text and the document', async () => {
    await show(chat);
    await userEvent.type(await box(), 'see the attached deed');
    await userEvent.upload(document.querySelector('input[type=file]'), pdf());
    expect((await box()).value).toBe('see the attached deed');
    await userEvent.click(await screen.findByText('পাঠান'));
    await waitFor(async () => expect((await api.db()).documents.at(-1).file_name).toBe('papers.pdf'));
    expect(await sent('see the attached deed')).toHaveLength(1);
    expect((await sent('papers.pdf'))[0]).toMatchObject({ sender_type: 'Client' });
    await waitFor(() => expect(screen.queryByText(/যোগ করা হয়েছে:/)).toBeNull());
  });

  it('keeps the document when its upload fails, and does not resend the text', async () => {
    await show(chat);
    await userEvent.type(await box(), 'upload trouble');
    await userEvent.upload(document.querySelector('input[type=file]'), pdf());
    uploadWorks = false;
    await userEvent.click(await screen.findByText('পাঠান'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/ডকুমেন্ট পাঠানো যায়নি/);
    expect(screen.getByText('যোগ করা হয়েছে: papers.pdf')).toBeTruthy();
    uploadWorks = true;
    await userEvent.click(await screen.findByText('পাঠান'));
    await waitFor(() => expect(screen.queryByText(/যোগ করা হয়েছে:/)).toBeNull());
    expect(await sent('upload trouble')).toHaveLength(1);
  });
});
