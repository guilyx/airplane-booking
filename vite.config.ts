import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode singlefile` inlines every asset into one HTML file (the shareable preview).
// GitHub Pages serves the normal build under /<repo>/, set through BASE_PATH in CI.
export default defineConfig(({ mode }) => ({
  base: mode === 'singlefile' ? './' : (process.env.BASE_PATH ?? '/'),
  plugins: [react(), ...(mode === 'singlefile' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'singlefile' ? 'dist-preview' : 'dist' },
  test: { include: ['src/**/*.test.ts'] },
}));
