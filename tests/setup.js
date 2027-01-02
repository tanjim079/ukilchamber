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

// Missing in jsdom, which has no layout either. Everything that is watched counts as on the screen,
// unless a test says what is: globalThis.onScreen = (element) => true or false, then lookAgain().
const watchers = new Set();
globalThis.onScreen = null;
globalThis.IntersectionObserver = class {
  constructor(tell) { this.tell = tell; this.watched = new Map(); watchers.add(this); }
  look(elements) {
    const news = elements.map((target) => ({ target, isIntersecting: globalThis.onScreen ? globalThis.onScreen(target) : true })).filter((e) => this.watched.get(e.target) !== e.isIntersecting);
    for (const e of news) this.watched.set(e.target, e.isIntersecting);
    if (news.length) this.tell(news);
  }
  observe(el) { if (this.watched.has(el)) return; this.watched.set(el, null); queueMicrotask(() => this.watched.has(el) && this.look([el])); }
  disconnect() { this.watched.clear(); watchers.delete(this); }
};
globalThis.lookAgain = () => watchers.forEach((w) => w.look([...w.watched.keys()]));
