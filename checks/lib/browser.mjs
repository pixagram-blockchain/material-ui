// Opens blank pages in Chromium, WebKit (Safari's engine) or Firefox, cut off from the network.
import * as playwright from 'playwright';
import fs from 'node:fs';

export const ENGINES = ['chromium', 'webkit', 'firefox'];

const HTML = '<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body></body><script src="/page.js"></script></html>';
// One grey pixel, for every picture a demo asks for. Addresses with "broken" in them stay broken.
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR42mNoAAAAggCB2kUIOwAAAABJRU5ErkJggg==', 'base64');

// Keys scroll at once instead of gliding: a glide runs on the browser's clock, not on ours.
const LAUNCH = {
  chromium: { args: ['--disable-smooth-scrolling'] },
  firefox: { firefoxUserPrefs: { 'general.smoothScroll': false } },
  webkit: {},
};

export async function launch(engine) {
  const browser = await playwright[engine].launch(LAUNCH[engine]);
  return {
    engine,
    browser,
    /** A page with `bundle` loaded, a fixed viewport, a fixed random sequence and, unless told otherwise, a clock that only moves on request. */
    async open(bundle, { viewport = { width: 1280, height: 900 }, scale = 1, clock = true, touch = false, onError = () => {} } = {}) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: scale, hasTouch: touch, locale: 'en-US', timezoneId: 'UTC' });
      const page = await context.newPage();
      page.on('pageerror', (e) => onError(e.message));
      await page.addInitScript(() => {
        let seed = 42;
        Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        // Pictures arrive when the browser likes, also those that are loaded ahead with new Image().
        const pending = new Set();
        const NativeImage = window.Image;
        window.Image = function Image(...size) {
          const image = new NativeImage(...size);
          pending.add(image);
          ['load', 'error'].forEach((type) => image.addEventListener(type, () => pending.delete(image)));
          return image;
        };
        window.picturesPending = () => [...pending].some((i) => i.src) || [...document.images].some((i) => !i.complete);
      });
      if (clock) await page.clock.install({ time: new Date('2026-01-15T12:00:00Z') });
      await page.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.pathname === '/page.js') return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(bundle) });
        if (route.request().isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: HTML });
        if (route.request().resourceType() === 'image' && !/broken/.test(url.href)) return route.fulfill({ contentType: 'image/png', body: PIXEL });
        return route.abort();
      });
      await page.goto('http://checks.test/');
      if (clock) await page.clock.pauseAt(new Date('2026-01-15T12:10:00Z'));
      return page;
    },
    close: () => browser.close(),
  };
}

/** Command line: --engine chromium,webkit --only tabs,tooltips --library fork … */
export function options(defaults = {}) {
  const o = { ...defaults };
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith('--')) (o._ = o._ || []).push(args[i]);
    else if (i + 1 < args.length && !args[i + 1].startsWith('--')) o[args[i].slice(2)] = args[++i];
    else o[args[i].slice(2)] = true;
  }
  o.engines = String(o.engine || ENGINES.join(',')) === 'all' ? ENGINES : String(o.engine || ENGINES.join(',')).split(',');
  return o;
}
