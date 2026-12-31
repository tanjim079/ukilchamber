import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { envGuard, TEST_ENV } from './config/envGuard.js'
import { requireEnv } from './config/requireEnv.js'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const { SUPABASE_TARGET } = loadEnv(mode, process.cwd(), 'SUPABASE_TARGET')
  return {
    plugins: [
      react(),
      envGuard({ target: SUPABASE_TARGET }),
      requireEnv(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']),
    ],
    test: {
      env: TEST_ENV,
      setupFiles: ['./tests/setup.js'],
      hookTimeout: 30000,
      testTimeout: 20000,
    },
  }
})
