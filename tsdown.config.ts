import { defineConfig } from 'tsdown';

export default defineConfig({
  exports: true,
  format: ['cjs', 'es'],
  dts: { resolve: ['type-fest'] },
  sourcemap: true,
  tsconfig: 'tsconfig.src.json',
});
