import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, configure } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { createMockSupabase } from './mock-supabase.mjs';

export const IDS = {
  client: '11111111-1111-4111-8111-111111111111',
  lawyer: '22222222-2222-4222-8222-222222222222',
  lawyerWithoutFee: '33333333-3333-4333-8333-333333333333',
  conversation: '55555555-5555-4555-8555-555555555555',
};

// Runs updates caused by queries and clicks inside act(), as React expects.
configure({
  asyncUtilTimeout: 5000,
  asyncWrapper: async (run) => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      return await run();
    } finally {
      globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    }
  },
  eventWrapper: (run) => {
    let result;
    act(() => {
      result = run();
    });
    return result;
  },
});

// Starts a private mock database, then loads the app. The order matters:
// the Supabase client reads its address when it is first loaded.
export async function startBackend() {
  const server = createMockSupabase();
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}`;
  vi.stubEnv('VITE_SUPABASE_URL', url);
  // Slow the first time, so not inside a test. The app itself loads each page when it is opened.
  await Promise.all([import('../src/App.jsx'), ...Object.values(import.meta.glob('../src/pages/*.jsx')).map((load) => load())]);
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; // missing in jsdom
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  const json = (path) => fetch(url + path).then((r) => r.json());
  return {
    db: () => json('/_db'),
    log: () => json('/_log'), // also clears it
    change: (tables) => fetch(`${url}/_change`, { method: 'POST', body: JSON.stringify(tables) }),
    set: (options) => fetch(`${url}/_set`, { method: 'POST', body: JSON.stringify(options) }),
    stop: () => server.close(),
  };
}

let mounted = [];

export async function show(path, { state } = {}) {
  const { default: App } = await import('../src/App.jsx');
  window.history.replaceState(state ? { usr: state } : null, '', path);
  const div = document.body.appendChild(document.createElement('div'));
  const root = createRoot(div);
  const client = new QueryClient();
  mounted.push(() => {
    act(() => root.unmount());
    div.remove();
    client.clear();
  });
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>
    )
  );
  await act(() => new Promise((done) => setTimeout(done, 20))); // the page itself, which React.lazy brings a moment later
}

export const hide = () => mounted.splice(0).forEach((undo) => undo());

export async function signIn(role) {
  const { supabase } = await import('../src/services/supabaseClient');
  await supabase.auth.signInWithPassword({ email: `${role}@example.test`, password: 'local-test-pass' });
}

export async function signOut() {
  const { supabase } = await import('../src/services/supabaseClient');
  await supabase.auth.signOut();
  // The app does this at a logout, but here the page is gone already.
  (await import('../src/chat/drafts')).clearDrafts();
}

export { screen, userEvent };
