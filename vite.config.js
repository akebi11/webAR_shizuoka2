import { defineConfig } from 'vite';

// command === 'build' のとき GitHub Pages のサブパスを設定
// dev では '/' のままなので localhost で普通に動く
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/webAR_shizuoka/' : '/',
  plugins: [],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        ar: 'ar.html',
      }
    }
  }
}));
