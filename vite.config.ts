import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // GitHub Pages menyajikan aplikasi di /teman-jalan/; lokal tetap di /
  base: process.env.BASE_PATH ?? '/',
  server: { host: true }, // supaya bisa dibuka dari HP di jaringan yang sama
  preview: { host: true },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Teman Jalan – Travel Planner',
        short_name: 'Teman Jalan',
        description: 'Jadwal jalan-jalan tanpa jam bentrok, peta daerah yang sudah dikunjungi, foto, serta kesan & pesan tiap tempat.',
        lang: 'id',
        theme_color: '#0f766e',
        background_color: '#f8fafc',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        // Potongan peta yang pernah dibuka disimpan, jadi peta tetap tampil saat sinyal hilang.
        runtimeCaching: [{
          urlPattern: /^https:\/\/tile\.openstreetmap\.org\//,
          handler: 'CacheFirst',
          options: { cacheName: 'peta', expiration: { maxEntries: 400, maxAgeSeconds: 30 * 24 * 3600 }, cacheableResponse: { statuses: [0, 200] } },
        }],
      },
    }),
  ],
})
