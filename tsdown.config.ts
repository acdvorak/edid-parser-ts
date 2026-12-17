import { defineConfig } from 'tsdown';

export default defineConfig({
  exports: true,
  format: ['cjs', 'es'],
  dts: true,
  deps: { dts: { alwaysBundle: ['type-fest'] } },
  sourcemap: true,
  target: 'es2020',
  tsconfig: 'tsconfig.src.json',
});
