// Counts the components rendered to put things on screen, and to change one word in them.
// The counts are exact, so they are budgets: more than budgets.json allows fails the build.
//
//   node renders.mjs [--library npm] [--only Tooltip] [--by] [--write]
import fs from 'node:fs';
import path from 'node:path';
import { bundle, checks, installFork } from './lib/bundle.mjs';
import { launch, options } from './lib/browser.mjs';

const o = options({ library: 'fork' });
const file = path.join(checks, 'budgets.json');
const budgets = JSON.parse(fs.readFileSync(file, 'utf8'));
if (o.library === 'fork') installFork();
const { outfile } = await bundle({ page: path.join(checks, 'renders/page.js'), library: o.library, name: 'renders' });
const browser = await launch('chromium');
const page = await browser.open(outfile);
let failed = 0;
const measured = {};
console.log(`${'components rendered'.padEnd(26)}${'to show'.padStart(9)}${'to change'.padStart(11)}   budget`);
for (const name of (await page.evaluate(() => window.renders.names)).filter((n) => !o.only || n.includes(o.only))) {
  const counts = [];
  for (const n of [0, 1]) {
    await page.evaluate(([x, i]) => window.renders.show(x, i), [name, n]);
    await page.clock.runFor(1000);
    const { total, by } = await page.evaluate(() => window.renders.count());
    const each = await page.evaluate((x) => window.renders.each(x), name);
    counts.push(+((total - (await page.evaluate(() => window.renders.around))) / each).toFixed(1));
    if (o.by) console.log(' ', Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / each).toFixed(1)}`).join(', '));
  }
  await page.evaluate(() => window.renders.clear());
  await page.clock.runFor(1000);
  measured[name] = counts;
  const budget = budgets.renders[name] || [Infinity, Infinity];
  const over = counts.some((c, i) => c > budget[i]);
  if (over) failed++;
  console.log(`${name.padEnd(26)}${String(counts[0]).padStart(9)}${String(counts[1]).padStart(11)}   ${budget.join(' / ')}${over ? '  ✗ over budget' : ''}`);
}
await browser.close();
if (o.write) { budgets.renders = { ...budgets.renders, ...measured }; fs.writeFileSync(file, `${JSON.stringify(budgets, null, 2)}\n`); }
process.exit(failed ? 1 : 0);
