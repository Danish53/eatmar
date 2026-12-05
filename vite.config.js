import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(async ({ mode }) => {
  const { demoValidationPlugin } = await import('./server/invoiceDemoValidation.mjs')
  if (mode === 'static-preview') return { plugins: [react(), demoValidationPlugin()] }
  const [{ default: tenantApi }, { default: userApi }] = await Promise.all([
    import('./server/tenantApi.mjs'),
    import('./server/userApi.mjs'),
  ])
  return { plugins: [react(), demoValidationPlugin(), tenantApi(), userApi()] }
})
