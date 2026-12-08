/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.test.json' }] },
  setupFiles: ['<rootDir>/tests/setupEnv.ts'],
  collectCoverageFrom: ['src/services/**/*.ts', 'src/config/pricing.ts'],
  // The in-memory MongoDB can take a while to start the first time (binary download).
  testTimeout: 60_000,
};
