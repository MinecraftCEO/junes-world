import { defineConfig } from 'vite';

/**
 * Dungeon Starter 3D - dev server config.
 * `host: true` exposes the server on the local network, so a phone can open the
 * same URL and test the mobile-first HUD without a build step.
 */
export default defineConfig({
  base: './',
  server: {
    host: true,
    port: 5173,
    open: true,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
  },
});
