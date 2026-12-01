import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts', bff: 'src/bff.ts', browser: 'src/browser.ts', selection: 'src/selection/index.ts' },
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  target: 'node22',
});
