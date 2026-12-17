import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const nm = (pkgs: string) => new RegExp(`[\\\\/]node_modules[\\\\/](${pkgs})[\\\\/]`)

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Ask before swapping in a new version, so an update never reloads the page mid-entry.
      registerType: 'prompt',
      manifest: {
        id: '/',
        name: 'Paisa — Monthly Budget',
        short_name: 'Paisa',
        description: 'Plan your salary, track spending and see how you are doing. Works offline and syncs to your account.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#059669',
        background_color: '#f8fafc',
        categories: ['finance', 'productivity'],
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Transactions', url: '/transactions', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: 'Reports', url: '/reports', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        // Precache the whole app (all lazy chunks too) so every screen works offline.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,webmanifest}'],
        navigateFallback: '/index.html',
        // /api/* (email verification links, Google sign-in, sync) must always reach the server.
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        // Opens the app when a reminder notification is tapped.
        importScripts: ['sw-notifications.js'],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          // Only the listed packages go in each vendor chunk; shared helpers stay where they are used.
          includeDependenciesRecursively: false,
          groups: [
            { name: 'xlsx', test: nm('xlsx'), priority: 40 },
            {
              name: 'recharts',
              test: nm('recharts|d3-[a-z-]+|victory-vendor|@reduxjs|react-redux|reselect|immer|es-toolkit|decimal\\.js-light|eventemitter3|internmap'),
              priority: 30,
            },
            { name: 'motion', test: nm('framer-motion|motion-dom|motion-utils'), priority: 20 },
            { name: 'react', test: nm('react|react-dom|react-router|react-router-dom|scheduler|cookie|set-cookie-parser'), priority: 10 },
          ],
        },
      },
    },
  },
  server: {
    host: true,
    // In development the API runs on 127.0.0.1:4100 (cd server && npm run dev).
    proxy: { '/api': { target: 'http://127.0.0.1:4100', changeOrigin: false } },
  },
  preview: { proxy: { '/api': { target: 'http://127.0.0.1:4100', changeOrigin: false } } },
})
