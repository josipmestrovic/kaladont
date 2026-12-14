import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const korijen = path.dirname(fileURLToPath(import.meta.url));

// Jedinični testovi pokrivaju čistu TypeScript logiku u src/lib, pa im ne treba
// SvelteKit plugin iz vite.config.ts. Alias $lib treba rutama koje test uveze.
export default defineConfig({
  resolve: {
    alias: {
      $lib: path.resolve(korijen, 'src/lib'),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
