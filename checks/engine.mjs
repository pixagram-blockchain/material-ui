// How long the style engine takes to attach every style sheet of the library and of pixagram.com, the first time and
// again after everything that used them is gone. Timings inform decisions; they do not fail a build.
//
//   node engine.mjs [--app ../pixagram-blockchain.github.io] [--slow 4] [--runs 7] [--library npm,fork]
//   node engine.mjs --profile 25        where the time goes: the 25 functions that take most of it
import fs from 'node:fs';
import path from 'node:path';
import { bundle, checks, installFork } from './lib/bundle.mjs';
import { launch, options } from './lib/browser.mjs';
import { appAlone, appFiles, appSource } from './lib/app.mjs';
import { listenToMakeStyles } from './lib/declared.mjs';

const o = options({ slow: 4, runs: 7, library: 'npm,fork' });
const app = appSource(o.app);
const components = (pkg) => fs.readdirSync(path.join(checks, 'node_modules/@material-ui', pkg, 'esm'), { withFileTypes: true })
  .filter((e) => e.isDirectory() && /^[A-Z]/.test(e.name))
  .map((e) => `@material-ui/${pkg}/${e.name}`);
const own = app ? appFiles(app).filter((f) => /withStyles|makeStyles/.test(fs.readFileSync(f, 'utf8'))) : [];
const files = [...components('core'), ...components('lab'), '@material-ui/pickers', ...own];

const plugins = [
  {
    name: 'engine',
    setup(build) {
      build.onResolve({ filter: /^virtual:/ }, (a) => ({ path: a.path.slice(8), namespace: 'virtual' }));
      build.onLoad({ filter: /^files$/, namespace: 'virtual' }, () => ({ resolveDir: checks, contents: `export default {${files.map((f, i) => `${i}: () => import(${JSON.stringify(f)})`).join(',')}}` }));
      build.onLoad({ filter: /^theme$/, namespace: 'virtual' }, () => ({ resolveDir: checks, contents: app ? `export { lightTheme as default } from ${JSON.stringify(path.join(app, 'src/js/theme/index.js'))}` : "import { createTheme } from '@material-ui/core/styles'; export default createTheme();" }));
      listenToMakeStyles(build);
    },
  },
  ...(app ? [appAlone(app)] : []),
];

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const ms = (n) => `${n.toFixed(1)} ms`.padStart(10);

installFork();
if (!app) console.log('The source of pixagram.com was not found: only the library\'s own sheets are attached (--app <folder>).');
const browser = await launch('chromium');
console.log(`${''.padEnd(6)}${'first time'.padStart(12)}${'again'.padStart(12)}   on a CPU slowed down ${o.slow} times, median of ${o.runs} pages`);
for (const library of String(o.library).split(',')) {
  const { outfile } = await bundle({ page: path.join(checks, 'engine/page.js'), library, name: 'engine', plugins });
  const first = [];
  const again = [];
  let made;
  let profile;
  for (let run = 0; run < +o.runs; run++) {
    const page = await browser.open(outfile, { clock: false });
    const session = await page.context().newCDPSession(page);
    await page.evaluate(() => window.engine.load());
    await session.send('Emulation.setCPUThrottlingRate', { rate: +o.slow });
    const profiling = o.profile && run === +o.runs - 1;
    if (profiling) { await session.send('Profiler.enable'); await session.send('Profiler.setSamplingInterval', { interval: 100 }); await session.send('Profiler.start'); }
    made = await page.evaluate(() => window.engine.attach());
    if (profiling) profile = (await session.send('Profiler.stop')).profile;
    first.push(made.ms);
    await page.evaluate(() => window.engine.detach());
    await page.waitForTimeout(100);
    again.push((await page.evaluate(() => window.engine.attach())).ms);
    await page.context().close();
  }
  console.log(`${library.padEnd(6)}${ms(median(first)).padStart(12)}${ms(median(again)).padStart(12)}   ${made.sheets} style elements, ${made.rules} rules`);
  if (profile) {
    // Only what happens inside attach(): the rest of the profile is the browser waiting for us.
    const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
    const self = new Map(profile.nodes.map((n) => [n.id, 0]));
    profile.samples.forEach((id, i) => self.set(id, self.get(id) + profile.timeDeltas[i]));
    const by = new Map();
    const visit = (id) => {
      const n = nodes.get(id);
      const name = n.callFrame.functionName || (n.callFrame.url ? `(anonymous, line ${n.callFrame.lineNumber + 1})` : '(browser)');
      by.set(name, (by.get(name) || 0) + self.get(id));
      (n.children || []).forEach(visit);
    };
    profile.nodes.filter((n) => n.callFrame.functionName === 'attach' && /page\.js|engine/.test(n.callFrame.url)).forEach((n) => visit(n.id));
    const total = [...by.values()].reduce((a, b) => a + b, 0);
    console.log(`   ${ms(total / 1000)}  in all, of which`);
    for (const [name, t] of [...by].sort((a, b) => b[1] - a[1]).slice(0, o.profile === true ? 25 : +o.profile)) console.log(`   ${ms(t / 1000)}  ${name}`);
  }
}
await browser.close();
