// Any request to a host other than this machine fails the test that made it.
import { hostOf, isLocalHost } from '../config/envGuard.js';

// Lets React's act() run in component tests.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const host = hostOf(input?.url || String(input));
  if (host && !isLocalHost(host)) return Promise.reject(new Error(`Blocked external request in a test: ${host}`));
  return realFetch(input, init);
};

// Supabase uses this to tell other tabs about a logout. Here the "other tabs"
// would be test files running in parallel, so one could log another out.
delete globalThis.BroadcastChannel;
