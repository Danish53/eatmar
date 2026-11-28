import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(async ({ mode }) => {
  if (mode === 'static-preview') return { plugins: [react()] }
  const [{ default: tenantApi }, { default: userApi }] = await Promise.all([
    import('./server/tenantApi.mjs'),
    import('./server/userApi.mjs'),
  ])
  return { plugins: [react(), tenantApi(), userApi()] }
})
