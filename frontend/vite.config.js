import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const standalone = mode === 'standalone';
  const proxy = { '/api': { target: env.API_PROXY_TARGET || 'http://127.0.0.1:4000', changeOrigin: true } };
  return {
    plugins: [react(), standalone && viteSingleFile()],
    server: { port: 5173, proxy, fs: { allow: [path.resolve(import.meta.dirname, '..')] } },
    preview: { port: 4173, proxy },
    build: standalone
      ? { outDir: 'dist-standalone', copyPublicDir: false, assetsInlineLimit: 100_000_000 }
      : {
          chunkSizeWarningLimit: 900,
          rolldownOptions: {
            output: {
              codeSplitting: {
                groups: [
                  { name: 'three', test: /node_modules[\\/]three[\\/]/ },
                  { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
                ],
              },
            },
          },
        },
  };
});
