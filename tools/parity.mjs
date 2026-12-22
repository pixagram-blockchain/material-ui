// Is the fork still the code npm serves as @material-ui?
//
//   node tools/parity.mjs            (after `npm run build`)
//
// Downloads the published packages, renames their module specifiers the way this repository
// does, and compares every JavaScript file of our build with them, byte for byte. This holds
// for the baseline (4.12.4). It is expected to fail, file by file, once optimisation starts:
// from then on it lists what has been changed.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renameSpecifiers } from './rename.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cache = process.env.PARITY_CACHE || path.join(os.tmpdir(), 'material-ui-parity');
const PUBLISHED = [
  // npm package, build folder it became part of
  ['@material-ui/core@4.12.4', 'core', ''],
  ['@material-ui/styles@4.11.5', 'core', 'foundation/styles'],
  ['@material-ui/system@4.12.2', 'core', 'foundation/system'],
  ['@material-ui/utils@4.11.3', 'core', 'foundation/utils'],
  ['@material-ui/lab@4.11.3-deprecations.1', 'lab', ''],
  ['@material-ui/pickers@3.3.11', 'pickers', ''],
];
const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name))]));
const banner = (s) => s.replace(/^\/\*\* @license[\s\S]*?\*\/\n/, '');
// Rollup names the pickers' shared chunks after a hash of their content, and a renamed import changes it.
const unhash = (s) => s.replace(/-[0-9a-f]{8}(?=\.js)/g, '-hash');
// Babel derives a CommonJS variable from the last part of a package's name: _core became _materialUiCore.
const unname = (s) => s.replace(/\b_materialUiCore\b/g, '_core');
const comparable = (s) => unname(unhash(banner(s))).trim();

function download(spec) {
  const dir = path.join(cache, spec.replace(/\W+/g, '_'));
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(cache, { recursive: true });
    const [{ filename }] = JSON.parse(execFileSync('npm', ['pack', spec, '--json', '--pack-destination', cache], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    fs.mkdirSync(dir);
    execFileSync('tar', ['-xzf', path.join(cache, path.basename(filename)), '-C', dir, '--strip-components=1']);
  }
  return dir;
}

const compared = { same: 0, changed: [], missing: [] };
const ours = new Map();
for (const p of ['core', 'lab', 'pickers']) {
  const dir = path.join(root, 'packages', p, 'build');
  if (fs.existsSync(dir)) for (const f of walk(dir)) if (f.endsWith('.js')) ours.set(unhash(`${p}/${f}`), path.join(dir, f));
}
const total = ours.size;
for (const [spec, pkg, folder] of PUBLISHED) {
  const from = download(spec);
  const row = { same: 0, changed: 0, missing: 0 };
  for (const f of walk(from)) {
    if (!f.endsWith('.js') || /^(umd|node_modules|macros)\//.test(f) || /\.umd\.|\.esm\.js$/.test(f)) continue;
    // styles, system and utils keep their format folder: esm/x.js → esm/foundation/styles/x.js
    const [, format = '', rest] = folder ? f.match(/^(es\/|esm\/)?(.*)$/) : [null, '', f];
    const target = folder ? `${format}${folder}/${rest}` : f;
    const mine = ours.get(unhash(`${pkg}/${target}`));
    if (!mine) { row.missing += 1; compared.missing.push(`${spec} ${f}`); continue; }
    ours.delete(unhash(`${pkg}/${target}`));
    // rename() wants the path a file has under src/, where relative imports are the same.
    const expected = renameSpecifiers(fs.readFileSync(path.join(from, f), 'utf8'), `packages/${pkg}/src/${target.replace(/^(es|esm)\//, '')}`)
      // The import quoted by createPalette's error message, once compiled into an ES5 string.
      .replaceAll('\\"@material-ui/core/colors\\"', '\\"@pixagram/material-ui-core/colors\\"');
    const same = comparable(expected) === comparable(fs.readFileSync(mine, 'utf8'));
    if (same) { row.same += 1; compared.same += 1; } else { row.changed += 1; compared.changed.push(`${pkg}/${target}`); }
  }
  console.log(`${spec.padEnd(42)} identical ${String(row.same).padStart(5)}   changed ${row.changed}   missing ${row.missing}`);
}
console.log(`\n${compared.same} of ${total} files identical to npm`);
for (const f of compared.changed.slice(0, 20)) console.log('  changed', f);
for (const f of compared.missing.slice(0, 20)) console.log('  missing', f);
for (const f of [...ours.keys()].slice(0, 20)) console.log('  only here', f);
process.exitCode = compared.changed.length || compared.missing.length || ours.size ? 1 : 0;
