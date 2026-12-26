import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createBdd } from 'playwright-bdd';
import { test } from './fixtures';

// Doc-guard checks (Category C, decision D1): the helpers and assertions of the old tests/envDocs.spec.ts and
// tests/windowsDocs.spec.ts, moved into steps. Each scenario in features/framework-compliance.feature runs one
// of the old tests' checks against the repository files as committed; the negative controls run the same
// helpers on synthetic text, as before. The helper functions below are the old specs' code, unchanged except
// for the move (nothing else imported them). The windowsDocs helpers' root / read / walk are renamed winRoot /
// winRead / winWalk so both guards can live in one file. This file IS the documentation guard now: the env
// scan excludes it by name (DOC_GUARDS below), because the negative controls hold synthetic snippets.
const { Given, When, Then } = createBdd(test);

Given('the repository files as committed', () => {});

// ---- `npm run test:sapgui` means a real SAP GUI ----

let realRun: { status: number | null; output: string } | undefined;

When('I run the real SAP GUI scenarios without any SAP to reach', () => {
  // Its own output folder and reporter: the run must not touch the report of the run it is part of.
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'real-sapgui-'));
  const { TEST_WORKER_INDEX: _worker, SAP_USER: _user, SAP_PASSWORD: _password, ...inherited } = process.env;
  const run = spawnSync(
    process.execPath,
    [path.join(root, 'node_modules/@playwright/test/cli.js'), 'test', '--reporter=line', '--retries=0', '--output', output],
    { cwd: root, encoding: 'utf8', env: { ...inherited, SAP_GUI_REAL: 'true', SAP_GUI_SIMULATOR: 'false', SAP_GUI_TRANSPORT: 'remote', REMOTE_ENABLED: 'false', LOG_TO_FILE: 'false' } },
  );
  fs.rmSync(output, { recursive: true, force: true });
  realRun = { status: run.status, output: run.stdout + run.stderr };
});

Then('that run failed because the real transport had nothing to connect to', () => {
  if (!realRun) throw new Error('no run yet: the "When I run the real SAP GUI scenarios" step must come first');
  check(realRun.output.includes('SAP_GUI_TRANSPORT=remote needs the remote desktop host'), `the real transport was not used:\n${realRun.output}`);
  check(/\b2 failed\b/.test(realRun.output), `both scenarios should have failed:\n${realRun.output}`);
  check(!/\b\d+ passed\b/.test(realRun.output), `something passed without an SAP:\n${realRun.output}`);
  check(realRun.status !== 0, 'the run exited 0');
});

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}
function checkEqual(actual: unknown, expected: unknown, label: string): void {
  const norm = (value: unknown): unknown => (value instanceof Set ? [...value].sort() : Array.isArray(value) ? value.map(norm) : value);
  if (JSON.stringify(norm(actual)) !== JSON.stringify(norm(expected)))
    throw new Error(`${label}: expected ${JSON.stringify(norm(expected))}, got ${JSON.stringify(norm(actual))}`);
}


/**
 * Drift guard for the configuration reference: `.env.example` documents EVERY environment variable this repo reads
 * (or that the shared packages read on its behalf), the README table lists the same set, and `.env.local.example` has a
 * template line for every secret. The checks are plain functions, exported below, so the negative controls can prove each
 * one fails on a bad input.
 *
 * What is scanned (comments are stripped first, so a variable only mentioned in a comment does not count):
 *   own code   playwright.config.ts, every .ts under tests/ and features/ (specs included, except the documentation
 *              guard itself - features/steps/compliance.ts holds synthetic snippets), features/*.feature
 *              ({{env:NAME}}), scripts/*.sh and scripts/*.bat (variables read but not assigned in the script),
 *              .gitlab-ci.yml (the CI_* variables GitLab itself provides are ignored).
 *              Patterns: <anything>.get / getOptional / getInt / getBoolean / getList('NAME'), process.env.NAME,
 *              process.env['NAME'] (also `process.env.NAME ??=`), baseUrlKey: 'NAME'.
 *   shared     the BUILT files of @automation/referenced-automation-utils that createPlaywrightConfig, the logger, the random
 *              utilities and loadEnv run: dist/playwright/config.js, logger/logger.js, random/randomUtils.js, config/env.js.
 *   all dist   every dist/**\/*.js of the four @automation packages (utils, api, ui, sap): a key listed in .env.example is
 *              acceptable when one of them reads it (REMOTE_*, API_VIA_REMOTE, SAP_*), even if this repo's own code does not.
 * Not scanned: a variable that is only read through a computed name (process.env[name]).
 */
const root = path.resolve(__dirname, '..', '..');
const read = (relative: string) => fs.readFileSync(path.join(root, relative), 'utf8');
const DOC_GUARDS = new Set(['features/steps/compliance.ts']);
const NAME = '[A-Z][A-Z0-9_]*';

/** Keys that are read by something this scan cannot see; each needs a reason. Everything else in .env.example must be read by the code. */
export const PASS_THROUGH: Record<string, string> = {
  TZ: 'Node itself reads it (the process time zone); no JavaScript in this repo or the @automation packages mentions it',
};

// ---- comment stripping ------------------------------------------------------------------------------------------------

