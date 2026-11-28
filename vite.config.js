import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import vuetify from 'vite-plugin-vuetify';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig(({ mode }) => {
  // адрес бэкенда YumeFlix для dev-сервера: API_URL в .env / окружении, по умолчанию локальный
  const env = loadEnv(mode, process.cwd(), '');
  const api = env.API_URL || 'http://localhost:3000';

  return {
    plugins: [vue(), vuetify({ autoImport: true })],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5173,
      // changeOrigin: false — бэкенд видит исходный Host и строит верные redirect_uri для Google/Apple
      proxy: { '/api': { target: api, changeOrigin: false } },
    },
    build: { outDir: 'dist', emptyOutDir: true },
  };
});
