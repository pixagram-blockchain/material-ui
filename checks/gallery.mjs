// The gallery: every demo of Material-UI's documentation, before and after.
//
// Each demo is shown twice, once with the original packages and once with this fork, in the same browser at the same
// size. Then the same things happen to both: the pointer goes over a control, presses it, lets go; keys are pressed
// where something opened. After every step the two pages must have the same elements with the same attributes, the
// same position and size to a hundredth of a pixel, the same computed style (all properties, ::before and ::after
// included), the same focus and the same style sheets.
//
// Browsers have moods: Firefox, for one, sometimes reports that the pointer left the window when it did not. A demo is
// therefore shown again when it differs, and only counts as different when it differs four times in a row, and when
// the original, shown on both pages, is then the same as itself.
//
// A demo is shown inside a ThemeProvider, as the documentation shows it and as pixagram.com shows everything. There the
// fork leaves most style sheets on the page when their last component goes. That is allowed as long as what it leaves
// has nothing to say: every rule of the original must be on the fork's page, and no other rule of the fork may apply
// to an element or name an animation that runs (lib/compare.mjs). Without a ThemeProvider (--bare) nothing says how
// long a theme is needed, and the fork's sheets come and go with their components as the original's do.
//
//   node gallery.mjs [--engine chromium,webkit,firefox] [--only tooltips,Popper] [--targets 8] [--workers 2] [--shard 1/4]
//   node gallery.mjs --development        with the code and the warnings that developers get
//   node gallery.mjs --bare               without a ThemeProvider around the demos
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { bundle, checks, installFork } from './lib/bundle.mjs';
import { launch, options } from './lib/browser.mjs';
import { difference } from './lib/compare.mjs';
import { upstreamDemos } from './lib/upstream.mjs';

const o = options({ targets: 8, workers: os.cpus().length });
const KNOWN = /^(react|react-dom|prop-types|clsx|@material-ui\/(core|lab|icons|pickers|styles|system|utils)(\/.*)?|@date-io\/date-fns|date-fns.*|\..*)$/;
// Demos that measure time or the network rather than show a component.
const SKIP = [/docs-guides-composition/, /JavaScriptMedia/];

