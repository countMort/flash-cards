// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  // A personal study app talking to an API: render in the browser only.
  ssr: false,
  modules: ['@vite-pwa/nuxt'],
  // Installable app: manifest, icons and a service worker that caches the app
  // itself (not API data, which always comes fresh from the server).
  pwa: {
    registerType: 'autoUpdate',
    manifest: {
      name: 'Deutsch Karten',
      short_name: 'Karten',
      description: 'German vocabulary flash cards with spaced repetition',
      lang: 'en',
      theme_color: '#2f5bd3',
      background_color: '#f6f5f1',
      display: 'standalone',
      start_url: '/',
      icons: [
        { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
        { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    // The app is a single page: every page opens from the cached shell, so it
    // also starts offline. The shell is re-fetched with each new build.
    additionalManifestEntries: [{ url: '/', revision: String(Date.now()) }],
    generateSW: {
      navigateFallback: '/',
      globPatterns: ['**/*.{js,css,html,png,svg,ico}'],
    },
    client: { installPrompt: true },
  },
  css: ['~/assets/main.css'],
  runtimeConfig: {
    public: {
      // Override with NUXT_PUBLIC_API_BASE
      apiBase: 'http://localhost:3001/api',
    },
  },
  app: {
    head: {
      title: 'Deutsch Karten',
      htmlAttrs: { lang: 'en' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'theme-color', content: '#2f5bd3' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: 'Karten' },
      ],
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'icon', href: '/icon.svg', type: 'image/svg+xml' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/manifest.webmanifest' },
      ],
    },
  },
})
