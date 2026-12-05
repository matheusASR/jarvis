import { defineConfig } from 'vitest/config';
import { loadEnv, type Plugin, type PreviewServer, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

function serveLocalProfile(server: ViteDevServer | PreviewServer) {
  if (!server.config.envDir) return;
  const name = loadEnv(
    'development',
    server.config.envDir,
    'JARVIS_LOCAL_',
  ).JARVIS_LOCAL_DISPLAY_NAME?.trim();
  server.middlewares.use('/__jarvis/local-profile', (request, response, next) => {
    const address = request.socket.remoteAddress ?? '';
    const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(request.headers.host ?? '');
    if (
      request.method !== 'GET' ||
      !localHost ||
      !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address)
    ) {
      next();
      return;
    }
    response.setHeader('Cache-Control', 'no-store');
    if (!name) {
      response.statusCode = 204;
      response.end();
      return;
    }
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.end(JSON.stringify({ displayName: name }));
  });
}

const localProfile: Plugin = {
  name: 'jarvis-local-profile',
  apply: 'serve',
  configureServer: serveLocalProfile,
  configurePreviewServer: serveLocalProfile,
};

export default defineConfig({
  plugins: [
    localProfile,
    react(),
    tailwindcss(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      manifest: false,
      injectManifest: { globPatterns: ['**/*.{js,css,html,png,jpg,webp,woff2,webmanifest}'] },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/@supabase/')) return 'supabase';
          if (id.includes('/node_modules/framer-motion/') || id.includes('/node_modules/motion-'))
            return 'motion';
          if (
            id.includes('/node_modules/zod/') ||
            id.includes('/node_modules/react-hook-form/') ||
            id.includes('/node_modules/@hookform/')
          )
            return 'forms';
        },
      },
    },
  },
  test: { include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'], environment: 'node' },
});
