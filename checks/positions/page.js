// Runs inside the browser: places the same popper next to the same anchor twice, with popper.js and with ours.
import PopperJs from 'popper.js';
import Positioner from 'virtual:positioner';

let seed = 1;
const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const between = (a, b) => a + random() * (b - a);
const pick = (...list) => list[Math.floor(random() * list.length)];
const chance = (p) => random() < p;
/** Whole pixels most of the time, fractions often enough. */
const length = (a, b) => { const n = between(a, b); return chance(0.6) ? Math.round(n) : chance(0.5) ? Math.round(n * 2) / 2 : Math.round(n * 100) / 100; };
const css = (element, style) => Object.assign(element.style, style);
const add = (parent, style, tag = 'div') => { const e = document.createElement(tag); css(e, style); parent.appendChild(e); return e; };

const PLACEMENTS = ['top-start', 'top', 'top-end', 'right-start', 'right', 'right-end', 'bottom-start', 'bottom', 'bottom-end', 'left-start', 'left', 'left-end'];

// Where the popper lives. In the app it is always the body.
//
// popper.js makes two mistakes that ours does not: it forgets the border of the element it is placed in, and how far
// that element is scrolled, when it looks for the edges of the window. In those homes ours is compared with a popper in
// the body instead: next to the same anchor, both have to end up at the same place in the window.
const COMPARED_WITH_BODY = ['bordered', 'scroller'];
const HOMES = {
  body: () => document.body,
  relative: (page) => add(page, { position: 'relative', margin: `${length(0, 60)}px ${length(0, 80)}px`, width: `${length(300, 900)}px`, height: `${length(300, 900)}px`, padding: chance(0.5) ? '12px' : 0 }),
  dialog: (page) => add(page, { position: 'fixed', left: `${length(0, 300)}px`, top: `${length(0, 200)}px`, width: `${length(300, 700)}px`, height: `${length(300, 600)}px` }),
  moved: (page) => add(page, { transform: `translate(${Math.round(between(0, 100))}px, ${Math.round(between(0, 100))}px)`, width: '700px', height: '700px' }),
  bordered: (page) => add(page, { position: 'relative', margin: `${length(0, 60)}px`, width: '700px', height: '600px', border: `${pick(1, 2, 5)}px solid` }),
  scroller: (page) => { const e = add(page, { position: 'relative', overflow: 'auto', width: '600px', height: '500px' }); add(e, { width: '1500px', height: '1500px' }); e.scrollTop = between(0, 900); e.scrollLeft = between(0, 800); return e; },
};

// Without this, Chromium and Firefox move the page a little when something is added above the fold.
document.documentElement.style.overflowAnchor = 'none';

function scene(home) {
  document.body.textContent = '';
  css(document.body, { margin: chance(0.8) ? 0 : '8px' });
  const page = add(document.body, { position: 'relative', width: chance(0.7) ? 'auto' : '2200px', height: `${pick(300, 900, 2600)}px` });
  const container = HOMES[home](page);
  window.scrollTo(between(0, 900), chance(0.5) ? 0 : between(0, 1700));

  let around = container === document.body ? page : container;
  if (container === document.body && chance(0.3)) {
    // An anchor that is itself inside something that scrolls.
    around = add(page, { position: pick('static', 'relative'), overflow: 'auto', width: `${length(200, 800)}px`, height: `${length(200, 600)}px`, marginLeft: `${length(0, 200)}px`, border: chance(0.3) ? '1px solid' : 0 });
    add(around, { width: '1200px', height: '1200px' });
    around.scrollTop = between(0, 600);
    around.scrollLeft = between(0, 400);
  }
  const inWindow = container === document.body && around === page;
  const anchor = add(around, {
    position: 'absolute',
    left: `${length(-60, 1300) + (inWindow ? window.scrollX : 0)}px`,
    top: `${length(-60, 900) + (inWindow ? window.scrollY : 0)}px`,
    width: `${length(1, chance(0.8) ? 200 : 1500)}px`,
    height: `${length(1, chance(0.8) ? 80 : 1000)}px`,
    border: chance(0.3) ? `${pick(1, 1.5, 3)}px solid` : 0,
    boxSizing: pick('border-box', 'content-box'),
  }, 'button');
  const margins = chance(0.15) ? { marginTop: `${length(0, 24)}px`, marginLeft: `${length(0, 24)}px`, marginBottom: `${length(0, 24)}px` } : {};
  const popper = add(container, { position: 'fixed', top: 0, left: 0, border: chance(0.2) ? '1px solid' : 0, ...margins });
  add(popper, { width: `${length(8, chance(0.85) ? 320 : 1600)}px`, height: `${length(8, chance(0.85) ? 200 : 1100)}px` });
  const arrow = add(popper, { position: 'absolute', width: `${length(4, 20)}px`, height: `${length(4, 20)}px`, margin: chance(0.3) ? '4px' : 0 }, 'span');
  return { container, anchor, popper, arrow };
}

