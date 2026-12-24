#!/usr/bin/env node
/**
 * Prints the E2E coverage summary from coverage/e2e/coverage-summary.json and
 * exits non-zero if any global metric is below jest.e2e.config.js thresholds.
 *
 *   npm run test:e2e:coverage:check
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const SUMMARY_PATH = path.join(ROOT, 'coverage/e2e/coverage-summary.json');
const CONFIG_PATH = path.join(ROOT, 'jest.e2e.config.js');

if (!fs.existsSync(SUMMARY_PATH)) {
  console.error(
    `Coverage report not found at ${path.relative(ROOT, SUMMARY_PATH)}.\nRun "npm run test:e2e:coverage" first.`
  );
  process.exit(1);
}

const summary = JSON.parse(fs.readFileSync(SUMMARY_PATH, 'utf8'));
const jestConfig = require(CONFIG_PATH);
const thresholds = jestConfig.coverageThreshold?.global ?? {};
const total = summary.total;

const metrics = ['statements', 'branches', 'functions', 'lines'];
let failed = false;

console.log('E2E Coverage Report Check:');
for (const metric of metrics) {
  const { pct, covered, total: count } = total[metric];
  const min = thresholds[metric];
  const ok = min === undefined || pct >= min;
  if (!ok) {
    failed = true;
  }
  const status = ok ? 'PASS' : 'FAIL';
  const target = min !== undefined ? ` (min ${min}%)` : '';
  console.log(
    `  [${status}] ${metric.padEnd(11)} ${String(pct).padStart(6)}% (${covered}/${count})${target}`
  );
}

// In GitHub Actions, also show the table on the run's summary page.
if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = metrics.map((metric) => {
    const { pct, covered, total: count } = total[metric];
    const min = thresholds[metric];
    const ok = min === undefined || pct >= min;
    return `| ${ok ? '✅' : '❌'} | ${metric} | ${pct}% | ${covered}/${count} | ${min !== undefined ? `${min}%` : '-'} |`;
  });
  const markdown = [
    `### E2E coverage ${failed ? 'below threshold' : 'passed'}`,
    '',
    '| | Metric | Covered | Count | Minimum |',
    '| - | - | - | - | - |',
    ...rows,
    '',
  ].join('\n');
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}

if (failed) {
  console.error('\nCoverage check failed: one or more metrics are below threshold.');
  process.exit(1);
}

console.log('\nCoverage check passed.');
