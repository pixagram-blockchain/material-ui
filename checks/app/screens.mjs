// Real screens of pixagram.com, with real data, before and after.
//
//   node app/screens.mjs record  --build .out/app/npm      visits every screen once and keeps the network's answers
//   node app/screens.mjs compare --npm .out/app/npm --fork .out/app/fork --app <checkout> [--only feed,login] [--visits 5]
//   node app/screens.mjs why     --npm .out/app/npm --fork .out/app/fork --only terms [--visits 3] [--show 5]
//                                what kind of difference a screen has, and on which elements
//   --wait 20000                 milliseconds a screen is given to load (9000); its texts are waited for beyond that
//
// The recordings stay on the machine that made them (.out/screens): they are other people's posts and pictures.
//
// The app is not the same from one visit to the next (a rotating tagline, work done when idle, ping times). So both
// builds are visited until one visit of each is identical, at most --visits times; if that never happens, the closest
// pair is reported.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import * as esbuild from 'esbuild';
import * as playwright from 'playwright';
import { checks, out } from '../lib/bundle.mjs';
import { difference } from '../lib/compare.mjs';
import { options } from '../lib/browser.mjs';
import { appSource } from '../lib/app.mjs';

const DESK = { width: 1280, height: 900 };
const PHONE = { width: 390, height: 844 };
const SCREENS = [
  ['home', '/', DESK], ['feed', '/trending', DESK], ['feed on a phone', '/trending', PHONE], ['log-in', '/trending+login', DESK],
  ['sign-up', '/trending+signup', DESK], ['settings', '/trending+settings', DESK], ['portals', '/trending+portals', DESK],
  ['terms', '/trending+info-terms', DESK], ['questions', '/trending+info-faq', DESK], ['governance, votes', '/trending+governance-viability-vote', DESK],
  ['governance, metrics', '/trending+governance-metrics', DESK], ['profile', '/@primerz', DESK], ['wallet', '/@primerz/posts/wallet', DESK],
];

// What moves by itself: the motto over the feed changes every few seconds; the settings show a turning globe with labels
// and how fast each server answers right now.
const STILL = () => {
  document.querySelectorAll('span[style*="opacity 700ms"]').forEach((e) => { e.textContent = '#'; });
  document.querySelectorAll('div[style*="translate(-50%, -100%)"]').forEach((e) => e.remove());
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) if (/^\s*\d+\s?ms\s*$/.test(texts.currentNode.data)) texts.currentNode.data = '# ms';
};

const o = options({ visits: 6, engine: 'chromium', wait: 9000 });
const [command] = o._ || [];
const app = appSource(o.app);
const store = path.join(out, 'screens');
const screens = SCREENS.filter(([name]) => !o.only || String(o.only).split(',').some((w) => name.includes(w)));
fs.mkdirSync(store, { recursive: true });

const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
/** Serves a build like the app's host does: /client/… from the build, pages from its index.html, the rest from the app's folder. */
function serve(build) {
  const server = http.createServer((request, response) => {
    const url = decodeURIComponent(request.url.split('?')[0]);
    const file = url.startsWith('/client/') ? path.join(build, url.slice(8)) : !path.extname(url) ? path.join(build, 'index.html') : path.join(app, url);
    if (/service-worker|pwa\.js/.test(url) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); return response.end(); }
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp', 'cross-origin-resource-policy': 'same-origin' });
    return response.end(fs.readFileSync(file));
  });
  return new Promise((resolve) => { server.listen(0, () => resolve({ address: `http://localhost:${server.address().port}`, close: () => server.close() })); });
}


