// Vendor prefixes, decided the way css-vendor 2.0.8 decides them for JSS, for the two families of engines there are
// left: Gecko (-moz-) and everything that descends from WebKit (-webkit-).
//
// Properties are looked up on a style object, once each. Values are tried on an element, as css-vendor does, except
// the ones that cannot gain a prefix whatever the browser: see `plain`.

let active; // false without a window: on the server nothing is prefixed
let style; // properties are looked up on this one
let probe; // values are tried on this one
let js = ''; // 'Moz' or 'Webkit'
let css = ''; // '-moz-' or '-webkit-'
let apple = false;
let touch = false;
let longhands;
const properties = new Map();
const values = new Map();

function start() {
  active = typeof window !== 'undefined';
  if (!active || typeof document !== 'object' || document.nodeType !== 9) {
    return;
  }
  style = document.createElement('p').style;
  probe = document.createElement('p').style;
  // Gecko first: it also answers to WebkitTransform.
  if ('MozTransform' in style) {
    js = 'Moz';
    css = '-moz-';
  } else if ('WebkitTransform' in style) {
    js = 'Webkit';
    css = '-webkit-';
    apple = '-apple-trailing-word' in style;
  }
  touch = 'ontouchstart' in document.documentElement;
}

const camelize = (name) =>
  name.replace(/[-\s]+(.)?/g, (match, letter) => (letter ? letter.toUpperCase() : ''));
const pascalize = (name) => camelize(`-${name}`);

/** The longhand properties the browser lists in a computed style. css-vendor takes these as they are. */
function isListed(prop) {
  if (!longhands) {
    longhands = new Set();
    const computed = window.getComputedStyle(document.documentElement, '');
    for (let i = 0; i < computed.length; i += 1) {
      longhands.add(computed[i]);
    }
  }
  return longhands.has(prop);
}

function findProperty(prop) {
  // These carry their prefix even where the browser no longer needs it.
  switch (prop) {
    case 'appearance':
      return css + prop;
    case 'color-adjust':
      return js === 'Webkit' ? `${css}print-${prop}` : prop;
    case 'text-orientation':
      return apple && !touch ? css + prop : prop;
    case 'transform':
    case 'transition':
      return prop in style ? prop : css + prop;
    case 'writing-mode':
      return js === 'Webkit' ? css + prop : prop;
    case 'user-select':
      return js === 'Moz' || apple ? css + prop : prop;
    default:
  }
  if (/^mask/.test(prop)) {
    return js === 'Webkit' && !('maskImage' in style) && 'WebkitMaskImage' in style
      ? css + prop
      : prop;
  }
  // Older names for column breaks and for logical margins, paddings and borders, where the browser does not list
  // the current one.
  const isBreak = /^break-/.test(prop);
  const isLogical = /^(border|margin|padding)-inline/.test(prop);
  if (isBreak || isLogical) {
    if (isListed(prop)) {
      return prop;
    }
    if (isBreak) {
      if (js === 'Webkit' && `WebkitColumn${pascalize(prop)}` in style) {
        return `${css}column-${prop}`;
      }
      if (js === 'Moz' && `page${pascalize(prop)}` in style) {
        return `page-${prop}`;
      }
    } else {
      if (js === 'Moz') {
        return prop;
      }
      const physical = prop.replace('-inline', '');
      if (js + pascalize(physical) in style) {
        return css + physical;
      }
    }
  }
  if (camelize(prop) in style || prop[0] === '-') {
    return prop;
  }
  const pascal = pascalize(prop);
  if (js + pascal in style) {
    return css + prop;
  }
  if (js !== 'Webkit' && `Webkit${pascal}` in style) {
    return `-webkit-${prop}`;
  }
  // Unknown to this browser.
  return prop.substring(0, 11) === 'scroll-snap' || prop === 'overscroll-behavior' ? prop : false;
}

/** The name this browser knows the property by, or false when it does not know it. */
function property(prop) {
  let found = properties.get(prop);
  if (found === undefined) {
    found = style ? findProperty(prop) : prop;
    properties.set(prop, found);
  }
  return found;
}

const TRANSITIONS = {
  transition: 1,
  'transition-property': 1,
  '-webkit-transition': 1,
  '-webkit-transition-property': 1,
};

// The property names in the value of a transition: the first word, and the first word after each ", ".
function transitionName(match, first, next) {
  if (first === 'var' || first === 'all') {
    return first;
  }
  if (next === 'all') {
    return ', all';
  }
  return (first ? property(first) : `, ${property(next)}`) || first || next;
}

// Values that start like this have no prefixed form in any engine: colours, var(), url() and the transform
// functions. Whether the browser takes them or not, they stay as they are, so it is not asked.
const plain = /^(?:#|(?:rgba?|hsla?|var|url|translate(?:[XYZ]|3d)?|scale(?:[XYZ]|3d)?|rotate(?:[XYZ]|3d)?|skew[XY]?|matrix(?:3d)?|perspective)\()/;

/** The value as this browser takes it for `prop`, prefixed if it must be; false when it takes neither. */
function value(prop, text) {
  if (typeof text !== 'string' || !probe || prop === 'content') {
    return text;
  }
  // What starts with a number is left alone. A letter is no number; for the rest parseInt decides, as it does in
  // css-vendor.
  const first = text.charCodeAt(0);
  // eslint-disable-next-line no-restricted-globals
  if (!((first > 96 && first < 123) || (first > 64 && first < 91)) && !isNaN(parseInt(text, 10))) {
    return text;
  }
  let known = values.get(prop);
  if (known === undefined) {
    known = new Map();
    values.set(prop, known);
  }
  let found = known.get(text);
  if (found !== undefined) {
    return found;
  }
  if (TRANSITIONS[prop]) {
    found = text.replace(/(^\s*[\w-]+)|, (\s*[\w-]+)(?![^()]*\))/g, transitionName);
  } else if (plain.test(text) && prop !== 'animation' && prop !== 'animation-name') {
    // The two animation properties are left out because of `$name` references, which are filled in afterwards,
    // and only where the browser took the value.
    found = text;
  } else {
    found = text;
    probe[prop] = text;
    if (probe[prop] === '') {
      found = css + text;
      probe[prop] = found;
      if (probe[prop] === '') {
        found = false;
      }
    }
    if (found !== false) {
      probe[prop] = '';
    }
  }
  known.set(text, found);
  return found;
}

/** `@keyframes`, as JSS writes it: with the prefix, which every browser still reads. */
const keyframes = (at) => (at[1] === '-' ? at : `@${css}keyframes${at.substr(10)}`);

/** The prefixer for this environment, or null where JSS runs without one. */
export default function prefixer() {
  if (active === undefined) {
    start();
  }
  return active ? { property, value, keyframes } : null;
}
