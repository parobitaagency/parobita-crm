import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  build: { rolldownOptions: { input: ['index.html', 'harita-deneme.html'] } }, // geçici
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
          { src: '/icons/m0-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/m0-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      // Demo indirme parçaları büyük ve internet ister: telefona önden yüklenmesin
      workbox: { globIgnores: ['**/deneme-*', '**/harita-*', '**/*.wasm', '**/esbuild-*', '**/maplibre*', '**/browser-*', '**/paket-*', '**/harita-*'], navigateFallbackDenylist: [/^\/api\//], importScripts: ['/push-sw.js'], navigateFallback: '/index.html', cleanupOutdatedCaches: true, clientsClaim: true, skipWaiting: true },
    }),
  ],
})
