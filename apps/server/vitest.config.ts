import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Opening a test database and hashing a PIN take a moment. A busy computer or a slow CI
    // runner can pass the 10 second default, which made tests fail for no real reason.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