/** Removes block comments and `//` comments that start a line or follow whitespace (so `http://x` in a string survives). */
export function stripJsComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
}
/** Removes whole-line `#` comments (shell, YAML, Gherkin, dotenv). */
export function stripHashComments(source: string): string {
  return source.replace(/^\s*#.*$/gm, '');
}
/** Removes whole-line `REM` and `::` comments of a batch file. */
export function stripBatchComments(source: string): string {
  return source.replace(/^\s*(?:REM\b|::).*$/gim, '');
}

// ---- what a source reads ----------------------------------------------------------------------------------------------

/** Variables read by TypeScript / JavaScript: config readers (`env.get('X')`, `loadEnv().getInt('X')`), process.env.X, process.env['X'], baseUrlKey: 'X'. */
export function readsFromScript(source: string): Set<string> {
  const code = stripJsComments(source);
  const found = new Set<string>();
  const patterns = [
    new RegExp(`\\.(?:get|getOptional|getInt|getBoolean|getList)\\(\\s*['"\`](${NAME})['"\`]`, 'g'),
    /process\.env\.([A-Za-z_][A-Za-z0-9_]*)/g,
    /process\.env\[\s*['"`]([A-Za-z_][A-Za-z0-9_]*)['"`]\s*\]/g,
    new RegExp(`baseUrlKey\\s*(?:\\?\\?|:)\\s*['"](${NAME})['"]`, 'g'),
  ];
  for (const pattern of patterns) for (const match of code.matchAll(pattern)) found.add(match[1] as string);
  return found;
}

/** Variables a bash script reads (`$X`, `${X:-}`) without assigning them itself: those come from the caller's environment. */
export function readsFromShell(source: string): Set<string> {
  const code = stripHashComments(source);
  const assigned = new Set<string>();
  for (const m of code.matchAll(new RegExp(`^\\s*(?:export\\s+|local\\s+|readonly\\s+)?(${NAME})=`, 'gm'))) assigned.add(m[1] as string);
  for (const m of code.matchAll(new RegExp(`\\bfor\\s+(${NAME})\\s+in\\b`, 'g'))) assigned.add(m[1] as string);
  const found = new Set<string>();
  for (const m of code.matchAll(new RegExp(`\\$\\{?(${NAME})`, 'g'))) if (!assigned.has(m[1] as string)) found.add(m[1] as string);
  return found;
}

/** Variables a cmd batch file reads (`%X%`, `if defined X`) without a `set X=` of its own. */
export function readsFromBatch(source: string): Set<string> {
  const code = stripBatchComments(source);
  const assigned = new Set<string>(['ERRORLEVEL', 'CD', 'DATE', 'TIME', 'RANDOM']);
  for (const m of code.matchAll(new RegExp(`\\bset\\s+(?:/[a-z]\\s+)?"?(${NAME})=`, 'gi'))) assigned.add(m[1] as string);
  const found = new Set<string>();
  const reads = [...code.matchAll(new RegExp(`(?<!%)%(${NAME})%`, 'g')), ...code.matchAll(new RegExp(`\\bdefined\\s+(${NAME})`, 'gi'))];
  for (const m of reads) if (!assigned.has((m[1] as string).toUpperCase())) found.add(m[1] as string);
  return found;
}

/** Variables a GitLab pipeline reads (`$X`, `${X:-}`); the CI_* variables are GitLab's own. */
export function readsFromPipeline(source: string): Set<string> {
  const found = new Set<string>();
  for (const m of stripHashComments(source).matchAll(new RegExp(`\\$\\{?(${NAME})`, 'g'))) if (!/^CI_/.test(m[1] as string)) found.add(m[1] as string);
  return found;
}

/** Variables a Gherkin feature reads with `{{env:NAME}}` or `{{env:NAME|fallback}}`. */
export function readsFromFeature(source: string): Set<string> {
  const found = new Set<string>();
  for (const m of stripHashComments(source).matchAll(new RegExp(`\\{\\{env:(${NAME})`, 'g'))) found.add(m[1] as string);
  return found;
}

// ---- .env.example ----------------------------------------------------------------------------------------------------

export interface EnvEntry {
  name: string;
  /** The comment lines directly above the variable line (no blank line between). */
  comment: string[];
  line: number;
}

/** One entry per commented variable line `# NAME=...`, with the comment block directly above it. */
export function parseEnvExample(text: string): EnvEntry[] {
  const entries: EnvEntry[] = [];
  let pending: string[] = [];
  text.split(/\r?\n/).forEach((line, index) => {
    if (line.trim() === '') {
      pending = [];
      return;
    }
    const variable = new RegExp(`^# (${NAME})=`).exec(line);
    if (variable) {
      entries.push({ name: variable[1] as string, comment: pending, line: index + 1 });
      pending = [];
    } else if (line.startsWith('#')) {
      pending.push(line);
    } else {
      pending = [];
    }
  });
  return entries;
}

export const secretOf = (entry: EnvEntry): 'YES' | 'no' | undefined => {
  const match = /\| Secret: (YES|no)\b/.exec(entry.comment.join('\n'));
  return match ? (match[1] as 'YES' | 'no') : undefined;
};

/** Problems with the metadata lines of every entry: Read from, Values, Default, Required, Secret, Example (and a description above them). */
export function metadataProblems(entries: EnvEntry[]): string[] {
  const problems: string[] = [];
  for (const entry of entries) {
    const text = entry.comment.join('\n');
    const need: Array<[string, RegExp]> = [
      ['Read from:', /^# Read from: \S/m],
      ['Values:', /^# Values: \S/m],
      ['Default:', /^# Default: \S/m],
      ['Required:', /\| Required: \S/],
      ['Secret:', /\| Secret: (?:YES|no)\b/],
      ['Example:', new RegExp(`^# Example(?: \\([^)]*\\))?: ${entry.name}=`, 'm')],
    ];
    for (const [label, pattern] of need) if (!pattern.test(text)) problems.push(`${entry.name} (line ${entry.line}): the comment block lacks "${label}"`);
    const first = entry.comment[0] ?? '';
    if (!first || /^# (?:Read from|Values|Default|Example)/.test(first)) problems.push(`${entry.name} (line ${entry.line}): no description line above the metadata`);
    if (secretOf(entry) === 'YES' && !/Secret: YES - /.test(text)) problems.push(`${entry.name}: "Secret: YES" must say where the value goes ("Secret: YES - .env.<name>.local ...")`);
  }
  return problems;
}

/** Variables the code reads that `.env.example` does not document. */
export function undocumented(reads: Iterable<string>, entries: EnvEntry[]): string[] {
  const documented = new Set(entries.map((entry) => entry.name));
  return [...new Set(reads)].filter((name) => !documented.has(name)).sort();
}

/** Documented variables that nothing reads: not this repo's code, not the shared packages, and not on the pass-through list. */
export function unreadEntries(entries: EnvEntry[], readSets: Array<Set<string>>, passThrough: Record<string, string> = PASS_THROUGH): string[] {
  const read = new Set(readSets.flatMap((set) => [...set]));
  return entries.map((entry) => entry.name).filter((name) => !read.has(name) && !(name in passThrough)).sort();
}

/** The "TIP - quoting values" paragraph must appear exactly once. */
export const tipCount = (text: string): number => text.split(/\r?\n/).filter((line) => /^# TIP - quoting values/.test(line)).length;

// ---- README table -----------------------------------------------------------------------------------------------------

/** The rows of the Configuration reference table: name -> value of the Secret column. */
export function readmeTable(readme: string): { header: string[]; rows: Map<string, string>; duplicates: string[] } {
  const start = readme.search(/^## Configuration reference\s*$/m);
  const section = start < 0 ? '' : readme.slice(start).split(/^## (?!Configuration reference)/m)[0] ?? '';
  const rows = new Map<string, string>();
  const duplicates: string[] = [];
  let header: string[] = [];
  for (const line of section.split(/\r?\n/)) {
    if (!line.startsWith('|')) continue;
    const cells = line.replace(/^\||\|\s*$/g, '').split('|').map((cell) => cell.trim());
    if (cells[0] === 'Name') header = cells;
    const name = new RegExp(`^\`(${NAME})\`$`).exec(cells[0] ?? '');
    if (!name) continue;
    if (rows.has(name[1] as string)) duplicates.push(name[1] as string);
    rows.set(name[1] as string, cells.length === 5 ? (cells[4] as string) : `(${cells.length} columns)`);
  }
  return { header, rows, duplicates };
}

/** Differences between the README table and `.env.example`: missing or extra names, a wrong Secret column, a wrong header. */
export function tableProblems(entries: EnvEntry[], readme: string): string[] {
  const { header, rows, duplicates } = readmeTable(readme);
  const problems: string[] = [];
  if (header.join(' | ') !== 'Name | Purpose | Default | Required | Secret') problems.push(`the table header is "${header.join(' | ')}", expected "Name | Purpose | Default | Required | Secret"`);
  for (const name of duplicates) problems.push(`${name} is listed twice in the README table`);
  const documented = new Map(entries.map((entry) => [entry.name, secretOf(entry)] as const));
  for (const [name, secret] of documented) {
    if (!rows.has(name)) problems.push(`${name} is in .env.example but not in the README table`);
    else if (rows.get(name) !== secret) problems.push(`${name}: Secret is "${rows.get(name)}" in the README table but "${secret}" in .env.example`);
  }
  for (const name of rows.keys()) if (!documented.has(name)) problems.push(`${name} is in the README table but not in .env.example`);
  return problems;
}

// ---- .env.local.example ----------------------------------------------------------------------------------------------

/** Every `Secret: YES` key has a template line with a "<placeholder>" in double quotes; nothing else is there, and nothing looks like a real secret. */
export function localExampleProblems(entries: EnvEntry[], localExample: string): string[] {
  const problems: string[] = [];
  const secrets = entries.filter((entry) => secretOf(entry) === 'YES').map((entry) => entry.name);
  const lines = new Map<string, string>();
  for (const line of localExample.split(/\r?\n/)) {
    const match = new RegExp(`^(?:# )?(${NAME})=(.*)$`).exec(line);
    if (match) lines.set(match[1] as string, match[2] as string);
  }
  for (const name of secrets) if (!lines.has(name)) problems.push(`${name} is a secret in .env.example but has no line in .env.local.example`);
  for (const [name, value] of lines) {
    if (!secrets.includes(name)) problems.push(`${name} is in .env.local.example but is not a "Secret: YES" key of .env.example`);
    if (!/^"<[a-z][a-z0-9 -]*>"$/.test(value)) problems.push(`${name}: the value ${value} is not a "<placeholder>" in double quotes - it must not look like a real secret`);
  }
  return problems;
}

// ---- gathering the sources --------------------------------------------------------------------------------------------

const walk = (dir: string, accept: (file: string) => boolean): string[] =>
  fs.existsSync(path.join(root, dir))
    ? fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
        const relative = `${dir}/${entry.name}`;
        return entry.isDirectory() ? walk(relative, accept) : accept(relative) ? [relative] : [];
      })
    : [];

/** What this repo's own files read, per file (so a failure can say where). */
export function ownReads(): Map<string, Set<string>> {
  const reads = new Map<string, Set<string>>();
  const scripts = ['playwright.config.ts', ...walk('tests', (f) => f.endsWith('.ts') && !DOC_GUARDS.has(f)), ...walk('features', (f) => f.endsWith('.ts') && !DOC_GUARDS.has(f))];
  for (const file of scripts) reads.set(file, readsFromScript(read(file)));
  for (const file of walk('features', (f) => f.endsWith('.feature'))) reads.set(file, readsFromFeature(read(file)));
  for (const file of walk('scripts', (f) => f.endsWith('.sh'))) reads.set(file, readsFromShell(read(file)));
  for (const file of walk('scripts', (f) => f.endsWith('.bat'))) reads.set(file, readsFromBatch(read(file)));
  reads.set('.gitlab-ci.yml', readsFromPipeline(read('.gitlab-ci.yml')));
  return reads;
}

const utilsDist = path.join(root, 'node_modules', '@automation', 'referenced-automation-utils', 'dist');
export const SHARED_FILES = ['playwright/config.js', 'logger/logger.js', 'random/randomUtils.js', 'config/env.js'];

/** The keys the shared utils code reads: createPlaywrightConfig, the logger, the random utilities, loadEnv (ENV / ENVIRONMENT). */
export function sharedReads(): Map<string, Set<string>> {
  const reads = new Map<string, Set<string>>();
  for (const file of SHARED_FILES) {
    const full = path.join(utilsDist, file);
    check(fs.existsSync(full), `${full} must exist: install and build the dependencies (README: Windows first run)`);
    reads.set(file, readsFromScript(fs.readFileSync(full, 'utf8')));
  }
  return reads;
}

/** Everything any @automation package's dist reads. */
export function allDistReads(): Set<string> {
  const found = new Set<string>();
  const packages = path.join(root, 'node_modules', '@automation');
  const files = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(path.join(dir, entry.name)) : entry.name.endsWith('.js') ? [path.join(dir, entry.name)] : []));
  for (const pkg of fs.readdirSync(packages)) {
    const dist = path.join(packages, pkg, 'dist');
    if (!fs.existsSync(dist)) continue;
    for (const file of files(dist)) for (const name of readsFromScript(fs.readFileSync(file, 'utf8'))) found.add(name);
  }
  return found;
}

const union = (maps: Map<string, Set<string>>): Set<string> => new Set([...maps.values()].flatMap((set) => [...set]));
const where = (maps: Map<string, Set<string>>, names: string[]): string =>
  names.map((name) => `${name} (${[...maps].filter(([, set]) => set.has(name)).map(([file]) => file).join(', ')})`).join('; ');


// ---- Windows documentation helpers (from the old tests/windowsDocs.spec.ts; root / read / walk renamed) ----


/**
 * Working inside this repo on Windows (PowerShell): the documentation must give a PowerShell form wherever it sets an
 * environment variable, the commands it names must exist after an install, and the README must carry the "Windows first run"
 * section with the errors a first run hits. The checks are exported functions so the negative controls prove each one
 * fails on a bad input.
 *
 * This repo has no `bin` of its own: `ui-codegen-to-playwright`, `api-curl-to-playwright`, `automation-*` ... come from its
 * dependencies and are linked into node_modules/.bin by the install, which is where `npm run` and `npx` look.
 */
const winRoot = path.resolve(__dirname, '..', '..');
const winRead = (relative: string) => fs.readFileSync(path.join(winRoot, relative), 'utf8');
const winWalk = (dir: string, accept: (file: string) => boolean): string[] =>
  fs.existsSync(path.join(winRoot, dir))
    ? fs.readdirSync(path.join(winRoot, dir), { withFileTypes: true }).flatMap((entry) => {
        const relative = `${dir}/${entry.name}`;
        return entry.isDirectory() ? winWalk(relative, accept) : accept(relative) ? [relative] : [];
      })
    : [];

/** The documents a person reads and copies from. CHANGELOG.md is history and is left out. */
const DOCS = ['README.md', 'CONTRIBUTING.md', ...winWalk('docs', (f) => f.endsWith('.md'))];
/** Everything that may name an `npx <bin>`: the docs, the install scripts, the pipeline and the committed reference of variables. */
const COMMAND_FILES = [...DOCS, ...winWalk('scripts', () => true), '.gitlab-ci.yml', '.env.example', '.env.local.example'];

const binDir = path.join(winRoot, 'node_modules', '.bin');
const binExists = (dir: string, name: string) => fs.existsSync(path.join(dir, name)) || fs.existsSync(path.join(dir, `${name}.cmd`));
const SKIP_BIN_CHECK = 'node_modules/.bin is missing: the install did not run (README: Windows first run) - run the setup script, then this test checks the commands';

// ---- the commands scripts and docs name -----------------------------------------------------------------------------

/** The first word of every command in package.json scripts (after `&&`, `||`, `;`, `|` and NAME=value prefixes), minus `npm` / `node` themselves. */
export function binsOfScripts(scripts: Record<string, string>): string[] {
  const bins = new Set<string>();
  for (const command of Object.values(scripts)) {
    for (const segment of command.split(/&&|\|\||;|\|/)) {
      const words = segment.trim().split(/\s+/).filter((word) => word !== '');
      while (words.length > 0 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0] as string)) words.shift();
      const first = words[0];
      if (!first || ['npm', 'node', 'npx'].includes(first)) continue;
      bins.add(first);
    }
  }
  return [...bins].sort();
}

/** The names that are not in `dir` (a node_modules/.bin), counting a Windows `name.cmd` shim. */
export const missingBins = (names: string[], dir: string): string[] => names.filter((name) => !binExists(dir, name));

/** The command after every `npx` (flags such as --yes skipped); `<placeholders>` and prose are ignored. */
export function npxCommands(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(/\bnpx[ \t]+(?:--?[A-Za-z][\w-]*[ \t]+)*([a-z@][\w./@-]*)/g)) found.add(match[1] as string);
  return [...found].sort();
}

// ---- POSIX-only snippets -----------------------------------------------------------------------------------------------

/**
 * Fenced code blocks that set an environment variable the POSIX way (`NAME=value npx ...`, `NAME=value npm ...`,
 * `export NAME=...`) with no PowerShell form (`$env:`) inside the block or in the 6 lines before and after it.
 * Returns "line N: <the line>" for each.
 */
export function posixOnlySnippets(markdown: string): string[] {
  const lines = markdown.split(/\r?\n/);
  const problems: string[] = [];
  const value = `(?:"[^"]*"|'[^']*'|\\S*)`;
  const posix = new RegExp(`^\\s*(?:export\\s+[A-Z][A-Z0-9_]*=|(?:[A-Z][A-Z0-9_]*=${value}\\s+)+(?:npx|npm)\\b)`);
  let open: number | undefined;
  lines.forEach((line, index) => {
    if (!/^\s*```/.test(line)) return;
    if (open === undefined) {
      open = index;
      return;
    }
    const from = open;
    const block = lines.slice(from + 1, index);
    const around = lines.slice(Math.max(0, from - 6), Math.min(lines.length, index + 7)).join('\n');
    if (!around.includes('$env:')) {
      block.forEach((blockLine, offset) => {
        if (posix.test(blockLine)) problems.push(`line ${from + 2 + offset}: ${blockLine.trim()}`);
      });
    }
    open = undefined;
  });
  return problems;
}

/** Lines with `playwright test` followed by a path that uses a backslash (Playwright reads it as a pattern and finds "No tests found"). */
export function backslashTestPaths(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line, index) => ({ line, number: index + 1 }))
    .filter(({ line }) => /playwright test[^`\n]*[\w.-]\\[\w.\\-]/.test(line))
    .map(({ line, number }) => `line ${number}: ${line.trim()}`);
}

// ---- the VS Code debug configurations ---------------------------------------------------------------------------------

/**
 * Problems that stop a VS Code debug configuration working on Windows: a `program` that is a node_modules/.bin entry (on
 * Windows npm writes a shell script and a .cmd there, neither of which node can run - the JavaScript file is
 * node_modules/@playwright/test/cli.js), a program file that does not exist, and `${relativeFile}` in the arguments
 * (VS Code gives it backslashes on Windows, so Playwright finds "No tests found"; `${fileBasename}` has none).
 */
export function launchProblems(launchJson: string, exists: (file: string) => boolean): string[] {
  const launch = JSON.parse(launchJson.replace(/^\s*\/\/.*$/gm, '')) as { configurations: Array<{ name: string; program?: string; args?: string[] }> };
  const problems: string[] = [];
  for (const config of launch.configurations) {
    const program = config.program ?? '';
    if (/node_modules\/\.bin\//.test(program)) problems.push(`${config.name}: program ${program} is a .bin shim, not JavaScript on Windows - use node_modules/@playwright/test/cli.js`);
    else if (!exists(program.replace('${workspaceFolder}/', ''))) problems.push(`${config.name}: program ${program} does not exist`);
    if ((config.args ?? []).some((arg) => arg.includes('${relativeFile}'))) problems.push(`${config.name}: \${relativeFile} has backslashes on Windows - use \${fileBasename}`);
  }
  return problems;
}


// ---- the checks (the old envDocs tests, one scenario each) --------------------------------------------------------------------------------

const envEntries = () => parseEnvExample(read('.env.example'));

Then('the configuration discovery is not vacuous', () => {
  const own = ownReads();
  const ownKeys = union(own);
  const shared = union(sharedReads());
  const dist = allDistReads();
  const entries = envEntries();
  check(shared.size >= 30, `shared keys found in the built utils files: expected at least 30, got ${shared.size}`);
  check(ownKeys.size >= 12, `keys this repo reads itself: expected at least 12, got ${ownKeys.size}`);
  check(dist.size >= 80, `keys any @automation package reads: expected at least 80, got ${dist.size}`);
  check(entries.length >= 60, `variables documented in .env.example: expected at least 60, got ${entries.length}`);
  for (const key of ['BROWSER', 'HEADLESS', 'DEVICE', 'RETRIES', 'TEST_TIMEOUT_MS', 'LOG_LEVEL', 'LOG_FILE_PER_WORKER', 'RANDOM_SEED', 'ENV', 'ENVIRONMENT', 'BASE_URL', 'CI', 'TEST_WORKER_INDEX']) {
    check(shared.has(key), `${key} should be discovered in the shared utils files`);
  }
  for (const key of ['AUTH_SESSION_KEY', 'API_PASSWORD', 'HYBRID_PASSWORD', 'SAP_USER', 'SAP_PASSWORD', 'SAP_CLIENT', 'BASE_URL', 'NPM_REGISTRY_URL', 'USE_LOCAL_PACKAGES', 'PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD', 'PLAYWRIGHT_DOWNLOAD_HOST', 'AUDIT_RUN_GATES']) {
    check(ownKeys.has(key), `${key} should be discovered in this repo's own files`);
  }
  for (const key of ['REMOTE_ENABLED', 'REMOTE_RDP_HOST', 'API_VIA_REMOTE', 'REMOTE_API_BASE_URL', 'SAP_GUI_MODE', 'SAP_GUI_SIMULATOR', 'SAP_GUI_TRANSPORT']) {
    check(dist.has(key), `${key} should be discovered in the @automation packages' dist`);
  }
  for (const key of ['BROWSER', 'AUTH_SESSION_KEY', 'SAP_GUI_MODE', 'REMOTE_RDP_PASSWORD', 'NPM_REGISTRY_URL', 'TZ']) {
    check(entries.map((entry) => entry.name).includes(key), `.env.example should document ${key}`);
  }
});

Then('every variable this repo reads is documented in .env.example', () => {
  const own = ownReads();
  const missing = undocumented(union(own), envEntries());
  checkEqual(missing, [], `read by the code but missing from .env.example: ${where(own, missing)}`);
});

Then('every shared key createPlaywrightConfig, the logger and loadEnv read is documented in .env.example', () => {
  const shared = sharedReads();
  const missing = undocumented(union(shared), envEntries());
  checkEqual(missing, [], `read by the shared utils code but missing from .env.example: ${where(shared, missing)}`);
});

Then('.env.example lists no variable that nothing reads', () => {
  const unread = unreadEntries(envEntries(), [union(ownReads()), union(sharedReads()), allDistReads()]);
  checkEqual(unread, [], 'documented but read by no code here or in the @automation packages (add it to PASS_THROUGH with a reason only if something outside reads it)');
});

Then('every pass-through entry is documented, justified, and really not read by any scanned code', () => {
  const entries = envEntries();
  const scanned = [union(ownReads()), union(sharedReads()), allDistReads()];
  for (const [name, reason] of Object.entries(PASS_THROUGH)) {
    check(reason.length > 20, `${name} needs a reason`);
    check(entries.map((entry) => entry.name).includes(name), `${name} is on the pass-through list but not in .env.example`);
    check(!scanned.some((set) => set.has(name)), `${name} is read by scanned code, so it does not belong on the pass-through list`);
  }
});

Then('every variable block has Read from, Values, Default, Required, Secret and Example lines', () => {
  const entries = envEntries();
  checkEqual(metadataProblems(entries), [], 'metadata problems');
  check(new Set(entries.map((entry) => entry.name)).size === entries.length, 'a variable is documented twice');
});

Then('the README Configuration reference table lists the same keys as .env.example, with the same Secret marks', () => {
  const readme = read('README.md');
  checkEqual(tableProblems(envEntries(), readme), [], 'README table problems');
  check(readme.slice(readme.search(/^## Configuration reference\s*$/m)).includes('referenced-automation-utils/blob/master/.env.example'), 'the section links to the utils reference for the shared keys');
});

Then('.env.local.example has a placeholder line for every Secret: YES key and nothing real-looking', () => {
  const entries = envEntries();
  check(entries.filter((entry) => secretOf(entry) === 'YES').length >= 5, 'secret keys in .env.example: expected at least 5');
  checkEqual(localExampleProblems(entries, read('.env.local.example')), [], '.env.local.example problems');
});

Then('the quoting TIP appears exactly once in .env.example', () => {
  check(tipCount(read('.env.example')) === 1, 'the quoting TIP should appear exactly once in .env.example');
});

Then('the committed .env files and .env.local.example carry no secret values', () => {
  const secrets = envEntries().filter((entry) => secretOf(entry) === 'YES').map((entry) => entry.name);
  for (const file of ['.env.dev', '.env.qa', '.env.stage']) {
    const keys = read(file).split(/\r?\n/).filter((line) => /^[A-Z]/.test(line)).map((line) => line.split('=')[0] as string);
    checkEqual(keys.filter((key) => secrets.includes(key)), [], `${file} must not hold a secret key`);
  }
});

// ---- envDocs negative controls: each check reports a bad input ----------------------------------------------------------------------------

const documented = (block: string) => parseEnvExample(`# =====\n\n${block}\n`);
const GOOD = [
  '# What it is for.',
  '# Read from: .env files or the real environment',
  '# Values: text',
  '# Default: unset | Required: no | Secret: no',
  '# Example: A_KEY=1',
  '# A_KEY=',
].join('\n');

Then('a key a source reads but .env.example does not list is reported', () => {
  const snippet = "const id = env.get('SOME_NEW_KEY'); const n = loadEnv().getInt('ANOTHER_NEW_KEY'); const x = process.env.PROC_KEY; const y = process.env['BRACKET_KEY']; process.env.SET_KEY ??= 'x'; // env.get('IN_A_COMMENT')";
  const reads = readsFromScript(snippet);
  checkEqual([...reads].sort(), ['ANOTHER_NEW_KEY', 'BRACKET_KEY', 'PROC_KEY', 'SET_KEY', 'SOME_NEW_KEY'], 'readsFromScript keys');
  checkEqual(undocumented(reads, documented(GOOD)), ['ANOTHER_NEW_KEY', 'BRACKET_KEY', 'PROC_KEY', 'SET_KEY', 'SOME_NEW_KEY'], 'undocumented keys');
  checkEqual(undocumented(['A_KEY'], documented(GOOD)), [], 'a documented key is not reported');
  checkEqual(readsFromScript("createPlaywrightConfig({ baseUrlKey: 'MY_BASE' });"), new Set(['MY_BASE']), 'baseUrlKey read');
});

Then('shell, batch, pipeline and feature readers find real-environment reads and ignore the script variables', () => {
  checkEqual([...readsFromShell('LOCAL=0\nif [ -n "${NPM_REGISTRY_URL:-}" ]; then echo "$LOCAL $OTHER_READ"; fi\n# $COMMENTED\nfor ARG in a; do echo $ARG; done')].sort(), ['NPM_REGISTRY_URL', 'OTHER_READ'], 'shell reads');
  checkEqual([...readsFromBatch('set "LOCAL=1"\nif "%USE_LOCAL%"=="1" echo %LOCAL%\nif defined NPM_URL (echo x)\nREM %COMMENTED%\necho %ERRORLEVEL%')].sort(), ['NPM_URL', 'USE_LOCAL'], 'batch reads');
  checkEqual([...readsFromPipeline('script:\n  - echo "$CI_COMMIT_REF_SLUG ${MY_VAR:-} $BROWSER"\n# $COMMENTED')].sort(), ['BROWSER', 'MY_VAR'], 'pipeline reads');
  checkEqual([...readsFromFeature('# {{env:COMMENTED}}\nGiven "{{env:HYBRID_PASSWORD|secret}}" and "{{env:OTHER}}" and "{{uuid}}"')].sort(), ['HYBRID_PASSWORD', 'OTHER'], 'feature reads');
});

Then('a documented key nothing reads is reported, unless it is on the pass-through list', () => {
  const entries = documented(GOOD.replace(/A_KEY/g, 'NOBODY_READS_ME'));
  checkEqual(unreadEntries(entries, [new Set(['SOMETHING_ELSE'])], {}), ['NOBODY_READS_ME'], 'unread key reported');
  checkEqual(unreadEntries(entries, [new Set(['NOBODY_READS_ME'])], {}), [], 'a read key is not reported');
  checkEqual(unreadEntries(entries, [new Set()], { NOBODY_READS_ME: 'read by the operating system' }), [], 'a pass-through key is not reported');
});

Then('a block missing a metadata line is reported, naming the line', () => {
  checkEqual(metadataProblems(documented(GOOD)), [], 'the good block has no problems');
  for (const label of ['Read from', 'Values', 'Default', 'Example']) {
    const broken = GOOD.split('\n').filter((line) => !line.startsWith(`# ${label}`)).join('\n');
    check(metadataProblems(documented(broken)).join('\n').includes('A_KEY'), `without ${label}, the problem should name A_KEY`);
  }
  check(metadataProblems(documented(GOOD.replace(' | Required: no', ''))).join('\n').includes('"Required:"'), 'a missing Required line is named');
  check(metadataProblems(documented(GOOD.replace('Secret: no', 'Secret: maybe'))).join('\n').includes('"Secret:"'), 'a bad Secret line is named');
  check(metadataProblems(documented(GOOD.replace('Secret: no', 'Secret: YES'))).join('\n').includes('must say where'), 'a Secret: YES without a destination is reported');
  check(metadataProblems(documented(GOOD.replace('# What it is for.\n', ''))).join('\n').includes('no description'), 'a missing description is reported');
});

Then('a README table with an extra, a missing or a mismarked key is reported', () => {
  const entries = documented(GOOD).concat(documented(GOOD.replace(/A_KEY/g, 'B_SECRET').replace('Secret: no', 'Secret: YES - x')));
  const table = (rows: string[]) => `## Configuration reference\n\n| Name | Purpose | Default | Required | Secret |\n|---|---|---|---|---|\n${rows.join('\n')}\n\n## Next\n`;
  const good = table(['| `A_KEY` | p | unset | no | no |', '| `B_SECRET` | p | unset | no | YES |']);
  checkEqual(tableProblems(entries, good), [], 'the good table has no problems');
  check(tableProblems(entries, table(['| `A_KEY` | p | unset | no | no |'])).join('\n').includes('B_SECRET is in .env.example but not in the README table'), 'a missing key is reported');
  check(tableProblems(entries, table([...good.split('\n').filter((l) => l.startsWith('| `')), '| `C_EXTRA` | p | unset | no | no |'])).join('\n').includes('C_EXTRA is in the README table but not in .env.example'), 'an extra key is reported');
  check(tableProblems(entries, good.replace('| YES |', '| no |')).join('\n').includes('B_SECRET: Secret is "no" in the README table but "YES" in .env.example'), 'a mismarked key is reported');
  check(tableProblems(entries, good.replace('| Secret |', '| Hidden |')).join('\n').includes('table header'), 'a wrong header is reported');
  check(tableProblems(entries, 'no such section').join('\n').includes('A_KEY is in .env.example but not in the README table'), 'a missing section is reported');
});

Then('.env.local.example without a secret, with an unknown key or with a real-looking value is reported', () => {
  const entries = documented(GOOD.replace(/A_KEY/g, 'B_SECRET').replace('Secret: no', 'Secret: YES - x'));
  checkEqual(localExampleProblems(entries, '# B_SECRET="<b-secret>"\n'), [], 'the good template has no problems');
  check(localExampleProblems(entries, '# header only\n').join('\n').includes('B_SECRET is a secret in .env.example but has no line'), 'a missing secret line is reported');
  check(localExampleProblems(entries, '# B_SECRET="<b-secret>"\n# OTHER="<x>"\n').join('\n').includes('OTHER is in .env.local.example but is not'), 'an unknown key is reported');
  check(localExampleProblems(entries, '# B_SECRET="Xk3!realLooking9"\n').join('\n').includes('must not look like a real secret'), 'a real-looking value is reported');
  check(localExampleProblems(entries, 'B_SECRET=hunter2\n').join('\n').includes('must not look like a real secret'), 'an unquoted value is reported');
});

Then('the quoting TIP count is exact', () => {
  check(tipCount('# TIP - quoting values (dotenv rules):\n# x\n') === 1, 'one TIP counts as one');
  check(tipCount('# nothing\n') === 0, 'no TIP counts as zero');
  check(tipCount('# TIP - quoting values (a)\n# TIP - quoting values (b)\n') === 2, 'two TIPs count as two');
});

// ---- the checks (the old windowsDocs tests, one scenario each) ----------------------------------------------------------------------------

Then('every bin a package.json script runs is installed in the node_modules bin folder', () => {
  check(fs.existsSync(binDir), SKIP_BIN_CHECK);
  const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string>; bin?: unknown };
  check(pkg.bin === undefined, 'this repo has no bin; if it gets one, document how a clone makes it available');
  const bins = binsOfScripts(pkg.scripts);
  for (const bin of ['bddgen', 'playwright', 'tsc', 'eslint', 'ui-codegen-to-playwright', 'api-curl-to-playwright', 'automation-scan-secrets']) {
    check(bins.includes(bin), `the scan should see ${bin} in the scripts`);
  }
  checkEqual(missingBins(bins, binDir), [], 'run the setup script: these commands come from the installed dependencies');
});

Then('every npx command in the README, docs, scripts, pipeline and .env.example is a real bin', () => {
  check(fs.existsSync(binDir), SKIP_BIN_CHECK);
  const named = new Map<string, string[]>();
  for (const file of COMMAND_FILES) for (const command of npxCommands(read(file))) named.set(command, [...(named.get(command) ?? []), file]);
  for (const expected of ['playwright', 'ui-codegen-to-playwright', 'api-curl-to-playwright']) {
    check(named.has(expected), `the scan should see the npx form of ${expected}`);
  }
  const missing = missingBins([...named.keys()], binDir);
  checkEqual(missing.map((name) => `${name} (${named.get(name)?.join(', ')})`), [], 'named after npx but not in node_modules/.bin');
});

Then('no documentation snippet sets a variable the POSIX way without a PowerShell form nearby', () => {
  check(DOCS.length >= 2, `the documents list should hold at least the README and CONTRIBUTING, got ${DOCS.length}`);
  const bad = DOCS.flatMap((file) => posixOnlySnippets(read(file)).map((problem) => `${file} ${problem}`));
  checkEqual(bad, [], 'add a PowerShell form next to it: $env:NAME = "value"; npx playwright test');
  check(read('README.md').includes('$env:ENV = "stage"; $env:BROWSER = "firefox"; npx playwright test'), 'the README shows the PowerShell form of the stage/firefox run');
  check(read('README.md').includes('Remove-Item Env:BROWSER'), 'the README shows how to unset a variable in PowerShell');
});

Then('no document, script or pipeline file shows playwright test with a backslash path', () => {
  const bad = COMMAND_FILES.flatMap((file) => backslashTestPaths(read(file)).map((problem) => `${file} ${problem}`));
  checkEqual(bad, [], 'use forward slashes (tests/x.spec.ts) or -g "title"');
});

Then('setup.bat tells a PowerShell user how to set BROWSER and how to run itself', () => {
  const bat = read('scripts/setup.bat');
  check(bat.includes('$env:BROWSER = "msedge"; npm test'), 'setup.bat shows the PowerShell form of setting BROWSER');
  check(bat.includes('set BROWSER=msedge'), 'setup.bat shows the cmd form of setting BROWSER');
  check(bat.includes('PowerShell: .\\scripts\\setup.bat'), 'setup.bat shows how a PowerShell user runs it');
  check(read('README.md').includes('.\\scripts\\setup.bat --local'), 'the README shows the PowerShell form of the local setup');
});

Then('the VS Code debug configurations run on Windows', () => {
  const launch = read('.vscode/launch.json');
  check((JSON.parse(launch) as { configurations: unknown[] }).configurations.length >= 2, 'at least two debug configurations');
  checkEqual(launchProblems(launch, (file) => fs.existsSync(path.join(winRoot, file))), [], 'debug configuration problems');
});

Then('the README has a Windows first run section with the install, the run commands and the common first errors', () => {
  const readme = read('README.md');
  const start = readme.search(/^## Windows first run\s*$/m);
  check(start >= 0, 'a "## Windows first run" heading');
  const section = readme.slice(start).split(/^## (?!Windows first run)/m)[0] as string;
  for (const text of [
    '.\\scripts\\setup.bat',
    '.\\scripts\\setup.bat --local',
    'referenced-automation-utils',
    'referenced-automation-sap',
    'npm run install:browsers',
    'npm test',
    'npx playwright test tests/',
    '-g "',
    '--project=',
    "'tsc' is not recognized",
    "'bddgen' is not recognized",
    'No tests found',
    'Cannot find module',
    'Illegal characters in path',
    'rimraf --glob dist "*.tgz"',
    "Executable doesn't exist",
    'npx playwright install',
    'PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD',
    'a file called `.env.local` is never read',
    'LOG_LEVEL',
    'real environment only',
  ]) {
    check(section.includes(text), `the Windows first run section should contain: ${text}`);
  }
  check(!/JAVA_HOME|\bJDK\b/.test(section), 'this repo is not the SAP repo: no Java setup here');
  check(readme.includes('(#windows-first-run)'), 'the README links to the Windows first run section');
  check(readme.includes('npm run convert:ui -- '), 'the converters are documented with the way to pass other arguments');
  check(readme.includes('node_modules/.bin'), 'the README explains where the commands come from');
});

// ---- windowsDocs negative controls: each check reports a bad input ------------------------------------------------------------------------

Then('binsOfScripts reads every command of a script, and missingBins names the one that is not installed', () => {
  checkEqual(binsOfScripts({ a: 'bddgen && playwright test', b: 'npm run a', c: 'FOO=1 qux --x | grep y; node x.js', d: 'a || b' }), ['a', 'b', 'bddgen', 'grep', 'playwright', 'qux'], 'bins of the sample scripts');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bins-'));
  try {
    fs.writeFileSync(path.join(dir, 'present'), '');
    fs.writeFileSync(path.join(dir, 'shimmed.cmd'), '');
    checkEqual(missingBins(['present', 'shimmed', 'definitely-not-installed'], dir), ['definitely-not-installed'], 'the missing bin is named');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

Then('npxCommands finds the command after npx, skips flags, placeholders and prose', () => {
  checkEqual(npxCommands('run `npx playwright test` or npx --yes ui-codegen-to-playwright x, then npx <bin> and `npx` alone'), ['playwright', 'ui-codegen-to-playwright'], 'npx commands in prose');
  checkEqual(npxCommands('npx definitely-not-a-bin --help'), ['definitely-not-a-bin'], 'an unknown bin is still found');
});

Then('a POSIX-only snippet is flagged and a snippet with a PowerShell form is accepted', () => {
  const bad = 'Run it:\n\n```bash\nENV=stage BROWSER=firefox npx playwright test\nexport NPM_REGISTRY_URL=https://x\nBROWSER="msedge" npm test\n```\n';
  checkEqual(posixOnlySnippets(bad), [
    'line 4: ENV=stage BROWSER=firefox npx playwright test',
    'line 5: export NPM_REGISTRY_URL=https://x',
    'line 6: BROWSER="msedge" npm test',
  ], 'the POSIX-only lines are flagged');
  const good = `${bad}\n\`\`\`powershell\n$env:ENV = "stage"; $env:BROWSER = "firefox"; npx playwright test\n\`\`\`\n`;
  checkEqual(posixOnlySnippets(good), [], 'a PowerShell form nearby accepts the block');
  const inside = '```text\nBROWSER=firefox npx playwright test      (PowerShell: $env:BROWSER = "firefox"; npx playwright test)\n```\n';
  checkEqual(posixOnlySnippets(inside), [], 'a PowerShell form on the line accepts it');
  const far = `${bad}\n${'filler\n'.repeat(8)}\n\`\`\`powershell\n$env:X = "1"\n\`\`\`\n`;
  check(posixOnlySnippets(far).length === 3, 'a PowerShell block more than 6 lines away does not count');
  checkEqual(posixOnlySnippets('plain text BROWSER=firefox npm test, outside any fence'), [], 'prose outside a fence is not a snippet');
  checkEqual(posixOnlySnippets('```bash\nnpm test\nnpx playwright test tests/a.spec.ts\n```\n'), [], 'commands without a variable are fine');
});

Then('a debug configuration with a .bin shim, a missing program or a relativeFile argument is reported', () => {
  const config = (program: string, arg: string) => JSON.stringify({ configurations: [{ name: 'Debug', program, args: ['test', arg] }] });
  const here = () => true;
  checkEqual(launchProblems(config('${workspaceFolder}/node_modules/@playwright/test/cli.js', '${fileBasename}'), here), [], 'the good configuration has no problems');
  check(launchProblems(config('${workspaceFolder}/node_modules/.bin/playwright', '${fileBasename}'), here).join('\n').includes('.bin shim'), 'a .bin shim program is reported');
  check(launchProblems(config('${workspaceFolder}/node_modules/@playwright/test/cli.js', '${relativeFile}'), here).join('\n').includes('backslashes'), 'a ${relativeFile} argument is reported');
  check(launchProblems(config('${workspaceFolder}/missing.js', '${fileBasename}'), () => false).join('\n').includes('does not exist'), 'a missing program is reported');
});

Then('a backslash path after playwright test is flagged, a forward-slash path is not', () => {
  check(backslashTestPaths('npx playwright test tests\\converters.spec.ts').length === 1, 'one backslash path is flagged');
  checkEqual(backslashTestPaths('x\nnpx playwright test --project=chromium tests\\a\\b.spec.ts'), ['line 2: npx playwright test --project=chromium tests\\a\\b.spec.ts'], 'the flagged line is named');
  checkEqual(backslashTestPaths('npx playwright test tests/converters.spec.ts'), [], 'a forward-slash path is fine');
  checkEqual(backslashTestPaths('npx playwright test -g "title"'), [], 'a title selection is fine');
});
