#!/usr/bin/env node
// `npm run test:sas-real-smoke` / `npm run test:sas-real-samples`: runs the opt-in scenarios of the REAL SAS programs
// (features/sas/real) on purpose: `node scripts/run-sas-real.js @real-smoke` or `@real-sample`. Extra arguments go to
// Playwright: npm run test:sas-real-smoke -- -g "log on".
// They are skipped in every other run (the realOptIn fixture in features/steps/sas/fixtures.ts), so `npm test` never
// opens the real programs or types a login. This launcher sets SAS_REAL_TESTS=true for the one run it starts - the
// same on Windows, macOS and Linux (no `set X=1 &&` or `X=1 command` syntax, which differ between shells). With
// SAS_DESKTOP_SIMULATOR=true they run against the sas package's stand-in desktop instead, which is how the pipeline
// keeps them honest. It fails when nothing ran: off a machine with SAS (and without the stand-in) every scenario is
// skipped, and such a run must not look green. A script, because `NAME=value command` does not work in cmd.exe.
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const TAGS = ['@real-smoke', '@real-sample'];
const [tag, ...rest] = process.argv.slice(2);
if (!TAGS.includes(tag)) {
  process.stderr.write(`usage: node scripts/run-sas-real.js ${TAGS.join(' | ')} [playwright arguments]\n`);
  process.exit(2);
}

const root = path.join(__dirname, '..');
const env = { ...process.env, SAS_REAL_TESTS: 'true' };
// Started through node, not a shell, so a title with spaces after -g arrives in one piece.
const node = (args) => spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', env }).status ?? 1;
const cli = (pkg, file) => path.join(path.dirname(require.resolve(`${pkg}/package.json`, { paths: [root] })), file);

const generated = node([cli('playwright-bdd', 'dist/cli/index.js')]);
if (generated !== 0) process.exit(generated);

const tests = node([cli('@playwright/test', 'cli.js'), 'test', '--grep', tag, ...rest]);
const executed = node([path.join(__dirname, 'min-executed.js'), '--min', '1']);
process.exit(tests || executed);
