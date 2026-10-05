import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: ['react-joyride']
  },
  server: {
    port: 3002,
    proxy: {
      '/api': {
        target: 'https://api.ecoridemw.com',
        changeOrigin: true
      },
      '/hubs': {
        target: 'https://api.ecoridemw.com',
        changeOrigin: true,
        ws: true
      }
    }
  },
  resolve: {
    alias: {
      '@': '/src'
    }
  }
})
