/**
 * `@vibe-message/*` workspace libraries resolved to their TypeScript sources.
 * Shared by jest.e2e.config.js (moduleNameMapper) and test-infra.ts (global
 * setup runs outside Jest's module registry), so suites never need a build.
 */
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');

const LIB_SOURCES = {
  '@vibe-message/common': 'libs/common/src/index.ts',
  '@vibe-message/config': 'libs/config/src/index.ts',
  '@vibe-message/logger': 'libs/logger/src/index.ts',
  '@vibe-message/shared-constants': 'libs/shared-constants/src/index.ts',
  '@vibe-message/queues': 'libs/modules/queues/src/index.ts',
  '@vibe-message/redis': 'libs/modules/redis/src/index.ts',
  '@vibe-message/web-push': 'libs/modules/web-push/src/index.ts',
  '@vibe-message/database': 'libs/persistence/database/src/index.ts',
};

/** Absolute source path of a library, or undefined for anything else. */
function libSource(request) {
  const relative = LIB_SOURCES[request];
  return relative ? path.join(ROOT, relative) : undefined;
}

module.exports = { LIB_SOURCES, ROOT, libSource };
