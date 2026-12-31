// Stops `vite build` when a required value is missing. Without this the build
// succeeds and the published site is blank; a failed build is never published.
export function requireEnv(names) {
  return {
    name: 'require-env',
    configResolved({ command, env }) {
      const missing = command === 'build' ? names.filter((name) => !env[name]) : [];
      if (missing.length)
        throw new Error(
          `Missing ${missing.join(' and ')}. Set it in Vercel (Settings > Environment Variables) or in a local .env file, then build again.`
        );
    },
  };
}
