import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

// `vite build` builds the local app served by the CLI; `vite build --mode site` the public site.
export default defineConfig(({ mode }) => ({
  plugins: [vue()],
  base: './',
  build:
    mode === 'site'
      ? { outDir: 'dist-site', rollupOptions: { input: 'site.html' } }
      : { outDir: 'dist' },
}));
