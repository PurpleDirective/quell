#!/usr/bin/env node
// Quell smoke suite from a fresh checkout with an empty HOME (a pd-receipt block, or any clean machine).
//
//   node tools/receipt_smoke.mjs
//
// tests/run.sh expects a GLOBAL playwright (it links `npm root -g`/playwright into tests/node_modules) and that
// Playwright's Chromium in the user cache. A pd-receipt block starts with HOME = TMPDIR = an empty private directory
// and only PATH/HOME/LANG/TMPDIR set, so neither is there. This script:
//   1. installs the Playwright version CI pins (read from .github/workflows/ci.yml, so there is one pin) into a
//      private npm prefix, and points npm's global prefix at it so run.sh's `npm root -g` finds it;
//   2. installs that Playwright's Chromium into a private browsers directory;
//   3. runs `bash tests/run.sh` with QUELL_HEADLESS_ONLY=1 (new headless Chromium only: no display, no xvfb).
// Both directories live under $XDG_CACHE_HOME (or ~/.cache)/quell-smoke and are reused when they are already right.
// Needs network (npm registry, Playwright's browser download) and, on Linux, Chromium's system libraries already
// installed: CI uses `playwright install --with-deps`, which needs root and is not done here.
// Exit code: run.sh's (0 = every test file passed), or 1 if the setup failed.
import { spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function die(msg) {
  console.error(`receipt_smoke: ${msg}`);
  process.exit(1);
}

function run(cmd, args, env) {
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', env });
  if (r.error) die(`\`${cmd} ${args.join(' ')}\` did not start: ${r.error.message}`);
  if (r.status !== 0) die(`\`${cmd} ${args.join(' ')}\` failed (${r.status ?? r.signal})`);
}

// server/report-worker/test.mjs uses node:sqlite (Node 22.5+); CI runs Node 22.
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 5)) die(`Node ${process.versions.node}: the suite needs Node 22.5 or newer`);

const ci = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8');
const pin = ci.match(/npm i(?:nstall)? -g playwright@(\d+\.\d+\.\d+)\b/);
if (!pin) die('no `npm i -g playwright@<version>` pin found in .github/workflows/ci.yml');
const VERSION = pin[1];

function cacheBase() {
  const dir = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'quell-smoke');
  try {
    mkdirSync(dir, { recursive: true });
    accessSync(dir, constants.W_OK);
    return dir;
  } catch {
    const t = join(tmpdir(), 'quell-smoke');
    mkdirSync(t, { recursive: true });
    return t;
  }
}

const base = cacheBase();
const prefix = join(base, `playwright-${VERSION}`);
const pkgDir = join(prefix, 'lib', 'node_modules', 'playwright');
const env = {
  ...process.env,
  npm_config_prefix: prefix,                    // run.sh's `npm root -g` -> <prefix>/lib/node_modules
  PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH || join(base, 'ms-playwright'),
  QUELL_HEADLESS_ONLY: '1',
};

let installed = '';
try { installed = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).version; } catch { /* not installed yet */ }
if (installed !== VERSION) {
  console.log(`receipt_smoke: installing playwright@${VERSION} into ${prefix}`);
  run('npm', ['install', '--global', '--prefix', prefix, '--no-audit', '--no-fund', `playwright@${VERSION}`], env);
}
if (!existsSync(join(pkgDir, 'cli.js'))) die(`playwright@${VERSION} is not at ${pkgDir} after install`);

// Installs only what is missing for this Playwright version (Chromium and its headless shell).
run(process.execPath, [join(pkgDir, 'cli.js'), 'install', 'chromium'], env);

const r = spawnSync('bash', ['tests/run.sh'], { cwd: ROOT, stdio: 'inherit', env });
if (r.error) die(`bash tests/run.sh did not start: ${r.error.message}`);
process.exit(r.status ?? 1);
