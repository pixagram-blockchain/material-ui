// Builds the three packages into packages/*/build, the folders that are published.
//
//   core, lab   Babel: one ES module per source file, for the browsers in tools/browsers.js
//   pickers     Rollup with the pickers' own older toolchain: ES modules for the same browsers
//
// One format: `type: module`, current syntax, complete file names in the imports, and an `exports` map in package.json
// that keeps every address of Material-UI v4 (`…/Button`, `…/styles/withStyles`, `…/Button/Button`). Declarations are
// upstream's. No propTypes (tools/stripPropTypes.js) and no test-utils, which need enzyme.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { HELPERS } = require('./stripPropTypes.js');
const bin = (pkg, file, from = root) => path.join(path.dirname(require.resolve(`${pkg}/package.json`, { paths: [from] })), file);
function run(args, cwd) {
  const { status, stdout, stderr } = spawnSync(process.execPath, args, { cwd, encoding: 'utf8', env: { ...process.env, NODE_ENV: 'production', BABEL_ENV: 'build' } });
  if (status !== 0) throw new Error(`${path.basename(args[0])} failed\n${stdout}\n${stderr}`);
}
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const write = (f, data) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name)).split(path.sep).join('/')]));

const LEFT_OUT = [/\.test\.js$/, /\.spec\.tsx?$/, /^test-utils\//, new RegExp(`(^|/)(${HELPERS.join('|')})\\.js$`)];

/** `./Button` → Button/index.js, `./Button/Button` → Button/Button.js, and so on for every folder with an index. */
function exportsOf(out) {
  const files = new Set(walk(out));
  const entry = (file) => (files.has(`${file}.d.ts`) ? { types: `./${file}.d.ts`, default: `./${file}.js` } : `./${file}.js`);
  const map = { '.': entry('index'), './package.json': './package.json' };
  for (const f of [...files].filter((x) => x.endsWith('.js')).sort()) {
    const name = f.slice(0, -3);
    if (name === 'index') continue;
    map[`./${name.endsWith('/index') ? name.slice(0, -6) : name}`] = entry(name);
  }
  return map;
}

function manifest(dir) {
  const { scripts, devDependencies, jest, private: p, ...pkg } = read(path.join(dir, 'package.json'));
  const out = path.join(dir, 'build');
  write(path.join(out, 'package.json'), `${JSON.stringify({ ...pkg, type: 'module', main: './index.js', module: './index.js', types: './index.d.ts', exports: exportsOf(out) }, null, 2)}\n`);
  for (const f of ['LICENSE', 'README.md']) fs.copyFileSync(path.join(dir, f), path.join(out, f));
  fs.copyFileSync(path.join(root, 'CHANGELOG.md'), path.join(out, 'CHANGELOG.md'));
}

function buildMui(name) {
  const dir = path.join(root, 'packages', name);
  const src = path.join(dir, 'src');
  const out = path.join(dir, 'build');
  fs.rmSync(out, { recursive: true, force: true });
  const files = walk(src).filter((f) => !LEFT_OUT.some((r) => r.test(f)));
  const ignored = walk(src).filter((f) => !files.includes(f)).map((f) => path.join(src, f));
  run([bin('@babel/cli', 'bin/babel.js'), '--config-file', path.join(root, 'babel.config.js'), '--extensions', '.js,.ts', src, '--out-dir', out, '--ignore', ['**/*.d.ts', ...ignored].join()], root);
  for (const f of files) if (f.endsWith('.d.ts')) write(path.join(out, f), fs.readFileSync(path.join(src, f)));
  // The few modules written in TypeScript (locale) get their declarations from the compiler.
  if (fs.existsSync(path.join(dir, 'tsconfig.json'))) run([bin('typescript', 'bin/tsc'), '--project', 'tsconfig.json'], dir);
  manifest(dir);
  return walk(out).length;
}

function buildPickers() {
  const dir = path.join(root, 'packages/pickers');
  fs.rmSync(path.join(dir, 'build'), { recursive: true, force: true });
  run([bin('typescript', 'bin/tsc', dir), '--project', 'tsconfig.json'], dir);
  run([bin('rollup', 'dist/bin/rollup', dir), '--config'], dir);
  manifest(dir);
  return walk(path.join(dir, 'build')).length;
}

const only = process.argv[2];
for (const name of ['core', 'lab', 'pickers']) {
  if (only && only !== name) continue;
  const n = name === 'pickers' ? buildPickers() : buildMui(name);
  console.log(`${name.padEnd(8)} ${n} files`);
}
