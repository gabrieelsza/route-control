import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 30000,
    env: {
      NODE_ENV: 'test',
      PORT: '3334',
      DATABASE_URL: 'file:./test.db',
      JWT_SECRET: 'test-secret-controle-rotas-mvp-32-chars-minimum',
      FRONTEND_URL: 'http://localhost:5174',
      GEOCODING_PROVIDER: 'mock',
      ROUTING_PROVIDER: 'local',
    },
  },
});
