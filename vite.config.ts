import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // woff2: the ticket's typeface, so it's there offline too.
        globPatterns: ['**/*.{js,css,html,woff2}'],
        // The board's Chinese bitmap typeface is about 400 KB: fetched only when the board
        // is first shown, then kept, rather than downloaded by everyone on install.
        globIgnores: ['**/fusion-pixel-*'],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/fusion-pixel-[^/]+\.woff2$/,
            handler: 'CacheFirst',
            options: { cacheName: 'board-font', expiration: { maxEntries: 2 } },
          },
        ],
        // Never cache the AI API calls — they're POST requests anyway (never
        // cached by the Cache API) and reminder timing depends on fresh data.
        // /__/auth/* is Firebase's sign-in helper, proxied by vercel.json: the
        // redirect flow navigates to it, and answering that navigation with the
        // cached app shell would break sign-in.
        navigateFallbackDenylist: [/^\/api\//, /^\/__\//],
      },
      manifest: {
        name: '課表掃描與上課提醒',
        short_name: '課表掃描',
        description: '上傳課表截圖或 PDF,辨識成結構化課表,並提供上課提醒。',
        lang: 'zh-TW',
        // The page background (cream), matching the theme-color meta tags in index.html.
        theme_color: '#f7f5ee',
        background_color: '#f7f5ee',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
})
