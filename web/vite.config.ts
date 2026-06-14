import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The backend serves web/dist in prod from the same origin, so app code uses
// relative /api and /ws paths. In dev we proxy them to the local server.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': { target: 'http://localhost:8787', changeOrigin: true },
      '/ws': { target: 'http://localhost:8787', ws: true, changeOrigin: true },
    },
  },
});
