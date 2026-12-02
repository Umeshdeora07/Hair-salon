import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' keeps every asset path relative, so the build works from any
// folder or sub-path (a static host, GitHub Pages, a phone demo link).
// React code runs on Preact's compat layer in production: same API,
// ~45 KB less to download on slow mobile data.
export default defineConfig(({ command }) => ({
  base: './',
  plugins: [react()],
  resolve:
    command === 'build'
      ? {
          alias: [
            { find: 'react-dom/client', replacement: 'preact/compat/client' },
            { find: 'react-dom', replacement: 'preact/compat' },
            { find: 'react/jsx-runtime', replacement: 'preact/jsx-runtime' },
            { find: 'react/jsx-dev-runtime', replacement: 'preact/jsx-dev-runtime' },
            { find: /^react$/, replacement: 'preact/compat' },
          ],
        }
      : undefined,
  // The app lives at /app/; the home page (landing/index.html) is copied to the site root.
  build: { target: 'es2019', cssTarget: 'chrome80', outDir: 'dist/app', emptyOutDir: true },
}));
