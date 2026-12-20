import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  optimizeDeps: { entries: ['index.html'] },
  plugins: [react(), tailwind()],
  server: {
    watch: {
      ignored: [
        '**/target/**',
        '**/src-tauri/gen/**',
        '**/artifacts/**',
        '**/references-local/**',
        '**/tests/test-results/**',
      ],
    },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/')) {
            if (/\/(?:motion|framer-motion|motion-dom|motion-utils)\//.test(id)) return 'motion'
            if (/\/(?:react|react-dom|scheduler)\//.test(id)) return 'react'
          }
        },
      },
    },
  },
})
