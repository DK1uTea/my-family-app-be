import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@app/core': resolve('libs/core/src'),
      '@app/contracts': resolve('libs/contracts/src'),
      '@app/layer-data': resolve('libs/layer-data/src'),
      '@app/third-party': resolve('libs/third-party/src'),
      '@app/schema': resolve('drizzle/schema'),
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
});
