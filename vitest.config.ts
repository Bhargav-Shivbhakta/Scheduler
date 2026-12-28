import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['{tools,engines,packs,platform,apps}/**/*.test.{ts,tsx}'], exclude: ['old/**', '**/node_modules/**'] } });
