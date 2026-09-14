import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  optimizeDeps: {
    exclude: ['maplibre-gl'],
  },
  server: {
    port: 5173,
    strictPort: true,
    host: '0.0.0.0',
    // Project lives inside OneDrive; native fs watchers throw EBUSY when the
    // cloud client briefly locks newly-synced files. Polling avoids that.
    watch: {
      usePolling: true,
      interval: 300,
      awaitWriteFinish: { stabilityThreshold: 400, pollInterval: 100 },
    },
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        ws: true,
      },
    },
  },
})