function choices({ arrow, container }) {
  // What Material-UI's Popper passes on by itself, and what the app and the demos ask for.
  const modifiers = { preventOverflow: { boundariesElement: pick('window', 'window', 'viewport', 'scrollParent') } };
  if (chance(0.5)) modifiers.arrow = { enabled: true, element: arrow };
  if (chance(0.4)) modifiers.offset = { offset: pick(10, '0, 12', '-6, 4', '50%, 3', '20%p + 5, 1vh', '10 - 25%r, -8px', '2vw,-1', '7.5') };
  // Not in the list: flipping at the edges of the page. popper.js measures the page with the old position of the popper
  // in it there, so its answer depends on where the popper was before.
  if (chance(0.2)) modifiers.flip = pick({ enabled: false }, { padding: 40 }, { boundariesElement: container }, { behavior: ['bottom', 'left', 'top', 'right'] }, { behavior: ['left', 'bottom', 'top'] }, { flipVariations: true }, { flipVariations: true, flipVariationsByContent: true });
  if (chance(0.1)) modifiers.preventOverflow = pick({ enabled: false }, { escapeWithReference: true, boundariesElement: 'viewport' }, { padding: 0, boundariesElement: 'window' }, { padding: { left: 30, top: 10 }, boundariesElement: 'viewport' }, { boundariesElement: container }, { priority: ['top', 'right'], boundariesElement: 'viewport' });
  if (chance(0.05)) modifiers.keepTogether = { enabled: false };
  if (chance(0.05)) modifiers.hide = { enabled: false };
  if (chance(0.05)) modifiers.shift = { enabled: false };
  if (chance(0.1)) modifiers.mine = { enabled: true, order: 840, fn(data) { data.offsets.popper.top += 3; data.styles.maxWidth = `${Math.round(data.offsets.reference.width)}px`; return data; } };
  return { placement: pick(...PLACEMENTS), positionFixed: container === document.body && chance(0.05), modifiers };
}

/** Both do their work in a microtask. */
const tick = async () => { for (let i = 0; i < 5; i++) await null; };
const sorted = (style) => (style || '').split(';').map((d) => d.trim()).filter(Boolean).sort().join('; ');
const state = ({ popper, arrow }) => `${sorted(popper.getAttribute('style'))} | ${popper.getAttribute('x-placement')} | ${popper.getAttribute('x-out-of-boundaries')} | ${sorted(arrow.getAttribute('style'))}`;

/** Style, placement and arrow after every step: created, placed, scrolled, removed. */
async function follow(Class, it, options, moves) {
  const seen = [];
  const places = [];
  const look = () => { seen.push(state(it)); const r = it.popper.getBoundingClientRect(); places.push([r.left, r.top]); };
  const before = [it.popper, it.arrow].map((e) => e.getAttribute('style'));
  const scroll = [window.scrollX, window.scrollY];
  // No listeners here: they would add updates at moments of the browser's choosing.
  const instance = new Class(it.anchor, it.popper, { ...options, eventsEnabled: false, onCreate: (d) => seen.push(`created ${d.placement}`), onUpdate: (d) => seen.push(`updated ${d.placement}`) });
  look();
  await tick();
  look();
  window.scrollTo(...moves);
  instance.update();
  await tick();
  look();
  instance.destroy();
  look();
  [it.popper, it.arrow].forEach((e, i) => e.setAttribute('style', before[i]));
  it.popper.removeAttribute('x-out-of-boundaries');
  window.scrollTo(...scroll);
  return { seen, places };
}

window.positions = {
  /** One case; answers with what differs. */
  async compare(home, n) {
    seed = 1 + n * 7919;
    for (let i = 0; i < 5; i++) random();
    const it = scene(home);
    const options = choices(it);
    // Scrolled further, but not into the part of the page that is only there because the popper sticks out of it.
    const { scrollWidth, clientWidth, scrollHeight, clientHeight } = document.documentElement;
    const moves = [Math.min(scrollWidth - clientWidth, Math.max(0, window.scrollX + between(-300, 300))), Math.min(scrollHeight - clientHeight, Math.max(0, window.scrollY + between(-300, 300)))];
    const told = JSON.stringify(options, (k, v) => (v instanceof Element ? v.nodeName : v));
    const ours = await follow(Positioner, it, options, moves);
    if (COMPARED_WITH_BODY.includes(home)) {
      // Boundaries other than the window are not the same thing seen from the body.
      if (/scrollParent|DIV|"window"/.test(told)) return null;
      document.body.appendChild(it.popper);
      const inBody = await follow(Positioner, it, options, moves);
      const step = ours.places.slice(0, 3).findIndex((p, i) => i > 0 && p.some((v, k) => Math.abs(v - inBody.places[i][k]) > 1));
      return step < 0 ? null : { n, step, told, expected: `in the body ${inBody.places[step]} ${inBody.seen[step]}`, found: `in its container ${ours.places[step]} ${ours.seen[step]}` };
    }
    const theirs = await follow(PopperJs, it, options, moves);
    const step = theirs.seen.findIndex((x, i) => x !== ours.seen[i]);
    return step < 0 ? null : { n, step, told, expected: theirs.seen[step], found: ours.seen[step] };
  },
  async many(home, from, count) {
    const different = [];
    for (let n = from; n < from + count; n++) { const d = await window.positions.compare(home, n); if (d) different.push(d); }
    return different;
  },
  homes: Object.keys(HOMES),
};
