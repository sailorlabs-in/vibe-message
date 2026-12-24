import path from 'node:path';
import typescript from '@rollup/plugin-typescript';

/**
 * Two entries, two builds:
 *   src/index.ts         -> dist/index.js (cjs), dist/index.esm.js (esm), dist/index.d.ts
 *   src/react/index.tsx  -> dist/react/index.js (cjs), dist/react/index.esm.js (esm), dist/react/index.d.ts
 *
 * The React entry never bundles the core: its imports of `src/index.ts` are rewritten to the
 * package's own name (`vibe-message`), so consumers get exactly one NotificationClient copy,
 * resolved through the same `exports` map as their own `import 'vibe-message'`.
 *
 * Each CJS entry also gets a tiny `.mjs` wrapper (`export { ... } from './index.js'`) used by the
 * `import` condition: Node's native ESM loader then shares the CJS copy (no dual-package hazard,
 * no reliance on syntax detection for the typeless `.esm.js` files). Bundlers use the `module`
 * condition and get the real ESM files.
 */

const CORE_ENTRY = path.resolve(__dirname, 'src/index.ts');
const REACT_DIR = path.resolve(__dirname, 'src/react');

/** Rewrites `../index` (and friends) imported from src/react to the external `vibe-message`. */
function coreAsPackage() {
  return {
    name: 'vibe-message-core-as-package',
    async resolveId(source, importer, options) {
      if (!importer || !source.startsWith('.')) {
        return null;
      }
      if (!path.resolve(importer).startsWith(REACT_DIR)) {
        return null;
      }
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (resolved && path.resolve(resolved.id) === CORE_ENTRY) {
        return { id: 'vibe-message', external: true };
      }
      if (resolved && !path.resolve(resolved.id).startsWith(REACT_DIR)) {
        this.error(
          `src/react may only import the core through '../index' (got '${source}' in ${importer})`
        );
      }
      return null;
    },
  };
}

/** Emits `<entry>.mjs` next to every CJS entry chunk, re-exporting its named exports. */
function esmWrappers() {
  return {
    name: 'vibe-message-esm-wrappers',
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk' || !chunk.isEntry) {
          continue;
        }
        const base = path.posix.basename(chunk.fileName);
        const names = chunk.exports.filter((name) => name !== 'default');
        this.emitFile({
          type: 'asset',
          fileName: chunk.fileName.replace(/\.js$/, '.mjs'),
          source: `export { ${names.join(', ')} } from './${base}';\n`,
        });
      }
    },
  };
}

const external = (id) =>
  id === 'vibe-message' ||
  id === 'crypto-js' ||
  id.startsWith('crypto-js/') ||
  id === 'react' ||
  id.startsWith('react/');

/** Shared output settings; `dir: 'dist'` keeps the TypeScript `outDir` inside Rollup's output. */
const outputs = (withWrappers) => [
  {
    dir: 'dist',
    format: 'cjs',
    entryFileNames: '[name].js',
    exports: 'named',
    sourcemap: true,
    plugins: withWrappers ? [esmWrappers()] : [],
  },
  {
    dir: 'dist',
    format: 'esm',
    entryFileNames: '[name].esm.js',
    sourcemap: true,
  },
];

export default [
  // Core: dist/index.{js,esm.js,mjs} + every .d.ts (the program includes src/react too).
  {
    input: { index: 'src/index.ts' },
    external,
    output: outputs(true),
    plugins: [typescript({ tsconfig: './tsconfig.json' })],
  },
  // React: separate build so the core bundle stays one self-contained file (no shared chunks).
  {
    input: { 'react/index': 'src/react/index.tsx' },
    external,
    output: outputs(true),
    plugins: [
      coreAsPackage(),
      typescript({ tsconfig: './tsconfig.json', declaration: false, declarationMap: false }),
    ],
  },
];
