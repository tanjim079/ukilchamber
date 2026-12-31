import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { afterEach, describe, expect, it } from 'vitest';
import { createServer, preview } from 'vite';
import { checkDevEnv, envGuard, liveHost } from '../config/envGuard.js';

const LIVE = 'https://live-project.supabase.co';
const dirs = [];
const project = (files) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'env-guard-'));
  dirs.push(root);
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  }
  return root;
};
const shell = process.env.VITE_SUPABASE_URL;
afterEach(() => {
  process.env.VITE_SUPABASE_URL = shell;
  dirs.splice(0).forEach((dir) => fs.rmSync(dir, { recursive: true, force: true }));
});

describe('checkDevEnv', () => {
  const live = 'live-project.supabase.co';
  it('allows this machine only by default', () => {
    for (const url of ['http://127.0.0.1:54321', 'http://localhost:54321', 'http://[::1]:54321'])
      expect(checkDevEnv({ url, live })).toBeNull();
    expect(checkDevEnv({ url: 'http://127.0.0.1.evil.test', live })).toMatch(/remote project/);
  });
  it('refuses the live project even when it is labelled staging', () => {
    expect(checkDevEnv({ url: LIVE, live })).toMatch(/live project/);
    expect(checkDevEnv({ url: LIVE, live, target: 'staging' })).toMatch(/live project/);
  });
  it('needs an explicit label for another remote project', () => {
    const url = 'https://staging-project.supabase.co';
    expect(checkDevEnv({ url, live })).toMatch(/SUPABASE_TARGET=staging/);
    expect(checkDevEnv({ url, live, target: 'staging' })).toBeNull();
  });
  it('refuses a missing or broken URL', () => {
    for (const url of [undefined, '', 'your_supabase_url']) expect(checkDevEnv({ url, live })).toMatch(/missing/);
  });
  it('does not print the value it refused', () => {
    expect(checkDevEnv({ url: LIVE, live })).not.toContain('live-project');
  });
});

it('reads the live host from .env in the usual spellings', () => {
  for (const line of [`VITE_SUPABASE_URL=${LIVE}`, `VITE_SUPABASE_URL="${LIVE}" # note`, `export VITE_SUPABASE_URL = '${LIVE}'`])
    expect(liveHost(project({ '.env': `A=1\n${line}\n` }))).toBe('live-project.supabase.co');
  expect(liveHost(project({}))).toBe('');
});

describe('starting Vite', () => {
  const dev = async (root) => {
    const server = await createServer({
      root, configFile: false, mode: 'development', logLevel: 'silent',
      server: { middlewareMode: true, ws: false }, plugins: [envGuard()],
    });
    await server.close();
  };
  it('refuses the tracked .env, accepts .env.local, and honours shell overrides', async () => {
    delete process.env.VITE_SUPABASE_URL;
    await expect(dev(project({ '.env': `VITE_SUPABASE_URL=${LIVE}` }))).rejects.toThrow(/live project/);
    const safe = { '.env': `VITE_SUPABASE_URL=${LIVE}`, '.env.local': 'VITE_SUPABASE_URL=http://127.0.0.1:54321' };
    await expect(dev(project(safe))).resolves.toBeUndefined();
    process.env.VITE_SUPABASE_URL = LIVE;
    await expect(dev(project(safe))).rejects.toThrow(/live project/);
  });
  it('refuses to preview a build that contains the live project', async () => {
    const root = project({ '.env': `VITE_SUPABASE_URL=${LIVE}`, 'dist/index.html': '', 'dist/assets/a.js': `"${LIVE}"` });
    await expect(preview({ root, configFile: false, logLevel: 'silent', plugins: [envGuard()] })).rejects.toThrow(/live project/);
  });
});

describe('the test environment itself', () => {
  it('points at this machine and blocks other hosts', async () => {
    expect(import.meta.env.VITE_SUPABASE_URL).toBe('http://127.0.0.1:54321');
    await expect(fetch('https://example.com')).rejects.toThrow(/Blocked external request/);
  });
});
