import nextEslintPluginNext from '@next/eslint-plugin-next';
import nx from '@nx/eslint-plugin';
import baseConfig from '../../eslint.config.mjs';

export default [
  { plugins: { '@next/next': nextEslintPluginNext } },
  ...nx.configs['flat/react-typescript'],
  ...baseConfig,
  {
    ignores: [
      '.next/**/*',
      '**/out-tsc',
      'next-env.d.ts',
      'public/**/*',
      'next.config.ts',
      'postcss.config.mjs',
    ],
  },
  {
    // nx flat/react-typescript may re-enable import ordering rules.
    rules: {
      'import/order': 'off',
      'import/newline-after-import': 'off',
    },
  },
];
