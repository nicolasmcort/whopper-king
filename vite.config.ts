import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// https://vite.dev/config/
// Builds: `vite build --mode client` | `vite build --mode admin`
export default defineConfig(({ mode }) => {
  const role = mode === 'admin' ? 'admin' : 'client';
  const outDir = role === 'admin' ? 'dist-admin' : 'dist-client';
  const isAdmin = role === 'admin';

  return {
    // GitHub Pages del repo público: https://nicolasmcort.github.io/whopper-king/
    base: process.env.GITHUB_PAGES === 'true' ? '/whopper-king/' : '/',
    // Cachés separadas: cliente y admin no se pisan al correr en paralelo
    cacheDir: role === 'admin' ? 'node_modules/.vite-admin' : 'node_modules/.vite-client',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'wk-admin-html-trim',
        transformIndexHtml(html) {
          if (!isAdmin) return html;
          // El preload del hero del cliente no aplica al admin (roba LCP/red en Lighthouse móvil).
          return html
            .replace(
              /<!--\s*LCP: hero[\s\S]*?<link[\s\S]*?a86a1986[\s\S]*?\/>\s*/i,
              '',
            )
            .replace(
              'content="Pide hamburguesas, almuerzos y bebidas en Whopper King (Pasto). Menú, carrito y pago en local o a domicilio."',
              'content="Panel de administración Whopper King: inventario, historial y estadísticas del local."',
            )
            .replace('content="#ed6047"', 'content="#2457c5"')
            .replace('href="/favicon.svg"', 'href="/favicon-admin.svg"')
            .replace('<title>Inicio - Whopper King</title>', '<title>Admin - Whopper King</title>');
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: isAdmin
          ? ['favicon-admin.svg']
          : ['favicon.svg', 'figma-assets/**/*.webp'],
        manifest: {
          name: isAdmin ? 'Whopper King Admin' : 'Whopper King',
          short_name: isAdmin ? 'WK Admin' : 'Whopper King',
          description: isAdmin
            ? 'Panel de personal: inventario, correcciones y cocina (offline-first).'
            : 'Menú y pedidos Whopper King (Pasto). Navega el menú sin internet.',
          theme_color: isAdmin ? '#2457c5' : '#ed6047',
          background_color: isAdmin ? '#f7f9fb' : '#fffcf8',
          display: 'standalone',
          lang: 'es-CO',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: isAdmin ? '/favicon-admin.svg' : '/favicon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any',
            },
          ],
        },
        workbox: {
          // Admin: no precachear PNGs/WebP Figma (SW pesado → TBT/Lighthouse).
          globPatterns: isAdmin
            ? ['**/*.{js,css,html,ico,svg,woff2}']
            : ['**/*.{js,css,html,ico,svg,woff2,webp,png}'],
          navigateFallback: 'index.html',
          runtimeCaching: [
            {
              // Menú API: network-first; si falla, cache
              urlPattern: ({ url }) => url.pathname.includes('/api/v1/menu'),
              handler: 'NetworkFirst',
              options: {
                cacheName: `${role}-menu-api`,
                networkTimeoutSeconds: 4,
                expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: ({ request }) => request.destination === 'image',
              handler: 'CacheFirst',
              options: {
                cacheName: `${role}-images`,
                expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 14 },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      outDir,
      emptyOutDir: true,
      // Sin sourceMappingURL en prod: Lighthouse no descarga .map (ahorro de red).
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (
              id.includes('node_modules/react-dom') ||
              id.includes('node_modules/react/') ||
              id.includes('node_modules\\react-dom') ||
              id.includes('node_modules\\react\\')
            ) {
              return 'react-vendor';
            }
            if (id.includes('amazon-cognito-identity-js')) return 'cognito';
            if (id.includes('@fontsource')) return 'fonts';
            if (
              id.includes('framer-motion') ||
              id.includes('node_modules/three') ||
              id.includes('@react-three')
            ) {
              return 'motion-3d';
            }
          },
        },
      },
      chunkSizeWarningLimit: 900,
    },
    define: {
      // Cognito/buffer esperan `global` (Node); en el navegador no existe
      global: 'globalThis',
      // respaldo si alguien olvida .env.[mode]
      'import.meta.env.VITE_APP_ROLE': JSON.stringify(
        process.env.VITE_APP_ROLE || role,
      ),
    },
    optimizeDeps: {
      include: ['amazon-cognito-identity-js'],
    },
  };
});
