// Real screens of pixagram.com, with real data, before and after.
//
//   node app/screens.mjs record  --build .out/app/npm      visits every screen once and keeps the network's answers
//   node app/screens.mjs compare --npm .out/app/npm --fork .out/app/fork --app <checkout> [--only feed,login] [--visits 5]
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

const o = options({ visits: 6, engine: 'chromium' });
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

function keep(answers) {
  return async (route) => {
    try {
      const response = await route.fetch({ timeout: 15000 });
      const headers = { ...response.headers(), 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' };
      delete headers['content-encoding'];
      delete headers['content-length'];
      answers[keyOf(route.request())] = { status: response.status(), headers, body: (await response.body()).toString('base64') };
      await route.fulfill({ response });
    } catch (e) { await route.abort().catch(() => {}); }
  };
}

function replay(answers) {
  return async (route) => {
    const kept = answers[keyOf(route.request())];
    if (!kept) return route.abort();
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
  await page.addInitScript(() => { let seed = 42; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; });
  if (time) await page.clock.setFixedTime(new Date(time));
  await page.route((u) => u.hostname !== 'localhost', answer);
  await page.goto(address + url);
  await page.waitForTimeout(9000);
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
} else {
  console.log('node app/screens.mjs record|compare, see the top of this file');
  failed = 1;
}
await browser.close();
process.exit(failed ? 1 : 0);
