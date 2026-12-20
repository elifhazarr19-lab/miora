import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { devApi } from './server/devApi.ts'

export default defineConfig({
  plugins: [react(), devApi()],
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
  },
})
