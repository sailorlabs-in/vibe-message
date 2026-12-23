/**
 * End-to-end suites for the gateway and the worker service.
 *
 *   npm run test:e2e               every suite, with coverage
 *   npm run test:e2e:fast          every suite, no coverage
 *   npm run test:e2e -- <pattern>  only matching spec files
 *
 * Each suite boots the real Nest application against a throwaway Postgres
 * database and a dedicated Redis DB (see .env.test.example). External services
 * (the vibe-message SDK, Web Push delivery, SMTP) are stubbed.
 */
const { LIB_SOURCES } = require('./tools/e2e/lib-aliases');

const swcConfig = {
  swcrc: false,
  sourceMaps: 'inline',
  module: { type: 'commonjs' },
  jsc: {
    target: 'es2021',
    keepClassNames: true,
    parser: { syntax: 'typescript', decorators: true },
    transform: {
      legacyDecorator: true,
      decoratorMetadata: true,
      useDefineForClassFields: false,
    },
  },
};

const escape = (name) => name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

module.exports = {
  displayName: 'e2e',
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/apps/*/test/**/*.e2e-spec.ts'],
  transform: { '^.+\\.ts$': ['@swc/jest', swcConfig] },
  moduleFileExtensions: ['ts', 'js', 'json'],
  moduleNameMapper: {
    // Libraries resolve to source so coverage and stack traces point at it.
    ...Object.fromEntries(
      Object.entries(LIB_SOURCES).map(([name, source]) => [
        `^${escape(name)}$`,
        `<rootDir>/${source}`,
      ])
    ),
    // Outside services never leave the machine.
    '^vibe-message$': '<rootDir>/tools/e2e/mocks/vibe-message.ts',
    '^web-push$': '<rootDir>/tools/e2e/mocks/web-push.ts',
    '^nodemailer$': '<rootDir>/tools/e2e/mocks/nodemailer.ts',
  },
  setupFiles: ['<rootDir>/tools/e2e/load-env.ts'],
  globalSetup: '<rootDir>/tools/e2e/global-setup.ts',
  globalTeardown: '<rootDir>/tools/e2e/global-teardown.ts',
  // Suites share one database and Redis DB: run them one at a time.
  maxWorkers: 1,
  testTimeout: 30000,
  forceExit: true,

  coverageProvider: 'v8',
  coverageDirectory: '<rootDir>/coverage/e2e',
  coverageReporters: ['text', 'text-summary', 'lcov', 'json-summary'],
  coverageThreshold: {
    global: {
      statements: 85,
      lines: 85,
      functions: 85,
      branches: 68,
    },
  },
  collectCoverageFrom: [
    'apps/gateway/src/**/*.ts',
    'apps/worker-service/src/**/*.ts',
    'libs/common/src/**/*.ts',
    'libs/config/src/**/*.ts',
    'libs/modules/*/src/**/*.ts',
    'libs/persistence/database/src/lib/database.service.ts',
  ],
  // Wiring, declarations, specs and data shapes carry no behaviour worth measuring.
  coveragePathIgnorePatterns: [
    '/node_modules/',
    '/main\\.ts$',
    '\\.module\\.ts$',
    '\\.entity\\.ts$',
    '\\.spec\\.ts$',
    '/index\\.ts$',
    '/dtos/',
    '/types/',
    '/constants/',
    '\\.d\\.ts$',
  ],
};
