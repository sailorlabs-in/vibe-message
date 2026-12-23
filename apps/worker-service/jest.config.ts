// Unit specs of the worker (src/**/*.spec.ts). Workspace libs are mapped to their
// sources so the specs run without building the libs first.
export default {
  displayName: '@vibe-message/worker-service',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  rootDir: '.',
  setupFiles: ['<rootDir>/src/test-setup.ts'],
  testMatch: ['<rootDir>/src/**/*.spec.ts'],
  transform: {
    '^.+\\.[tj]s$': [
      'ts-jest',
      { tsconfig: '<rootDir>/tsconfig.spec.json', isolatedModules: true },
    ],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  moduleNameMapper: {
    '^@vibe-message/common$': '<rootDir>/../../libs/common/src/index.ts',
    '^@vibe-message/config$': '<rootDir>/../../libs/config/src/index.ts',
    '^@vibe-message/logger$': '<rootDir>/../../libs/logger/src/index.ts',
    '^@vibe-message/shared-constants$': '<rootDir>/../../libs/shared-constants/src/index.ts',
    '^@vibe-message/queues$': '<rootDir>/../../libs/modules/queues/src/index.ts',
    '^@vibe-message/redis$': '<rootDir>/../../libs/modules/redis/src/index.ts',
    '^@vibe-message/web-push$': '<rootDir>/../../libs/modules/web-push/src/index.ts',
    '^@vibe-message/database$': '<rootDir>/../../libs/persistence/database/src/index.ts',
  },
  collectCoverageFrom: ['src/**/*.ts', '!src/main.ts', '!src/**/*.spec.ts', '!src/test-setup.ts'],
  coverageDirectory: 'test-output/jest/coverage',
};
