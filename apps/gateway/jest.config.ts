// Unit specs of the gateway (src/<feature>/... .spec.ts). Workspace libs are mapped to
// their sources so specs run without building the libs. E2E specs live in test/.
export default {
  displayName: '@vibe-message/gateway',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: ['<rootDir>/src/**/*.spec.ts'],
  passWithNoTests: true,
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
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
  collectCoverageFrom: ['src/**/*.ts', '!src/main.ts', '!src/**/*.spec.ts'],
  coverageDirectory: 'test-output/jest/coverage',
};
