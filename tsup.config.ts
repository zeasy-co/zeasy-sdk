import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts', bff: 'src/bff.ts', browser: 'src/browser.ts', selection: 'src/selection/index.ts', webhooks: 'src/webhooks.ts' },
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  target: 'node22',
});
