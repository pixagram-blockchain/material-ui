// Material-UI's built-in words follow the app's language, without a single style sheet being rebuilt.
//
//   node language.mjs
import path from 'node:path';
import { bundle, checks, installFork } from './lib/bundle.mjs';
import { launch } from './lib/browser.mjs';

installFork();
const browser = await launch('chromium');
const results = [];
for (const library of ['npm', 'fork']) {
  const { outfile } = await bundle({ page: path.join(checks, 'language/page.js'), library, name: 'language' });
  const page = await browser.open(outfile);
  const steps = [];
  for (const [language, late] of [['en', false], ['fr', false], ['fr', true], ['en', true]]) {
    await page.evaluate(([l, x]) => window.language.show(l, x), [language, late]);
    await page.clock.runFor(1000);
    steps.push({ language, words: await page.evaluate(() => window.language.words()), sheets: await page.evaluate(() => window.language.sheets()) });
  }
  results.push(steps);
}
await browser.close();
const [npm, fork] = results;
let failed = 0;
npm.forEach((step, i) => {
  const same = JSON.stringify(step.words) === JSON.stringify(fork[i].words);
  const rebuilt = fork[i].sheets > step.sheets;
  if (!same || rebuilt) failed++;
  console.log(`${step.language}  ${same ? 'same words' : '✗ different words'}: ${fork[i].words.join(', ')}${same ? '' : `\n    npm: ${step.words.join(', ')}`}${rebuilt ? `\n  ✗ ${fork[i].sheets} style sheets instead of ${step.sheets}` : ''}`);
});
if (!fork[1].words.includes('Fermer') || fork[1].words.includes('Close')) { failed++; console.log('✗ the words did not change with the language'); }
process.exit(failed ? 1 : 0);
