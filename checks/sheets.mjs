// Every style sheet of the library, and of pixagram.com when its source is at hand, rule by rule.
//
// Each sheet declared with makeStyles or withStyles is attached with the app's theme, once by the original packages and
// once by this fork, in each browser engine: the rules the browser ends up with must be the same, in the same order.
//
//   node sheets.mjs [--app ../pixagram-blockchain.github.io] [--engine chromium,webkit,firefox]
import fs from 'node:fs';
import path from 'node:path';
import { bundle, checks, installFork } from './lib/bundle.mjs';
import { launch, options } from './lib/browser.mjs';
import { appAlone, appFiles, appSource } from './lib/app.mjs';

const o = options();
const app = appSource(o.app);
const components = (pkg) => fs.readdirSync(path.join(checks, 'node_modules/@material-ui', pkg, 'esm'), { withFileTypes: true })
  .filter((e) => e.isDirectory() && /^[A-Z]/.test(e.name))
  .map((e) => [`${pkg}/${e.name}`, `@material-ui/${pkg}/${e.name}`]);
const own = app ? appFiles(app).filter((f) => /withStyles|makeStyles/.test(fs.readFileSync(f, 'utf8'))).map((f) => [path.relative(app, f), f]) : [];
const files = [...components('core'), ...components('lab'), ['pickers', '@material-ui/pickers'], ...own];

const plugins = [
  {
    name: 'sheets',
    setup(build) {
      build.onResolve({ filter: /^virtual:/ }, (a) => ({ path: a.path.slice(8), namespace: 'virtual' }));
      build.onLoad({ filter: /^files$/, namespace: 'virtual' }, () => ({ resolveDir: checks, contents: `export default {${files.map(([n, f]) => `${JSON.stringify(n)}: () => import(${JSON.stringify(f)})`).join(',')}}` }));
      build.onLoad({ filter: /^theme$/, namespace: 'virtual' }, () => ({ resolveDir: checks, contents: app ? `export { lightTheme as default } from ${JSON.stringify(path.join(app, 'src/js/theme/index.js'))}` : "import { createTheme } from '@material-ui/core/styles'; export default createTheme();" }));
      build.onLoad({ filter: /[\\/]makeStyles[\\/]makeStyles\.js$/ }, (a) => {
        const source = fs.readFileSync(a.path, 'utf8');
        const wrapped = source.replace('export default function makeStyles(', 'function makeStylesInside(');
        if (wrapped === source) throw new Error(`cannot listen to makeStyles in ${a.path}`);
        return { loader: 'js', contents: `${wrapped}\nexport default function makeStyles(styles, options = {}) { const use = makeStylesInside(styles, options); (window.declaredSheets = window.declaredSheets || []).push({ use, options }); return use; }` };
      });
    },
  },
  ...(app ? [appAlone(app)] : []),
];

installFork();
const bundles = [];
for (const library of ['npm', 'fork']) bundles.push((await bundle({ page: path.join(checks, 'sheets/page.js'), library, name: 'sheets', plugins })).outfile);
if (!app) console.log('The source of pixagram.com was not found: only the library\'s own sheets are compared (--app <folder>).');
let failed = 0;
for (const engine of o.engines) {
  const browser = await launch(engine);
  const [a, b] = await Promise.all(bundles.map(async (outfile) => {
    const page = await browser.open(outfile);
    const loaded = await page.evaluate(() => window.sheets.load());
    return { loaded, sheets: await page.evaluate(() => window.sheets.compile()) };
  }));
  await browser.close();
  if (o.verbose) for (const f of a.loaded.failed) console.log(`  could not load ${f}`);
  if (a.loaded.failed.join() !== b.loaded.failed.join()) { failed++; console.log(`  ✗ not the same files could be loaded:\n${b.loaded.failed.join('\n')}`); }
  const of = new Map(b.sheets.map((s) => [s.id, s]));
  let same = 0;
  let rules = 0;
  let twice = 0;
  const content = ({ id, ...rest }) => JSON.stringify(rest);
  for (const s of a.sheets) {
    const t = of.get(s.id);
    of.delete(s.id);
    // The app reaches a few modules of the original packages by two addresses, and gets them, and their sheets, twice.
    if (!t && b.sheets.some((x) => x.id.replace(/ \d+$/, '') === s.id.replace(/ \d+$/, '') && content(x) === content(s))) { twice++; continue; }
    rules += s.rules ? s.rules.length : 0;
    if (JSON.stringify(s) === JSON.stringify(t)) { same++; continue; }
    const i = t && s.rules && t.rules ? s.rules.findIndex((r, k) => r !== t.rules[k]) : -1;
    console.log(`  ✗ ${s.id}\n      npm   ${String((i < 0 ? s.error || s.classes : s.rules[i])).slice(0, 300)}\n      fork  ${String(!t ? '(no such sheet)' : i < 0 ? t.error || `${t.rules.length} rules, ${t.classes}` : t.rules[i]).slice(0, 300)}`);
  }
  for (const s of of.values()) console.log(`  ✗ ${s.id} exists only in the fork`);
  const all = a.sheets.length - twice;
  failed += all - same + of.size;
  console.log(`${engine.padEnd(9)} ${same} of ${all} style sheets the same, ${rules} rules (${a.loaded.files} files, ${a.loaded.failed.length} could not be loaded on their own${twice ? `, ${twice} double in the original packages` : ''})`);
}
process.exit(failed ? 1 : 0);
