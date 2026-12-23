import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  const rawApiUrl = env.VITE_API_URL || '';
  const isAbsoluteUrl = /^https?:\/\//i.test(rawApiUrl);
  const proxyTarget = isAbsoluteUrl
    ? rawApiUrl.replace(/\/api\/?$/, '')
    : env.VITE_BACKEND_URL || 'http://localhost:3201';

  return {
    plugins: [react()],
    resolve: {
      // Keep in sync with `paths` in tsconfig.json.
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '@vibe-message/shared-constants': fileURLToPath(
          new URL('../../libs/shared-constants/src/index.ts', import.meta.url)
        ),
      },
    },
    optimizeDeps: {
      include: ['@iconify/react'],
    },
    build: {
      target: 'es2015',
      rollupOptions: {
        output: {
          // Long-lived vendor chunks so app deploys do not bust their cache.
          manualChunks: {
            react: ['react', 'react-dom', 'react-router-dom'],
            redux: ['@reduxjs/toolkit', 'react-redux'],
            gsap: ['gsap', '@gsap/react'],
            icons: ['@remixicon/react', '@iconify/react'],
            crypto: ['crypto-js', 'axios'],
          },
        },
      },
    },
    server: {
      host: true,
      port: parseInt(env.FRONTEND_PORT || '3200', 10),
      strictPort: true,
      headers: {
        // Allow service worker to control the root scope
        'Service-Worker-Allowed': '/',
      },
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
