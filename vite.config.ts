import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // React and MUI change far less often than app code. Keeping them in
        // their own chunks lets a release invalidate ~500 KB instead of ~1 MB.
        // Charts, maps, calendar and xlsx already split per route on their own.
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/,
              priority: 30
            },
            {
              name: 'vendor-mui',
              test: /node_modules[\\/]@mui[\\/]/,
              priority: 20
            }
          ]
        }
      }
    }
  },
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
