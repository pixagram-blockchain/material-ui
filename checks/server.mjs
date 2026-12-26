// Rendering on a server, where there is no document: `ServerStyleSheets`, and without it.
//
// A page with every kind of style is rendered to a string by Preact, a number of times as a server answers requests:
// with one theme for all of them, with a theme for each, without a ThemeProvider and without ServerStyleSheets. Every
// element must get the same rules from the fork as from the original packages. The numbers in class names are not
// compared: where components share a class the fork counts fewer of them. The CSS must be the same at every request,
// and nothing may be written to the console that the original does not write, in development code either. Nor may
// the fork keep more memory from one request to the next than the original does, also when the requests follow each
// other without a pause, as the pages of a site that is generated do.
//
//   node server.mjs [--requests 40] [--mode development,production]
import path from 'node:path';
import v8 from 'node:v8';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';
import { checks, forkAliases, installFork, out } from './lib/bundle.mjs';
import { options } from './lib/browser.mjs';

const o = options({ requests: 40, mode: 'development,production' });
installFork();

v8.setFlagsFromString('--expose-gc');
const collect = vm.runInNewContext('gc');

async function load(library, mode) {
  const outfile = path.join(out, `server.${library}.${mode}.mjs`);
  await esbuild.build({
    entryPoints: [path.join(checks, 'server/page.js')],
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    mainFields: ['module', 'main'],
    absWorkingDir: checks,
    nodePaths: [path.join(checks, '.stage/node_modules'), path.join(checks, 'node_modules')],
    loader: { '.js': 'jsx' },
    define: { 'process.env.NODE_ENV': JSON.stringify(mode) },
    alias: { react: 'preact/compat', 'react-dom': 'preact/compat', ...(library === 'fork' ? forkAliases : {}) },
    logLevel: 'error',
  });
  return import(`${pathToFileURL(outfile).href}?${Date.now()}`);
}

/** KB of memory that stay behind for each request, over 300 of them in a row. */
function kept(page, way) {
  page.run(50, [way]); // what is made once has been made
  collect();
  const before = process.memoryUsage().heapUsed;
  page.run(300, [way]);
  collect();
  return (process.memoryUsage().heapUsed - before) / 300 / 1024;
}

/** The rules of a style sheet's text, each on one line. */
function rulesOf(css) {
  const rules = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        rules.push(css.slice(start, i + 1).replace(/\s+/g, ' ').trim());
        start = i + 1;
      }
    }
  }
  if (css.slice(start).trim()) throw new Error(`not a rule: ${css.slice(start).trim().slice(0, 200)}`);
  return rules;
}

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Names that a class name generator has counted: jss12, makeStyles-root-12, MuiButton-root-12, and keyframes alike.
const numbered = /(?<![\w-])(jss|[A-Za-z][\w()]*-[\w-]*?-)\d+(?![\w-])/g;
const unnumbered = (text) => text.replace(numbered, '$1#');

/** Every element with its class names, and with the rules that each of them gets. */
function elements({ html, css }) {
  const rules = rulesOf(css);
  return [...html.matchAll(/<([\w-]+)((?:[^>"]|"[^"]*")*)>/g)].map((tag) => {
    const names = (tag[2].match(/ class="([^"]*)"/) || ['', ''])[1].split(' ').filter(Boolean);
    const got = [];
    for (const name of names) {
      const own = new RegExp(`\\.${escaped(name)}(?![\\w-])`, 'g');
      for (const rule of rules) if (rule.search(own) !== -1) got.push(unnumbered(rule.replace(own, '.&')));
    }
    return { names, text: `<${tag[1]} class="${names.map(unnumbered).join(' ')}"> ${got.join(' ')}` };
  });
}

function difference(a, b) {
  const one = elements(a);
  const other = elements(b);
  if (one.length !== other.length) return `${one.length} elements from the original, ${other.length} from the fork`;
  for (let i = 0; i < one.length; i += 1) {
    // A name without a number has to be the same name, with one only the same but for the number.
    const names = one[i].names.length === other[i].names.length && one[i].names.every((name, j) => name === other[i].names[j] || (name !== unnumbered(name) && unnumbered(name) === unnumbered(other[i].names[j])));
    if (!names || one[i].text !== other[i].text) {
      let at = 0;
      while (one[i].text[at] === other[i].text[at]) at += 1;
      const from = Math.max(0, at - 80);
      return `element ${i + 1} of ${one.length}, <${one[i].text.slice(1, 70)}…\n      original  …${one[i].text.slice(from, at + 160)}\n      fork      …${other[i].text.slice(from, at + 160)}`;
    }
  }
  return null;
}

let failed = 0;
for (const mode of o.mode.split(',')) {
  const pages = { npm: await load('npm', mode), fork: await load('fork', mode) };
  const npm = pages.npm.run(+o.requests);
  const fork = pages.fork.run(+o.requests);
  if (fork.document !== 'undefined' || fork.window !== 'undefined') throw new Error('this is meant to run where there is no document');
  console.log(`${mode} code, ${o.requests} requests each way`);
  for (const way of Object.keys(npm.ways)) {
    const a = npm.ways[way];
    const b = fork.ways[way];
    const problems = [];
    for (const which of ['first', 'last', 'other']) {
      const d = difference(a[which], b[which]);
      if (d) problems.push(`the ${which === 'other' ? 'one with other props' : `${which} request`}: ${d}`);
    }
    if (!b.steady && a.steady) problems.push('the CSS is not the same at every request');
    // Memory is measured to the kilobyte and means little below a few of them: 20 KB a request is a leak.
    const memory = [kept(pages.npm, way), kept(pages.fork, way)];
    if (memory[1] > Math.max(memory[0], 0) + 20) problems.push(`${memory[1].toFixed(0)} KB of memory stay behind for each request, ${memory[0].toFixed(0)} KB with the original`);
    failed += problems.length;
    console.log(`  ${problems.length ? '✗' : '✓'} ${way.padEnd(28)} ${elements(b.first).length} elements, ${rulesOf(a.first.css).length} rules from the original and ${rulesOf(b.first.css).length} from the fork; ${a.each.toFixed(1)} ms and ${b.each.toFixed(1)} ms a request; ${memory.map((kb) => Math.max(0, kb).toFixed(0)).join(' KB and ')} KB kept`);
    for (const problem of problems) console.log(`    ${problem}`);
  }
  const news = fork.said.filter((line) => !npm.said.includes(line));
  failed += news.length;
  for (const line of news) console.log(`  ✗ the fork writes to the console: ${line.split('\n')[0]}`);
}
process.exit(failed ? 1 : 0);
