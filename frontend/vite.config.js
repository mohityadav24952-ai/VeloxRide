import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import autoprefixer from 'autoprefixer'
import tailwindcss from 'tailwindcss'
import tailwindConfig from './tailwind.config.js'

// In development the site runs on 5180 and passes API calls to the backend,
// so both behave as one address, exactly like in production.
const backend = process.env.BACKEND_URL || 'http://localhost:3000'
const apiPaths = ['/users', '/captains', '/maps', '/rides', '/payments', '/admin-api', '/track', '/push', '/config', '/health']

export default defineConfig({
  plugins: [react()],
  // Imported here, not in postcss.config.js, so the dev server restarts with the new
  // colours when tailwind.config.js changes. Tailwind itself keeps the old file in memory.
  css: { postcss: { plugins: [tailwindcss(tailwindConfig), autoprefixer()] } },
  server: {
    port: 5180, // not Vite's usual 5173, so it can run next to another project
    strictPort: true,
    proxy: {
      ...Object.fromEntries(apiPaths.map(path => [`^${path}(/|\\?|$)`, backend])),
      '/socket.io': { target: backend, ws: true },
    },
  },
})
