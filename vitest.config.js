import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['server/test/**/*.test.js'], setupFiles: ['server/test/setup.js'] },
});
