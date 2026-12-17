import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    // Setting watch to false ensures the process exits after the first run
    // This is useful if you cannot use the --run CLI flag for some reason
    watch: false,
  },
});
