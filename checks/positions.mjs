// The positions of tooltips, menus of suggestions and every other popper: popper.js against its replacement.
//
// Thousands of random cases, the same ones at every run: anchors all over the window and beyond its edges, poppers
// from 8 pixels to larger than the window, scrolled pages and containers, fractions of pixels, margins and borders,
// arrows, every placement and the options of the modifiers. Style, placement and arrow have to be the same text.
//
//   node positions.mjs [--engine chromium,webkit,firefox] [--cases 1500] [--home body,dialog] [--file Positioner.js]
import path from 'node:path';
import { bundle, checks, root } from './lib/bundle.mjs';
import { launch, options } from './lib/browser.mjs';

const o = options({ cases: 1500, file: path.join(root, 'packages/core/src/Popper/Positioner.js') });
const positioner = { name: 'positioner', setup(build) { build.onResolve({ filter: /^virtual:positioner$/ }, () => ({ path: path.resolve(o.file) })); } };
const { outfile } = await bundle({ page: path.join(checks, 'positions/page.js'), library: 'npm', name: 'positions', plugins: [positioner] });
let failed = 0;
for (const engine of o.engines) {
  const browser = await launch(engine);
  for (const scale of String(o.scale || '1,1.5,2').split(',').map(Number)) {
    const page = await browser.open(outfile, { clock: false, scale });
    const homes = o.home ? String(o.home).split(',') : await page.evaluate(() => window.positions.homes);
    for (const home of homes) {
      const count = Math.ceil(+o.cases / (home === 'body' ? 1 : 4));
      const different = await page.evaluate(([h, c]) => window.positions.many(h, 0, c), [home, count]);
      if (different.length) failed++;
      console.log(`${engine.padEnd(9)} ${`${scale}×`.padEnd(5)} popper in ${home.padEnd(9)} ${count - different.length} of ${count} the same`);
      for (const d of different.slice(0, +o.show || 1)) console.log(`    case ${d.n}, step ${d.step}: ${d.told}\n      expected  ${d.expected}\n      found     ${d.found}`);
    }
    await page.context().close();
  }
  await browser.close();
}
process.exit(failed ? 1 : 0);
