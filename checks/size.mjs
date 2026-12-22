// The weight of what pixagram.com imports from the library, minified, without React.
//
//   start-up     what the files that load with the first page import
//   everything   what the whole app imports
//
// size/imports.json holds the two lists, so this also runs without the app's source. budgets.json holds the limits, in
// bytes: going over one fails the build.
//
//   node size.mjs [--library npm] [--write]                 weigh (and store the result as the new budget)
//   node size.mjs --app ../pixagram-blockchain.github.io    read the app's imports again first
//   node size.mjs --by                                      where the weight is
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import * as esbuild from 'esbuild';
import { checks, forkAliases, installFork, out } from './lib/bundle.mjs';
import { options } from './lib/browser.mjs';
import { appFiles, appSource } from './lib/app.mjs';

const o = options({ library: 'fork' });
const listFile = path.join(checks, 'size/imports.json');
const budgetFile = path.join(checks, 'budgets.json');

/** { '@material-ui/core/Button': ['default'], … } for a set of files. */
function importsOf(files) {
  const found = {};
  for (const f of files) {
    const source = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    for (const [, what, from] of source.matchAll(/import\s+([^;'"]+?)\s+from\s*['"](@material-ui\/(?!icons)[^'"]+)['"]/g)) {
      const names = (found[from] = found[from] || new Set());
      const braces = what.match(/\{([^}]*)\}/);
      const rest = what.replace(/\{[^}]*\}/, '').replace(/,/g, ' ').trim();
      if (/^\*/.test(rest)) names.add('*'); else if (rest) names.add('default');
      if (braces) braces[1].split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean).forEach((n) => names.add(n));
    }
    if (/@material-ui\/icons/.test(source)) (found['@material-ui/core/utils'] = found['@material-ui/core/utils'] || new Set()).add('createSvgIcon');
  }
  return Object.fromEntries(Object.keys(found).sort().map((k) => [k, [...found[k]].sort()]));
}

/** The files that load with the first page: everything src/js/client.js reaches without import(). */
function startupFiles(app) {
  const seen = new Set();
  const visit = (file) => {
    const f = [file, `${file}.js`, `${file}.jsx`, path.join(file, 'index.js')].find((x) => fs.existsSync(x) && fs.statSync(x).isFile());
    if (!f || seen.has(f) || !/\.jsx?$/.test(f)) return;
    seen.add(f);
    const source = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    for (const m of source.matchAll(/(?:^|[\s;}])(?:import|export)\s+(?:[^;'"()]*?\s+from\s*)?['"](\.[^'"]+)['"]|require\(\s*['"](\.[^'"]+)['"]\s*\)/g)) visit(path.resolve(path.dirname(f), m[1] || m[2]));
  };
  visit(path.join(app, 'src/js/client.js'));
  return [...seen];
}

const app = o.app && appSource(o.app);
if (app) {
  const commit = execFileSync('git', ['-C', app, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  const lists = { 'read from': `pixagram-blockchain.github.io@${commit}`, 'start-up': importsOf(startupFiles(app)), everything: importsOf(appFiles(app)) };
  fs.mkdirSync(path.dirname(listFile), { recursive: true });
  fs.writeFileSync(listFile, `${JSON.stringify(lists, null, 2)}\n`);
}

const lists = JSON.parse(fs.readFileSync(listFile, 'utf8'));
const budgets = JSON.parse(fs.readFileSync(budgetFile, 'utf8'));
if (o.library === 'fork') installFork();
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
let failed = 0;
for (const list of ['start-up', 'everything']) {
  const lines = Object.entries(lists[list]).flatMap(([from, names]) => names.map((n) => [from, n]));
  const contents = lines.map(([from, n], i) => (n === '*' ? `export * as x${i} from ${JSON.stringify(from)};` : `export { ${n} as x${i} } from ${JSON.stringify(from)};`)).join('\n');
  const result = await esbuild.build({
    stdin: { contents, resolveDir: checks },
    outfile: path.join(out, `size-${list}.${o.library}.js`),
    bundle: true, minify: true, format: 'esm', platform: 'browser', target: ['chrome80', 'edge80', 'firefox74', 'safari14'], supported: { destructuring: true }, legalComments: 'none',
    mainFields: ['browser', 'module', 'main'], absWorkingDir: checks, nodePaths: [path.join(checks, '.stage/node_modules'), path.join(checks, 'node_modules')],
    define: { 'process.env.NODE_ENV': '"production"', global: 'globalThis' },
    alias: o.library === 'fork' ? forkAliases : {},
    external: ['react', 'react-dom', 'react/*'],
    metafile: true, logLevel: 'error',
  });
  const [, output] = Object.entries(result.metafile.outputs)[0];
  const code = fs.readFileSync(path.join(out, `size-${list}.${o.library}.js`));
  const weight = { minified: code.length, brotli: zlib.brotliCompressSync(code).length };
  const budget = budgets.size[list] || { minified: Infinity, brotli: Infinity };
  const over = Object.keys(weight).filter((k) => weight[k] > budget[k] * 1.003); // compressors differ by a few bytes between versions
  if (over.length && !o.write && o.library === 'fork') failed++;
  console.log(`${list.padEnd(11)} ${kb(weight.minified).padStart(9)} minified, ${kb(weight.brotli).padStart(8)} with Brotli   (budget ${kb(budget.minified)}, ${kb(budget.brotli)})${over.length && o.library === 'fork' && !o.write ? '  ✗ over budget' : ''}`);
  if (o.by) {
    const by = {};
    for (const [f, { bytesInOutput }] of Object.entries(output.inputs)) { const p = f.split('node_modules/').pop().split('/').slice(0, f.includes('node_modules/@') ? 3 : 1).join('/'); by[p] = (by[p] || 0) + bytesInOutput; }
    for (const [p, n] of Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, +o.top || 40)) console.log(`   ${kb(n).padStart(9)}  ${p}`);
  }
  if (o.write) budgets.size[list] = weight;
}
if (o.write) fs.writeFileSync(budgetFile, `${JSON.stringify(budgets, null, 2)}\n`);
process.exit(failed ? 1 : 0);
