// What has this fork changed? Lists every source and test file that differs from Material-UI's own, renamed.
//
//   node tools/changes.mjs            the list, with the number of lines added and removed
//   node tools/changes.mjs --diff     the changes themselves
//
// Upstream's sources come from the commits in UPSTREAM.json (git, once; kept in the temporary folder).
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cache = path.join(os.tmpdir(), 'material-ui-upstream');
const upstream = JSON.parse(fs.readFileSync(path.join(root, 'UPSTREAM.json'), 'utf8'));

function checkout(name) {
  const { repository, commit } = upstream[name];
  const dir = path.join(cache, name);
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });
  if (!fs.existsSync(path.join(dir, 'package.json')) && !fs.existsSync(path.join(dir, 'lib'))) {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    git('init', '-q');
    git('fetch', '-q', '--depth', '1', repository, commit);
    git('checkout', '-q', 'FETCH_HEAD');
  }
  return dir;
}

const original = path.join(cache, 'renamed');
fs.rmSync(original, { recursive: true, force: true });
fs.mkdirSync(original, { recursive: true });
execFileSync(process.execPath, [path.join(root, 'tools/import-upstream.mjs'), checkout('material-ui'), checkout('material-ui-pickers'), original], { stdio: ['ignore', 'ignore', 'inherit'] });

const folders = ['packages/core/src', 'packages/core/test', 'packages/lab/src', 'packages/lab/test', 'packages/pickers/src', 'test'];
const walk = (dir, base) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name)).split(path.sep).join('/')])) : []);
const files = [...new Set([original, root].flatMap((base) => folders.flatMap((f) => walk(path.join(base, f), base))))].sort();
const isTest = (f) => /\.test\.|\.spec\.|__tests__|^test\/|\/test\//.test(f);
const count = { same: 0, sources: 0, tests: 0 };
for (const kind of ['sources', 'tests']) {
  const lines = [];
  for (const f of files.filter((x) => isTest(x) === (kind === 'tests'))) {
    const [a, b] = [original, root].map((base) => path.join(base, f));
    if (fs.existsSync(a) && fs.existsSync(b) && fs.readFileSync(a).equals(fs.readFileSync(b))) { count.same++; continue; }
    count[kind]++;
    const from = fs.existsSync(a) ? a : '/dev/null';
    const to = fs.existsSync(b) ? b : '/dev/null';
    const [added, removed] = spawnSync('git', ['diff', '--no-index', '--numstat', from, to], { encoding: 'utf8' }).stdout.split('\t');
    lines.push(`  ${from === '/dev/null' ? 'new    ' : to === '/dev/null' ? 'removed' : 'changed'}  ${`+${added}`.padStart(5)} ${`-${removed}`.padStart(5)}  ${f}`);
    if (process.argv.includes('--diff')) lines.push(spawnSync('git', ['diff', '--no-index', '--no-color', from, to], { encoding: 'utf8' }).stdout.replaceAll(original, 'a').replaceAll(root, 'b'));
  }
  if (lines.length) console.log(`${kind}\n${lines.join('\n')}`);
}
console.log(`\n${count.same} files as in Material-UI 4.12.4; ${count.sources} source files and ${count.tests} test files differ`);
