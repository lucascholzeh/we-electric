import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import { localOptions } from './scripts/local-config.js'

export default defineConfig(({ mode }) => ({
  ...(mode === 'catalogo-local' ? localOptions(process.env) : {}),
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
}))