/** Requests are recognised by method, address and body, without the counters and times in them. */
function keyOf(request) {
  let body = request.postData() || '';
  try { const strip = (x) => { if (x && typeof x === 'object') delete x.id; return x; }; const j = JSON.parse(body); body = JSON.stringify(Array.isArray(j) ? j.map(strip) : strip(j)); } catch (e) { /* not JSON */ }
  return `${request.method()} ${request.url().replace(/([?&])(_|t|ts|cb|v)=\d{10,}/g, '$1$2=0')} ${body}`;
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/**
 * The app measures how long each of its API nodes takes to answer a HEAD request, three times, and talks to the
 * fastest. Which one that is must not depend on the moment: a visit that picks another node asks for the feed where
 * no answer was recorded. So the nodes are made to answer in the order of their names, each one 20 ms slower than the
 * one before it, whatever the network did. `answer` gets the real answer, or the recorded one.
 */
function inOrderOfNames() {
  const rounds = new Map(); // node → how long each of its answers took, as promises
  return async (host, answer) => {
    const start = Date.now();
    if (!rounds.has(host)) rounds.set(host, []);
    const round = rounds.get(host).length;
    let took;
    rounds.get(host).push(new Promise((resolve) => { took = resolve; }));
    try {
      const result = await answer();
      // The nodes are asked at the same moment: a little later all of them are known, and so is the one before this.
      if (round === 0) await sleep(40);
      const before = [...rounds.keys()].filter((name) => name < host).sort().pop();
      if (before) {
        // A node that stopped answering is asked no further: it is waited for, but not for long.
        for (let i = 0; i < 15 && rounds.get(before).length <= round; i++) await sleep(20);
        const earlier = rounds.get(before)[round];
        const least = earlier ? (await Promise.race([earlier, sleep(1500).then(() => 0)])) + 20 : 0;
        if (least > Date.now() - start) await sleep(least - (Date.now() - start));
      }
      return result;
    } finally {
      took(Date.now() - start);
    }
  };
}

function keep(answers) {
  const paced = inOrderOfNames();
  return async (route) => {
    try {
      const fetched = () => route.fetch({ timeout: 15000 });
      const response = await (route.request().method() === 'HEAD' ? paced(new URL(route.request().url()).host, fetched) : fetched());
      const headers = { ...response.headers(), 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' };
      delete headers['content-encoding'];
      delete headers['content-length'];
      answers[keyOf(route.request())] = { status: response.status(), headers, body: (await response.body()).toString('base64') };
      await route.fulfill({ response });
    } catch (e) { await route.abort().catch(() => {}); }
  };
}

function replay(answers) {
  const paced = inOrderOfNames();
  // The API nodes hold the same chain: what one of them answered to a question is the answer of any of them. It is
  // only needed when the app turns to another node than it did when the screens were recorded.
  const ofAnyNode = new Map();
  for (const [key, kept] of Object.entries(answers)) {
    const question = key.match(/^POST \S+ (.*"jsonrpc".*)$/s);
    if (question && kept.status === 200 && !ofAnyNode.has(question[1])) ofAnyNode.set(question[1], kept);
  }
  return async (route) => {
    const request = route.request();
    const key = keyOf(request);
    let kept = answers[key];
    if (request.method() === 'POST' && (!kept || kept.status !== 200)) kept = ofAnyNode.get(key.slice(key.indexOf(' ', 5) + 1)) || kept;
    if (!kept) {
      // A question that was not asked when the screens were recorded: the next page of a feed, mostly. A node that
      // does not answer at all is one the app gives up on, to ask the next node the same, and again; a node that says
      // it has no answer is a node that is there, and the app leaves it at that.
      let question = null;
      try { question = request.method() === 'POST' ? JSON.parse(request.postData() || 'null') : null; } catch (e) { /* not JSON */ }
      const none = (one) => ({ jsonrpc: '2.0', id: one && one.id, error: { code: -32603, message: 'Not recorded' } });
      if (question && (Array.isArray(question) || question.jsonrpc)) {
        return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' }, body: JSON.stringify(Array.isArray(question) ? question.map(none) : none(question)) });
      }
      return route.abort();
    }
    if (request.method() === 'HEAD') await paced(new URL(request.url()).host, async () => kept);
    let body = Buffer.from(kept.body, 'base64');
    try { // JSON-RPC answers carry the number of the question
      const question = JSON.parse(route.request().postData() || 'null');
      const answer = JSON.parse(body.toString());
      if (Array.isArray(question)) answer.forEach((x, i) => { if (question[i]) x.id = question[i].id; }); else if (question && question.id !== undefined) answer.id = question.id;
      body = Buffer.from(JSON.stringify(answer));
    } catch (e) { /* not JSON */ }
    return route.fulfill({ status: kept.status, headers: kept.headers, body });
  };
}

async function visit(browser, address, [, url, viewport], time, answer) {
  const phone = viewport.width < 500;
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block', hasTouch: phone, isMobile: phone && browser.browserType().name() !== 'firefox' });
  const page = await context.newPage();
  // The same "random" number every time. A sequence, however well seeded, hands its numbers out in the order they are
  // asked for, and that order is not the same in two builds: the app draws some when a module is read (the seed of
  // what the feed discovers, for one), and which module is read first depends on how the bundle was cut into chunks.
  await page.addInitScript(() => { Math.random = () => 0.5; });
  if (time) await page.clock.setFixedTime(new Date(time));
  await page.route((u) => u.hostname !== 'localhost', answer);
  await page.goto(address + url);
  await page.waitForTimeout(+o.wait);
  // The app's texts arrive in a file of their own, and until then every label is empty. The buttons of the navigation
  // tell: their titles are texts. A slow machine is given the time it needs for that, and no more. One title is
  // enough: a part of the app that was drawn just before the texts came, and started to listen for them just after,
  // keeps its empty labels (useLanguage in the app's utils/text.js), so some buttons may never get theirs. Whether
  // that happens is decided by the moment, which is why a screen is visited until two visits are the same.
  await page.waitForFunction(() => !document.querySelector('[data-tour][title]') || document.querySelector('[data-tour][title]:not([title=""])'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(300);
  for (let i = 0; i < 3; i++) { // the introduction shown to new visitors
    const skip = page.getByText('Skip', { exact: true });
    if ((await skip.count()) && (await skip.first().isVisible().catch(() => false))) { await skip.first().click().catch(() => {}); await page.waitForTimeout(1200); }
  }
  return page;
}

const recording = ([name]) => path.join(store, `${name.replace(/\W+/g, '-')}.json`);
const browser = await playwright[o.engine].launch();
let failed = 0;

if (command === 'record') {
  const { address, close } = await serve(path.resolve(o.build));
  for (const screen of screens) {
    const answers = {};
    const page = await visit(browser, address, screen, null, keep(answers));
    fs.writeFileSync(recording(screen), JSON.stringify({ time: Date.now(), answers }));
    console.log(`${screen[0].padEnd(20)} ${Object.keys(answers).length} answers kept`);
    await page.context().close();
  }
  close();
} else if (command === 'compare') {
  const describe = (await esbuild.build({ entryPoints: [path.join(checks, 'lib/describe.js')], bundle: true, write: false, format: 'iife', globalName: 'look', target: 'es2019' })).outputFiles[0].text;
  const servers = await Promise.all([o.npm, o.fork].map((d) => serve(path.resolve(d))));
  const look = async (server, screen) => {
    const { time, answers } = JSON.parse(fs.readFileSync(recording(screen)));
    const page = await visit(browser, server.address, screen, time, replay(answers));
    await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' });
    await page.waitForTimeout(400);
    await page.evaluate(STILL);
    const seen = await page.evaluate((code) => new Function(`${code}; return look;`)().snapshot(true), describe);
    await page.context().close();
    return seen;
  };
  for (const screen of screens) {
    const visits = [[], []];
    let found = null;
    let best = null;
    for (let n = 0; n < +o.visits && !found; n++) {
      const pair = await Promise.all(servers.map((server) => look(server, screen)));
      pair.forEach((seen, side) => visits[side].push(seen));
      for (const a of visits[0]) {
        for (const b of visits[1]) {
          if (found || (a !== pair[0] && b !== pair[1])) continue; // compared before
          const count = a.html.length === b.html.length ? a.html.filter((x, i) => x !== b.html[i] || a.css[i] !== b.css[i] || a.box[i] !== b.box[i] || a.cascade[i] !== b.cascade[i]).length : Infinity;
          if (count === 0) found = a.html.length;
          else if (!best || count < best.count) best = { count, text: await difference(a, b), of: a.html.length };
        }
      }
    }
    if (!found) failed++;
    console.log(found ? `${screen[0].padEnd(20)} the same: ${found} elements, visit ${visits[1].length}` : `✗ ${screen[0]}: never identical in ${o.visits} visits each; closest pair: ${best.count === Infinity ? 'another number of elements' : `${best.count} of ${best.of} elements differ`}\n  ${best.text}`);
  }
  servers.forEach((s) => s.close());
} else if (command === 'why') {
  const describe = (await esbuild.build({ entryPoints: [path.join(checks, 'lib/describe.js')], bundle: true, write: false, format: 'iife', globalName: 'look', target: 'es2019' })).outputFiles[0].text;
  const servers = await Promise.all([o.npm, o.fork].map((d) => serve(path.resolve(d))));
  const short = (text) => (text.length > 150 ? `${text.slice(0, 150)}…` : text);
  for (const screen of screens) {
    const { time, answers } = JSON.parse(fs.readFileSync(recording(screen)));
    const visits = [[], []];
    for (let n = 0; n < Math.min(+o.visits, 3); n++) {
      for (const side of [0, 1]) {
        const page = await visit(browser, servers[side].address, screen, time, replay(answers));
        await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' });
        await page.waitForTimeout(400);
        await page.evaluate(STILL);
        const seen = await page.evaluate((code) => { window.look = new Function(`${code}; return look;`)(); return window.look.snapshot(true); }, describe);
        visits[side].push({ page, seen });
      }
    }
    // The pages stay open: the full style of an element is asked for where the hashes differ.
    let best;
    for (const a of visits[0]) {
      for (const b of visits[1]) {
        const kinds = { html: [], box: [], css: [], cascade: [] };
        const sameCount = a.seen.html.length === b.seen.html.length;
        if (sameCount) for (let i = 0; i < a.seen.html.length; i++) for (const kind of Object.keys(kinds)) if (a.seen[kind][i] !== b.seen[kind][i]) kinds[kind].push(i);
        const count = sameCount ? new Set(Object.values(kinds).flat()).size : Infinity;
        if (!best || count < best.count) best = { a, b, kinds, count };
      }
    }
    const { a, b, kinds } = best;
    console.log(`${screen[0]}: ${a.seen.html.length} / ${b.seen.html.length} elements; in the closest of ${visits[0].length * visits[1].length} pairs of visits ${best.count === Infinity ? 'their number differs' : `${best.count} differ`}`);
    if (best.count === Infinity) {
      // Where the two pages part, and what each has from there.
      failed++;
      const at = a.seen.html.findIndex((x, i) => x !== b.seen.html[i]);
      console.log(`  the same up to element ${at}; from there`);
      for (const [side, seen] of [['npm ', a.seen], ['fork', b.seen]]) for (const line of seen.html.slice(at, at + +(o.show || 5))) console.log(`      ${side}  ${short(line)}`);
      // What one page has more of than the other, by what the elements are.
      const tally = (seen) => seen.html.reduce((n, line) => { const key = (line.match(/^<\w+(?: [^>]*?class="([^"]*)")?/) || [line]).join(' ').slice(0, 90); n.set(key, (n.get(key) || 0) + 1); return n; }, new Map());
      const [x, y] = [tally(a.seen), tally(b.seen)];
      const more = [...new Set([...x.keys(), ...y.keys()])].map((key) => [key, (y.get(key) || 0) - (x.get(key) || 0)]).filter(([, n]) => n).sort((p, q) => Math.abs(q[1]) - Math.abs(p[1]));
      for (const [key, n] of more.slice(0, 12)) console.log(`      ${n > 0 ? `fork has ${n} more` : `npm has ${-n} more`}  ${short(key)}`);
    } else if (best.count > 0) {
      failed++;
      console.log(`  attributes or text ${kinds.html.length}, position or size ${kinds.box.length}, computed style ${kinds.css.length}, order of the style sheets ${kinds.cascade.length}`);
      for (const i of kinds.html.slice(0, +(o.show || 5))) console.log(`  attributes or text\n      npm   ${short(a.seen.html[i])}\n      fork  ${short(b.seen.html[i])}`);
      for (const i of kinds.box.filter((k) => !kinds.html.includes(k)).slice(0, +(o.show || 5))) console.log(`  position or size of ${short(a.seen.html[i])}\n      npm   ${a.seen.box[i]}\n      fork  ${b.seen.box[i]}`);
      for (const i of kinds.css.slice(0, +(o.show || 5))) {
        const [x, y] = await Promise.all([a, b].map((side) => side.page.evaluate((k) => window.look.styleOf(k, true), i)));
        const only = (l, m) => l.filter((v) => !m.includes(v)).slice(0, 8).join('; ');
        console.log(`  computed style of ${short(a.seen.html[i])}\n      npm   ${only(x, y)}\n      fork  ${only(y, x)}`);
      }
      for (const i of kinds.cascade.slice(0, +(o.show || 5))) console.log(`  order of the style sheets for ${short(a.seen.html[i])}\n      npm   ${a.seen.cascade[i]}\n      fork  ${b.seen.cascade[i]}`);
    }
    for (const side of visits) for (const { page } of side) await page.context().close();
  }
  servers.forEach((s) => s.close());
} else {
  console.log('node app/screens.mjs record|compare|why, see the top of this file');
  failed = 1;
}
await browser.close();
process.exit(failed ? 1 : 0);
