import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * The web bundle is served by Android's WebViewAssetLoader from
 * https://appassets.androidplatform.net/assets/web/index.html, so every
 * asset URL must stay relative (`base: './'`).
 */
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsDir: 'assets',
    cssCodeSplit: false,
    sourcemap: false,
    reportCompressedSize: true,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          store: ['zustand'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
});
