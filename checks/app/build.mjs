// Builds pixagram.com for production twice, once with the original packages and once with this fork, and weighs the
// bundle that loads first: what the fork has to save is in budgets.json. The app's folder is only read; it needs its
// dependencies installed. The app itself installs a published version of the fork: neither build uses that one.
// 5 minutes per build.
//
//   node app/build.mjs --app ../pixagram-blockchain.github.io [--library npm,fork] [--out .out/app]
//   node app/build.mjs --library installed,fork      what the next release changes: the app as it is, and this build
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { checks, forkAliases, installFork, out } from '../lib/bundle.mjs';
import { options } from '../lib/browser.mjs';
import { appSource } from '../lib/app.mjs';

const o = options({ library: 'npm,fork', out: path.join(out, 'app') });
const app = appSource(o.app);
if (!app || !fs.existsSync(path.join(app, 'node_modules'))) throw new Error('--app <folder>: a checkout of pixagram-blockchain.github.io with its dependencies installed');
const { saving } = JSON.parse(fs.readFileSync(path.join(checks, 'budgets.json'), 'utf8')).app;
const startups = {};
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
let failed = 0;
for (const library of o.library.split(',')) {
  const to = path.resolve(o.out, library);
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(to, { recursive: true });
  // Away from this repository, so that the fork cannot find dependencies here that the app would not give it.
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'fork-'));
  if (library === 'fork') { installFork(); fs.cpSync(path.join(checks, '.stage/node_modules'), path.join(stage, 'node_modules'), { recursive: true }); }
  const { status } = spawnSync(process.execPath, [path.join(app, 'node_modules/webpack/bin/webpack.js'), '--node-env', 'production', '--config', path.join(checks, 'app/webpack.cjs')], {
    cwd: app,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, APP: app, LIBRARY: library, STAGE: path.join(stage, 'node_modules'), ORIGINALS: path.join(checks, 'node_modules'), OUT: to, ALIASES: JSON.stringify({ forkAliases }), NODE_ENV: 'production', NODE_OPTIONS: '--openssl-legacy-provider --max-old-space-size=6500' },
  });
  fs.rmSync(stage, { recursive: true, force: true });
  const reportFile = path.join(to, 'report.json');
  if (status !== 0 || !fs.existsSync(reportFile)) throw new Error(`webpack failed (${status})`);
  const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'));
  if (report.errors.length) { console.log(report.errors.join('\n')); failed++; }
  const startup = Buffer.concat(report.startup.map((f) => fs.readFileSync(path.join(to, f))));
  startups[library] = startup.length;
  console.log(`${library.padEnd(9)} start-up bundle ${kb(startup.length)} minified, ${kb(zlib.brotliCompressSync(startup).length)} with Brotli; ${kb(report.javascript)} in ${report.files} files altogether`);
  console.log(`          modules: ${Object.entries(report.materialUi).map(([p, n]) => `${p} ${n}`).join(', ')}`);
  // Twice is fine for a package the app itself installs in two versions; never for what must be one of a kind.
  const doubles = (report.doubles || []).filter((d) => /^(preact|react|react-dom|react-transition-group|@material-ui\/[\w-]+|@pixagram\/material-ui-[\w-]+) \(/.test(d));
  if (doubles.length) { failed++; console.log(`  ✗ bundled from two places: ${doubles.join('; ')}`); }
  const strays = library === 'installed' ? [] : Object.keys(report.materialUi).filter((p) => (library === 'fork' ? /^@material-ui[\\/](?!icons)/ : /^@pixagram[\\/]material-ui-/).test(p));
  if (strays.length) { failed++; console.log(`  ✗ ${library === 'fork' ? 'original packages are' : 'the fork is'} still in the bundle: ${strays.join(', ')}`); }
}
// The app grows by itself, so the budget is what the fork saves, not a size.
if (startups.npm && startups.fork) {
  const saved = startups.npm - startups.fork;
  const enough = saved >= saving;
  if (!enough) failed++;
  console.log(`${enough ? '' : '✗ '}the fork saves ${kb(saved)} of the start-up bundle; it has to save ${kb(saving)}`);
}
process.exit(failed ? 1 : 0);
