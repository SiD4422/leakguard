import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

// Production CSP: blocks unexpected outbound calls so seller spreadsheets remain private.
const csp = {
  name: 'csp',
  apply: 'build' as const,
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content:
          "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; worker-src 'self' blob:; connect-src 'self' https://formspree.io; form-action 'self' https://formspree.io",
      },
      injectTo: 'head-prepend' as const,
    },
  ],
};

export default defineConfig({
  plugins: [react(), tailwind(), csp],
  worker: { format: 'es' },
});
