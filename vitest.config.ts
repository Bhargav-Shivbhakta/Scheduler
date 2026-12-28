import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['{tools,engines,packs,platform,shared,apps}/**/*.test.{ts,tsx}'], exclude: ['old/**', '**/node_modules/**'] } });
