// The style compiler against JSS, on style sheets made at random.
//
// Each sheet is compiled by JSS 10.10 with the plugins of Material-UI's preset, and by this fork's compiler. The CSS,
// character for character, the class names, the order in which they are asked for and the part that depends on props
// must be the same: in Node, where nothing is prefixed, as on a server, and in each browser engine, where the
// prefixes are the browser's.
//
//   node styles.mjs [--sheets 20000] [--seed 1] [--engine chromium,webkit,firefox] [--node false]
//   node styles.mjs --source          the compiler from packages/core/src instead of the built package
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';
import { checks, installFork, out, root } from './lib/bundle.mjs';
import { launch, options } from './lib/browser.mjs';

const o = options({ sheets: 20000, seed: 1 });
if (!o.source) installFork();
const compiler = o.source
  ? path.join(root, 'packages/core/src/foundation/styles/engine/compile.js')
  : path.join(checks, '.stage/node_modules/@pixagram/material-ui-core/foundation/styles/engine/compile.js');
if (!fs.existsSync(compiler)) throw new Error(`${compiler} is missing: run "npm run build" first`);

const build = (platform) => esbuild.build({
  entryPoints: [path.join(checks, 'styles/compare.js')],
  outfile: path.join(out, `styles.${platform}.${platform === 'node' ? 'mjs' : 'js'}`),
  bundle: true,
  format: platform === 'node' ? 'esm' : 'iife',
  platform,
  mainFields: platform === 'node' ? ['module', 'main'] : ['browser', 'module', 'main'],
  absWorkingDir: checks,
  nodePaths: [path.join(checks, 'node_modules')],
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'compiler', setup(b) { b.onResolve({ filter: /^virtual:compile$/ }, () => ({ path: compiler })); } }],
  logLevel: 'error',
});

let failed = 0;
function report(where, r) {
  failed += r.different;
  console.log(`${where.padEnd(9)} ${r.same} of ${r.sheets} sheets the same${r.threwBoth ? `, ${r.threwBoth} refused by both` : ''}; ${r.dynamic} with rules that depend on props, of which ${r.laterUpdatesDifferent} differ after a second change of props`);
  for (const f of r.failures) console.log(`  ✗ seed ${f.seed}, ${f.what}\n      jss   ${f.jss}\n      fork  ${f.fork}`);
}

if (o.node !== 'false') {
  await build('node');
  const { run } = await import(`${pathToFileURL(path.join(out, 'styles.node.mjs')).href}?${Date.now()}`);
  report('node', run(+o.seed, +o.sheets));
}
if (o.engine !== 'none') {
  await build('browser');
  for (const engine of o.engines) {
    const browser = await launch(engine);
    const page = await browser.open(path.join(out, 'styles.browser.js'), { clock: false });
    const total = { sheets: 0, same: 0, different: 0, threwBoth: 0, dynamic: 0, laterUpdatesDifferent: 0, failures: [] };
    // In portions, so that no single call takes long enough to look like a browser that stopped answering.
    for (let from = +o.seed; from < +o.seed + +o.sheets; from += 2000) {
      const r = await page.evaluate(([f, n]) => window.styles.run(f, n), [from, Math.min(2000, +o.seed + +o.sheets - from)]);
      for (const k of ['sheets', 'same', 'different', 'threwBoth', 'dynamic', 'laterUpdatesDifferent']) total[k] += r[k];
      total.failures.push(...r.failures.slice(0, 5 - total.failures.length));
    }
    await browser.close();
    report(engine, total);
  }
}
process.exit(failed ? 1 : 0);
