import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

// In development and preview the PWA sends /api to the backend, so the browser
// sees one domain, as it will when the app is hosted.
const API_PROXY = { '/api': 'http://localhost:3000' };

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // A new version waits until every open tab of the app is closed, or until
      // someone presses Update (`new-version.tsx`), so a form that is being
      // filled in is never reloaded.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'HOA Hub',
        short_name: 'HOA Hub',
        description: 'The website for your homeowners association.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#173B2D',
        // Pine, like the gate that comes after it.
        background_color: '#173B2D',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // The service worker stores the app's own files only. It never answers
        // for /api and never stores an API response (WEB-12).
        navigateFallbackDenylist: [/^\/api\//],
        // The app's fonts too, in the two alphabets it uses, so text looks right offline.
        globPatterns: ['**/*.{js,css,html}', 'assets/*-latin-[0-9ex]*.woff2'],
        // The public home page, the policy pages, their serif font and the 3D village are for a
        // visitor of the site. Someone who uses the app does not download them ahead (WEB-13).
        globIgnores: [
          '**/front-page-*',
          '**/front-motion-*',
          '**/village-scene-*',
          '**/village-film-*',
          '**/policy-page-*',
          '**/instrument-serif-*',
        ],
      },
    }),
  ],
  server: { proxy: API_PROXY },
  preview: { proxy: API_PROXY },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.spec.{ts,tsx}'],
    setupFiles: ['./src/test-setup.ts'],
    // Put back anything a test stubbed, such as `fetch`, after each test (TEST-9).
    unstubGlobals: true,
  },
});
