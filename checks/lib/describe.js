// Runs inside the browser. Describes everything a visitor could see or use on the page, in a form that can be compared.

// Generated names carry counters and random numbers. Which number comes first says nothing about the result.
const pattern = (s) => s.replace(/\bjss\d+\b/g, 'jss#').replace(/\b((?:makeStyles|(?:ForwardRef|WithStyles|\w+)\([\w()]*\)|[A-Z]\w*)-(?:keyframes-[\w-]+?|\w+))-\d+\b/g, '$1-#').replace(/\bmui-((?:tooltip|p|rating)-)?\d+/g, 'mui-$1#');

// A pattern cannot tell every counter: inside a second ThemeProvider the classes of Material-UI's own components get
// one too, and "MuiGrid-spacing-xs-1-193" then looks like a name that ends in a number of its own. The style sheets
// can: a sheet whose names all end in a number has them from a counter. Those names are kept here, with what to
// read in their place.
const counted = new Map();

function learnNames() {
  for (const style of document.querySelectorAll('style[data-meta]')) {
    const start = `${style.getAttribute('data-meta')}-`;
    const names = new Set();
    const read = (group) => {
      for (const rule of group.cssRules) {
        if (rule.type === 7) names.add(rule.name);
        else if (rule.selectorText) for (const [, name] of rule.selectorText.replace(/\\(.)/g, '$1').matchAll(/\.([^\s.:,>+~[\])]+(?:\([^\s]*\))?[^\s.:,>+~[\])]*)/g)) names.add(name);
        else if (rule.cssRules) read(rule);
      }
    };
    read(style.sheet);
    const own = [...names].filter((name) => name.startsWith(start));
    if (own.length && own.every((name) => /-\d+$/.test(name))) for (const name of own) counted.set(name, name.replace(/\d+$/, '#'));
  }
}

const words = /[A-Za-z][\w()]*(?:-\w+)+/g;
export const normal = (s) => pattern(counted.size ? s.replace(/\\([()])/g, '$1').replace(words, (word) => counted.get(word) || word) : s);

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
  padding-top padding-right padding-bottom padding-left
  transition-property transition-duration transition-delay transition-timing-function animation-name animation-duration`.split(/\s+/);

function styleText(e, pseudo, every) {
  const c = getComputedStyle(e, pseudo);
  const names = every ? [...c].sort() : LIVELY; // Chromium lists custom properties in no particular order
  let s = '';
  // Asked for an `auto` margin, Chromium answers now with its size, now with 0. Positions and rules cover margins.
  for (let i = 0; i < names.length; i++) if (!names[i].startsWith('margin')) s += `${names[i]}:${c.getPropertyValue(names[i])};`;
  return s;
}

function styles(e, every) {
  let s = styleText(e, null, every);
  for (const p of ['::before', '::after']) if (getComputedStyle(e, p).content !== 'none') s += p + styleText(e, p, every);
  return normal(s);
}

/** The order in which a script sets inline styles does not matter, only what they add up to. */
const valueOf = ({ name, value }) => (name === 'style' ? value.split(/;\s*(?![^(]*\))/).filter(Boolean).sort().join('; ') : value);

function describe(e) {
  const attributes = [...e.attributes].map((a) => `${a.name}="${normal(valueOf(a))}"`).sort().join(' ');
  const text = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join('|');
  const state = 'value' in e && e.nodeName !== 'LI' ? ` value=${JSON.stringify(e.value)} checked=${e.checked} indeterminate=${e.indeterminate}` : '';
  return `<${e.nodeName.toLowerCase()} ${attributes}>${text}${state}${e === document.activeElement ? ' FOCUSED' : ''}`;
}

// As if every element were pointed at, focused and pressed: those rules count too.
const calm = (selector) => selector.replace(/::[\w-]+(\([^)]*\))?|:(hover|active|focus(-within|-visible)?|visited|before|after)\b/g, '');

/**
 * For every element, the style sheets that have something to say about it, in the order in which they win. Sheets that
 * never meet on one element may trade places; two that do must not.
 */
function cascade(list) {
  const rules = [];
  const isValid = (selector) => { try { document.body.matches(selector); return true; } catch (e) { return false; } };
  const read = (sheet, group) => [...group.cssRules].forEach((rule) => {
    if (rule.selectorText && isValid(calm(rule.selectorText))) rules.push([sheet, calm(rule.selectorText)]);
    if (rule.media || rule.conditionText) read(sheet, rule);
  });
  [...document.querySelectorAll('style')].forEach((style, i) => read(`${i} ${style.getAttribute('data-meta')}`, style.sheet));
  return list.map((e) => [...new Set(rules.filter(([, selector]) => e.matches(selector)).map(([sheet]) => sheet))].map((sheet) => sheet.replace(/^\d+ /, '')).join(' < '));
}

/**
 * Every rule of every style sheet, with whether it has anything to say right now: a rule for elements, whether one of
 * them is on the page; an animation, whether an element runs it. A rule that has not is a rule that changes nothing,
 * which is what a style sheet has to be that stays on the page after the components that used it.
 */
function rules(list) {
  const running = new Set();
  for (const e of list) for (const p of [null, '::before', '::after']) for (const name of getComputedStyle(e, p).animationName.split(/,\s*/)) running.add(name);
  const live = (rule) => {
    if (rule.selectorText) { try { return document.querySelector(calm(rule.selectorText)) !== null; } catch (e) { return true; } }
    if (rule.type === 7) return running.has(rule.name);
    if (rule.cssRules) return [...rule.cssRules].some(live);
    return true;
  };
  const all = [];
  for (const style of document.querySelectorAll('style')) for (const rule of style.sheet.cssRules) all.push({ rule: `${style.getAttribute('data-meta')} ${normal(rule.cssText)}`, live: live(rule) });
  return all;
}

/** Elements, their positions and sizes, their computed styles (as hashes) and the style sheets on the page. */
export function snapshot(every) {
  finishAnimations();
  learnNames();
  const list = elements();
  return {
    cascade: every ? cascade(list) : [],
    html: list.map(describe),
    box: list.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((n) => +n.toFixed(2)).join(' '); }),
    css: list.map((e) => hash(styles(e, every))),
    body: describe(document.body),
    rules: rules(list),
  };
}

/** The style of one element in full, for the report when hashes differ. */
export const styleOf = (i, every) => styles(elements()[i], every).split(';');
