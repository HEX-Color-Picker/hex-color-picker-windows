import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Tauri expects a fixed port and no screen clearing in dev.
export default defineConfig({
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        picker: resolve(import.meta.dirname, 'picker.html'),
      },
    },
  },
});
