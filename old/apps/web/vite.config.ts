import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const icon = (src: string, sizes: string, purpose = 'any') => ({
  src,
  sizes,
  type: 'image/png',
  purpose,
});

// With VITE_API_MODE=http no mock code is bundled (see scripts/check-production.mjs).
const mocks = process.env['VITE_API_MODE'] !== 'http';

export default defineConfig({
  define: { __MOCKS__: JSON.stringify(mocks) },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: {
        name: 'Scheduler',
        short_name: 'Scheduler',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#1f4d3a',
        icons: [
          icon('/icons/icon-192.png', '192x192'),
          icon('/icons/icon-512.png', '512x512'),
          icon('/icons/icon-maskable-512.png', '512x512', 'maskable'),
        ],
      },
      injectManifest: { globPatterns: ['**/*.{js,css,html,png,svg}'] },
    }),
  ],
  build: { outDir: 'dist' },
});
