import { defineConfig } from 'vite';

// The Google OAuth client only allows http://localhost:5173 as its origin,
// so the dev server must never fall back to another port.
export default defineConfig({
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
});
