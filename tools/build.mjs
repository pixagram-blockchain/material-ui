// Builds the three packages into packages/*/build, the folder that is published.
//
//   core, lab   Babel: CommonJS at the root, esm/ (ES5 + import), es/ (ES2018 + import)
//   pickers     TypeScript: one CommonJS file and one .d.ts per module
//               Rollup: dist/material-ui-pickers.js (CommonJS) and esm/
//
// Same formats, folders and file contents as the @material-ui packages on npm.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const bin = (pkg, file, from = root) => path.join(path.dirname(require.resolve(`${pkg}/package.json`, { paths: [from] })), file);
const run = (args, cwd, env = {}) => execFileSync(process.execPath, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, NODE_ENV: 'production', ...env } });
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const write = (f, data) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name))]));

function manifest(dir, extra) {
  const { scripts, devDependencies, jest, private: p, ...pkg } = read(path.join(dir, 'package.json'));
  write(path.join(dir, 'build/package.json'), `${JSON.stringify({ ...pkg, ...extra }, null, 2)}\n`);
  for (const f of ['LICENSE', 'README.md']) {
    const own = path.join(dir, f);
    if (fs.existsSync(own)) fs.copyFileSync(own, path.join(dir, 'build', f));
  }
}

function buildMui(name) {
  const dir = path.join(root, 'packages', name);
  const src = path.join(dir, 'src');
  const out = path.join(dir, 'build');
  fs.rmSync(out, { recursive: true, force: true });
  for (const [format, to] of [['cjs', '.'], ['esm', 'esm'], ['es', 'es']]) {
    run([bin('@babel/cli', 'bin/babel.js'), '--config-file', path.join(root, 'babel.config.js'), '--extensions', '.js,.ts', src, '--out-dir', path.join(out, to), '--ignore', '**/*.test.js,**/*.spec.ts,**/*.d.ts'], root, { BABEL_ENV: format });
  }
  const files = walk(src);
  for (const f of files) if (f.endsWith('.d.ts')) write(path.join(out, f), fs.readFileSync(path.join(src, f)));
  // One package.json per folder: `import Button from '…/Button'` finds the ES module build.
  for (const f of files) {
    const sub = path.dirname(f);
    if (path.basename(f) !== 'index.js' || sub === '.') continue;
    const depth = sub.split(path.sep).length;
    if (depth > 1 && !sub.startsWith('foundation')) continue;
    write(path.join(out, sub, 'package.json'), `${JSON.stringify({ sideEffects: false, module: `${'../'.repeat(depth)}esm/${sub.split(path.sep).join('/')}/index.js`, typings: './index.d.ts' }, null, 2)}\n`);
  }
  // The few modules written in TypeScript (locale) get their declarations from the compiler.
  if (fs.existsSync(path.join(dir, 'tsconfig.json'))) run([bin('typescript', 'bin/tsc'), '--project', 'tsconfig.json'], dir);
  manifest(dir, { main: './index.js', module: './esm/index.js', typings: './index.d.ts' });
  return walk(out).length;
}

function buildPickers() {
  const dir = path.join(root, 'packages/pickers');
  fs.rmSync(path.join(dir, 'build'), { recursive: true, force: true });
  run([bin('typescript', 'bin/tsc', dir), '--project', 'tsconfig.json'], dir);
  run([bin('rollup', 'dist/bin/rollup', dir), '--config'], dir);
  manifest(dir, { main: './dist/material-ui-pickers.js', module: './esm/index.js', typings: './index.d.ts' });
  return walk(path.join(dir, 'build')).length;
}

const only = process.argv[2];
for (const name of ['core', 'lab', 'pickers']) {
  if (only && only !== name) continue;
  const n = name === 'pickers' ? buildPickers() : buildMui(name);
  console.log(`${name.padEnd(8)} ${n} files`);
}
