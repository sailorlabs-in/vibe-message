import baseConfig from '../../eslint.config.mjs';

export default [
  ...baseConfig,
  {
    files: ['**/*.json'],
    rules: {
      '@nx/dependency-checks': [
        'error',
        {
          ignoredFiles: [
            '{projectRoot}/eslint.config.{js,cjs,mjs,ts,cts,mts}',
            '{projectRoot}/rollup.config.{js,cjs,mjs,ts,cts,mts}',
          ],
          // Build tooling and platform binaries used by rollup, not by the SDK source.
          ignoredDependencies: [
            '@rollup/plugin-typescript',
            '@rollup/rollup-linux-x64-gnu',
            '@rollup/rollup-linux-x64-musl',
            '@types/crypto-js',
            'rollup',
            'tslib',
            'typescript',
          ],
        },
      ],
    },
    languageOptions: {
      parser: await import('jsonc-eslint-parser'),
    },
  },
  {
    // Browser SDK: the CLI and examples are plain scripts, not module code.
    ignores: ['**/out-tsc', 'bin/**', 'examples/**'],
  },
];
