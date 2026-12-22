// Runs inside the browser. Describes everything a visitor could see or use on the page, in a form that can be compared.

// Generated names carry counters and random numbers. Which number comes first says nothing about the result.
export const normal = (s) => s.replace(/\bjss\d+\b/g, 'jss#').replace(/\bmui-((?:tooltip|p|rating)-)?\d+/g, 'mui-$1#');

function hash(s) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  return `${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`;
}

/** Transitions jump to their end, endless animations to their first frame. */
export function finishAnimations() {
  for (const a of document.getAnimations()) {
    const end = a.effect ? a.effect.getComputedTiming().endTime : 0;
    if (end === Infinity) { a.pause(); a.currentTime = 0; } else { try { a.finish(); } catch (e) { a.cancel(); } }
  }
}

const elements = () => [...document.body.querySelectorAll('*')].filter((e) => e.nodeName !== 'SCRIPT' && e.nodeName !== 'STYLE');

// What pointing, pressing and typing can change. Reading all 400-odd properties takes ten times longer, so that is
// done when something new is on the page.
const LIVELY = `color background-color background-image box-shadow opacity transform visibility display position cursor pointer-events
  outline-style outline-color outline-width outline-offset border-top-color border-right-color border-bottom-color border-left-color
  border-top-width border-right-width border-bottom-width border-left-width border-top-style border-bottom-style border-top-left-radius
  text-decoration-line text-overflow white-space font-size font-weight line-height letter-spacing fill stroke-dasharray stroke-dashoffset
  width height max-width max-height min-height top right bottom left z-index overflow-x overflow-y clip-path filter
  margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left
  transition-property transition-duration transition-delay transition-timing-function animation-name animation-duration`.split(/\s+/);

function styleText(e, pseudo, every) {
  const c = getComputedStyle(e, pseudo);
  const names = every ? c : LIVELY;
  let s = '';
  for (let i = 0; i < names.length; i++) s += `${names[i]}:${c.getPropertyValue(names[i])};`;
  return s;
}

function styles(e, every) {
  let s = styleText(e, null, every);
  for (const p of ['::before', '::after']) if (getComputedStyle(e, p).content !== 'none') s += p + styleText(e, p, every);
  return normal(s);
}

function describe(e) {
  const attributes = [...e.attributes].map((a) => `${a.name}="${normal(a.value)}"`).sort().join(' ');
  const text = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join('|');
  const state = 'value' in e && e.nodeName !== 'LI' ? ` value=${JSON.stringify(e.value)} checked=${e.checked} indeterminate=${e.indeterminate}` : '';
  return `<${e.nodeName.toLowerCase()} ${attributes}>${text}${state}${e === document.activeElement ? ' FOCUSED' : ''}`;
}

/** Elements, their positions and sizes, their computed styles (as hashes) and the style sheets on the page. */
export function snapshot(every) {
  finishAnimations();
  const list = elements();
  return {
    html: list.map(describe),
    box: list.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((n) => +n.toFixed(2)).join(' '); }),
    css: list.map((e) => hash(styles(e, every))),
    body: describe(document.body),
    sheets: [...document.querySelectorAll('style')].map((s) => `${s.getAttribute('data-meta')} ${normal([...s.sheet.cssRules].map((r) => r.cssText).join('\n'))}`),
  };
}

/** The style of one element in full, for the report when hashes differ. */
export const styleOf = (i, every) => styles(elements()[i], every).split(';');
