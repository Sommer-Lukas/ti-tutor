import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

import { sitePages } from './src/site/plugin'

// Allows the AI to use several processor cores when there is no graphics card.
// The live site gets the same headers from public/staticwebapp.config.json.
const headers = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), vueDevTools(), sitePages()],
  server: { headers },
  preview: { headers },
  worker: { format: 'es' },
  // Prepared at startup; otherwise the first use of the AI reloads the page in development.
  optimizeDeps: { include: ['@mlc-ai/web-llm', '@wllama/wllama'] },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
