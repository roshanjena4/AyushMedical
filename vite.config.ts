import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      // Only the app shell is cached. Business data always comes from the server.
      // The 3D login picture is fetched only when needed, not with every app update.
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['**/herb-scene-*.js'] },
      manifest: {
        name: 'Ayush Business Manager',
        short_name: 'Ayush',
        description: 'Daily sales, expenses, purchases and agency outstanding for Ayush Ayurvedic.',
        lang: 'en-IN',
        start_url: '/',
        display: 'standalone',
        background_color: '#f7f6f2',
        theme_color: '#dce8de',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Daily sales', url: '/sales' },
          { name: 'Purchases', url: '/purchases' },
        ],
      },
    }),
  ],
})
