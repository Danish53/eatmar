import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

import userApi from './server/userApi.mjs'
import tenantApi from './server/tenantApi.mjs'

export default defineConfig({
  plugins: [react(), tenantApi(), userApi()],
})