function demoFiles() {
  const upstream = upstreamDemos();
  const files = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (f.endsWith('.js')) files.push(f); } };
  for (const dir of ['components', 'styles', 'system', 'customization', 'guides', 'getting-started', 'premium-themes']) walk(path.join(upstream, 'docs/src/pages', dir));
  walk(path.join(upstream, 'test/regressions/tests'));
  const usable = (f, seen = new Set()) => {
    if (seen.has(f)) return true;
    seen.add(f);
    const imports = [...fs.readFileSync(f, 'utf8').matchAll(/(?:from|import|require\()\s*'([^']+)'/g)].map((m) => m[1]);
    return imports.every((i) => KNOWN.test(i) && (!i.startsWith('.') || (() => { const t = [path.resolve(path.dirname(f), i), path.resolve(path.dirname(f), `${i}.js`)].find((p) => fs.existsSync(p) && fs.statSync(p).isFile()); return t && usable(t, seen); })()));
  };
  return files
    .map((file) => ({ file, name: path.relative(upstream, file).replace(/^docs\/src\/pages\/|^test\/|\.js$/g, '') }))
    .filter(({ file, name }) => /export default/.test(fs.readFileSync(file, 'utf8')) && usable(file) && !SKIP.some((s) => s.test(name)))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

const demos = demoFiles();
const virtualDemos = {
  name: 'demos',
  setup(build) {
    build.onResolve({ filter: /^virtual:demos$/ }, () => ({ path: 'demos', namespace: 'demos' }));
    build.onLoad({ filter: /.*/, namespace: 'demos' }, () => ({ resolveDir: checks, contents: `export default {${demos.map((d) => `${JSON.stringify(d.name)}: () => import(${JSON.stringify(d.file)})`).join(',')}}` }));
  },
};

const LIMIT = 90000;
/** A browser that stops answering must not stop the whole run. */
const within = (promise) => {
  let timer;
  const late = new Promise((resolve, reject) => { timer = setTimeout(() => reject(Object.assign(new Error(`no answer within ${LIMIT / 1000} s`), { stuck: true })), LIMIT); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};

async function run(engine, bundles, list) {
  const result = { demos: 0, steps: 0, failed: [], unsteady: [], again: 0, errors: new Set() };
  const queue = list.map((d) => ({ name: d.name, attempt: 1 }));
  const worker = async () => {
    // One browser per page: in Firefox, two pages of one browser take the keyboard focus from each other.
    let browsers = await Promise.all(bundles.map(() => launch(engine)));
    let pages;
    let errors;
    let suite;
    // What the two pages show: the original and the fork, or the original twice (see below).
    let shown = bundles;
    const open = async () => {
      if (pages) await Promise.all(pages.map((p) => p.context().close()));
      errors = [[], []];
      pages = await Promise.all(shown.map((b, i) => browsers[i].open(b, { onError: (m) => errors[i].push(m) })));
    };
    while (queue.length) {
      const { name, attempt } = queue.shift();
      const play = async () => {
        // A fresh page per folder keeps one demo's trouble away from the next ones, without paying for a page per demo.
        if (path.dirname(name) !== suite) { suite = path.dirname(name); await open(); }
        const both = (fn) => Promise.all(pages.map(fn));
        const pass = (ms) => both((p) => p.clock.runFor(ms));
        let pointer = [0, 0];
        const move = (x, y) => { pointer = [x, y]; return both((p) => p.mouse.move(x, y)); };
        const same = async (step, every = false) => {
          result.steps++;
          for (let i = 0; i < 100 && (await both((p) => p.evaluate(() => window.picturesPending()))).some(Boolean); i++) {
            await new Promise((r) => { setTimeout(r, 20); });
            await pass(20);
          }
          // When something moves in or out under a resting pointer, browsers notice at their own pace. A nudge settles it.
          await both((p) => p.evaluate(() => window.gallery.finishAnimations()));
          await both((p) => p.mouse.move(pointer[0] + 1, pointer[1]));
          await both((p) => p.mouse.move(...pointer));
          const [a, b] = await both((p) => p.evaluate((all) => window.gallery.snapshot(all), every));
          const found = await difference(a, b, (i, k) => pages[i].evaluate(([n, all]) => window.gallery.styleOf(n, all), [k, every]));
          if (found) throw Object.assign(new Error(found), { step });
          return [a, b];
        };
        await move(0, 0);
        const [a, b] = await both((p) => p.evaluate(([n, bare]) => window.gallery.mount(n, bare), [name, Boolean(o.bare)]));
        if (a !== b) throw new Error(`only the ${a ? 'original' : 'fork'} can show it`);
        if (!a) { suite = null; return false; }
        await pass(1200);
        await same('shown', true);
        const targets = await pages[0].evaluate(() => window.gallery.targets());
        const every = Math.max(1, targets.length / +o.targets);
        for (let t = 0; t < targets.length; t += every) {
          const { x, y, label } = targets[Math.floor(t)];
          await move(x, y);
          await pass(800);
          await same(`pointer over ${label}`);
          const layers = () => pages[0].evaluate(() => document.body.childElementCount);
          const before = await layers();
          await both((p) => p.mouse.down());
          await pass(120);
          // What opens under a pressed pointer is only sure to be hovered once the pointer lets go.
          if ((await layers()) === before) await same(`${label} pressed`);
          await both((p) => p.mouse.up());
          await pass(800);
          const opened = (await layers()) > before;
          await same(`${label} clicked`, opened);
          for (const key of opened ? ['ArrowDown', 'Tab', 'Escape'] : ['ArrowRight']) {
            await both((p) => p.keyboard.press(key));
            await pass(800);
            await same(`${key} after ${label}`);
          }
          if (opened) { await move(0, 0); await pass(800); }
        }
        await both((p) => p.evaluate(() => window.gallery.unmount()));
        await pass(800);
        const left = (await same('removed', true)).map((side) => side.rules.map((r) => r.rule).sort().join('\n'));
        // One of the two has left style sheets behind that the other has not: the original does when it loses count.
        // They say nothing now, but would to the next demo, so that one gets fresh pages.
        if (left[0] !== left[1]) suite = null;
        if (errors[0].join() !== errors[1].join()) throw Object.assign(new Error(`errors\n      npm   ${errors[0].join(' / ')}\n      fork  ${errors[1].join(' / ')}`), { step: 'console' });
        errors[0].forEach((e) => result.errors.add(`${name}: ${e.slice(0, 120)}`));
        errors[0].length = 0;
        errors[1].length = 0;
        return true;
      };
      try {
        if (!(await within(play()))) continue;
      } catch (e) {
        suite = null;
        if (e.stuck) {
          browsers.forEach((b) => b.close().catch(() => {}));
          pages = null;
          browsers = await Promise.all(bundles.map(() => launch(engine)));
        }
        if (attempt < 4) { queue.unshift({ name, attempt: attempt + 1 }); result.again++; if (o.verbose) console.log(`  ? ${name}, attempt ${attempt}: ${e.step || 'crashed'}: ${e.message}`); continue; }
        // Four times in a row. Before that is held against the fork: is the original the same as itself here? In
        // WebKit, for one, a long menu scrolls to its selected item a pixel further on some pages than on others. So
        // the demo is shown with the original on both pages; where those differ too, it says nothing about the fork.
        let unsteady = false;
        if (!e.stuck) {
          shown = [bundles[0], bundles[0]];
          for (let i = 0; i < 3 && !unsteady; i++) {
            suite = null;
            try { await within(play()); } catch (control) { unsteady = !control.stuck; }
          }
          shown = bundles;
          suite = null;
        }
        if (unsteady) {
          result.unsteady.push(name);
          console.log(`  ~ ${name}\n    ${e.step || 'crashed'}: the original is not the same as itself here`);
        } else {
          result.failed.push(name);
          console.log(`  ✗ ${name}\n    ${e.step || 'crashed'}: ${e.message}`);
        }
      }
      result.demos++;
    }
    await within(Promise.all(browsers.map((b) => b.close()))).catch(() => {});
  };
  await Promise.all(Array.from({ length: +o.workers }, worker));
  return result;
}

installFork();
const page = path.join(checks, 'gallery/page.js');
const bundles = [];
const define = o.development ? { 'process.env.NODE_ENV': '"development"' } : {};
for (const library of ['npm', 'fork']) bundles.push((await bundle({ page, library, name: 'gallery', define, plugins: [virtualDemos] })).outfile);
let list = o.only ? demos.filter((d) => String(o.only).split(',').some((w) => d.name.toLowerCase().includes(w.toLowerCase()))) : demos;
if (o.shard) { const [n, of] = o.shard.split('/').map(Number); const folders = [...new Set(list.map((d) => path.dirname(d.name)))]; list = list.filter((d) => folders.indexOf(path.dirname(d.name)) % of === n - 1); }
let failed = 0;
for (const engine of o.engines) {
  const t = Date.now();
  const r = await run(engine, bundles, list);
  failed += r.failed.length;
  console.log(`${engine.padEnd(9)} ${r.demos - r.failed.length - r.unsteady.length} of ${r.demos} demos the same${r.unsteady.length ? `, ${r.unsteady.length} where the original differs from itself` : ''}, ${r.steps} steps compared, ${r.again} shown again, ${Math.round((Date.now() - t) / 1000)} s`);
  if (o.verbose) for (const e of r.errors) console.log(`  same error in both: ${e}`);
}
process.exit(failed ? 1 : 0);
