import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'brand/logo.png'],
      manifest: {
        name: 'Parobita',
        short_name: 'Parobita',
        lang: 'tr',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: '/icons/home/m0-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/home/m0-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: { importScripts: ['/push-sw.js'], navigateFallback: '/index.html', cleanupOutdatedCaches: true, clientsClaim: true, skipWaiting: true },
    }),
  ],
})
