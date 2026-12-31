// Keeps `npm run dev`, `npm run preview` and the tests away from the hosted database.
// `vite build` is deliberately not checked, so deployments behave as before.
import fs from 'node:fs';
import path from 'node:path';

// Automated tests always use this address, whatever .env files or the shell say.
export const TEST_ENV = {
  VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
  VITE_SUPABASE_ANON_KEY: 'local-test-key',
  VITE_ASSISTANT_MODE: '',
  VITE_ASSISTANT_URL: '',
};

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

export const hostOf = (url) => {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
};

export const isLocalHost = (host) => LOCAL_HOSTS.includes(host);

// The tracked .env points at the live project, so whatever host it names is off limits.
export const liveHost = (root) => {
  const file = path.join(root, '.env');
  if (!fs.existsSync(file)) return '';
  const line = fs.readFileSync(file, 'utf8').match(/^\s*(?:export\s+)?VITE_SUPABASE_URL\s*=\s*(.*)$/m);
  return line ? hostOf(line[1].trim().replace(/^(['"])(.*)\1.*$/, '$2')) : '';
};

const HELP =
  'Copy .env.example to .env.local and run `npm run mock:api`, or see "Environment Variables" in README.md.';

// Returns an error message, or null when it is safe to start. Never includes a value.
export function checkDevEnv({ url, target, live }) {
  const host = hostOf(url);
  if (!host) return `VITE_SUPABASE_URL is missing or not a valid URL. ${HELP}`;
  if (isLocalHost(host)) return null;
  if (host === live)
    return `Refusing to start: VITE_SUPABASE_URL is the live project from .env. ${HELP}`;
  if (target !== 'staging')
    return `Refusing to start: VITE_SUPABASE_URL is a remote project. If it is staging, set SUPABASE_TARGET=staging in .env.local. ${HELP}`;
  return null;
}

// A preview serves whatever was baked in at build time, so look inside the bundle.
export function checkBundle({ dir, live, target }) {
  const assets = path.join(dir, 'assets');
  if (!fs.existsSync(assets)) return null;
  const code = fs
    .readdirSync(assets)
    .filter((name) => name.endsWith('.js'))
    .map((name) => fs.readFileSync(path.join(assets, name), 'utf8'))
    .join('\n');
  if (live && code.includes(live))
    return `Refusing to preview: this build contains the live project. Create .env.local, then run \`npm run build\` again. ${HELP}`;
  if (target !== 'staging' && /https:\/\/[a-z0-9]+\.supabase\.co\b/.test(code))
    return `Refusing to preview: this build contains a remote Supabase project. ${HELP}`;
  return null;
}

export function envGuard({ target } = {}) {
  let config;
  const stop = (message) => {
    if (message) throw new Error(`[env-guard] ${message}`);
  };
  return {
    name: 'env-guard',
    configResolved(resolved) {
      config = resolved;
    },
    configureServer() {
      // Vitest also starts a dev server; TEST_ENV fixes its environment instead.
      if (config.mode === 'test') return;
      const url = config.env.VITE_SUPABASE_URL; // the effective value, shell overrides included
      stop(checkDevEnv({ url, target, live: liveHost(config.root) }));
    },
    configurePreviewServer() {
      const dir = path.resolve(config.root, config.build.outDir);
      stop(checkBundle({ dir, target, live: liveHost(config.root) }));
    },
  };
}
