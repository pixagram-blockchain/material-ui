// Style sheets in the document: one <style> element per sheet, in the order of the sheets' `index`, as JSS kept them.
import compile from './compile';

let browser;
let nonce;

/** Whether there is a document to put sheets into. On a server there is none. */
export function inBrowser() {
  if (browser === undefined) {
    browser = typeof window === 'object' && typeof document === 'object' && document.nodeType === 9;
    if (browser) {
      // A nonce for a content security policy, where the page names one.
      const meta = document.querySelector('meta[property="csp-nonce"]');
      nonce = meta ? meta.getAttribute('content') : null;
    }
  }
  return browser;
}

// The sheets that are in the document, by index. Among equals, the one that came later comes later.
const placed = [];

function after(index) {
  let low = 0;
  let high = placed.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (placed[middle].options.index > index) {
      high = middle;
    } else {
      low = middle + 1;
    }
  }
  return low;
}

/** Where sheets go that have no neighbour yet: `<StylesProvider injectFirst>` and a `jss` prop name such a place. */
const insertionPointOf = (options) =>
  options.jss && options.jss.options ? options.jss.options.insertionPoint : undefined;

function place(sheet) {
  const { element } = sheet;
  const point = sheet.insertionPoint;
  const position = after(sheet.options.index);
  // Before the next sheet with a higher index, or else behind the last sheet there is.
  let neighbour;
  let behind = false;
  for (let i = position; i < placed.length && !neighbour; i += 1) {
    if (placed[i].insertionPoint === point) {
      neighbour = placed[i];
    }
  }
  for (let i = placed.length - 1; i >= 0 && !neighbour; i -= 1) {
    if (placed[i].insertionPoint === point) {
      neighbour = placed[i];
      behind = true;
    }
  }
  placed.splice(position, 0, sheet);
  if (neighbour) {
    if (neighbour.element.parentNode) {
      neighbour.element.parentNode.insertBefore(
        element,
        behind ? neighbour.element.nextSibling : neighbour.element,
      );
      return;
    }
  } else if (point && typeof point === 'string') {
    // The first sheet at a comment in <head> with this text.
    const nodes = document.head.childNodes;
    for (let i = 0; i < nodes.length; i += 1) {
      if (nodes[i].nodeType === 8 && nodes[i].nodeValue.trim() === point) {
        nodes[i].parentNode.insertBefore(element, nodes[i].nextSibling);
        return;
      }
    }
    if (process.env.NODE_ENV !== 'production') {
      console.warn(`Material-UI: The insertion point "${point}" was not found.`);
    }
  }
  if (point && typeof point.nodeType === 'number') {
    if (point.parentNode) {
      point.parentNode.insertBefore(element, point.nextSibling);
    } else if (process.env.NODE_ENV !== 'production') {
      console.warn('Material-UI: The insertion point is not in the document.');
    }
    return;
  }
  document.head.appendChild(element);
}

function createElement(options) {
  const element = document.createElement('style');
  element.setAttribute('data-jss', '');
  if (options.media) {
    element.setAttribute('media', options.media);
  }
  if (options.meta) {
    element.setAttribute('data-meta', options.meta);
  }
  if (nonce) {
    element.setAttribute('nonce', nonce);
  }
  return element;
}

/**
 * Gives the rules of a sheet that depends on props to the document one by one, as JSS did: a rule that the browser
 * does not understand is then left out by itself, whatever is wrong with it.
 */
function insertAll(sheet, texts) {
  const css = sheet.element.sheet;
  if (!css) {
    // No style sheet object, as before the element is in a document: the text has to do.
    sheet.element.textContent = `\n${texts.join('\n')}\n`;
    return;
  }
  for (let i = css.cssRules.length - 1; i >= 0; i -= 1) {
    css.deleteRule(i);
  }
  for (let i = 0; i < texts.length; i += 1) {
    try {
      css.insertRule(texts[i], css.cssRules.length);
    } catch (error) {
      // Not for this browser.
    }
  }
}

/** Puts a sheet into the document. On a server it only counts as being there. */
export function attach(sheet) {
  if (sheet.attached) {
    return sheet;
  }
  if (inBrowser()) {
    sheet.insertionPoint = insertionPointOf(sheet.options);
    sheet.element = createElement(sheet.options);
    if (sheet.link) {
      // The rules of a sheet that depends on props may be empty, and are there all the same.
      place(sheet);
      sheet.written = sheet.texts().join('\n');
      insertAll(sheet, sheet.texts());
    } else {
      sheet.element.textContent = `\n${sheet.toString()}\n`;
      place(sheet);
    }
  }
  sheet.attached = true;
  return sheet;
}

export function detach(sheet) {
  if (!sheet.attached) {
    return;
  }
  sheet.attached = false;
  if (sheet.element) {
    const at = placed.indexOf(sheet);
    if (at !== -1) {
      placed.splice(at, 1);
    }
    if (sheet.element.parentNode) {
      sheet.element.parentNode.removeChild(sheet.element);
    }
    sheet.element = null;
  }
}

/**
 * For a sheet that is in the document and that nothing will print again: lets go of its rules, and with them of the
 * styles they were made from. What stays is small: the class names, and the text for a sheet that may leave the
 * document and come back (`again`).
 */
export function forgetRules(sheet, again) {
  const css = again ? sheet.toString() : '';
  sheet.rules = null;
  sheet.toString = () => css;
}

/** The sheet for `styles`, not yet in the document. `options` are those of ./compile. */
export function createSheet(styles, options) {
  const sheet = compile(styles, options);
  sheet.attached = false;
  sheet.element = null;
  return sheet;
}

/**
 * A sheet that takes rules as they come: the classes that styles which depend on props share. A rule that the
 * browser does not understand is left out.
 */
export function createOpenSheet(options) {
  const texts = [];
  const sheet = {
    options,
    classes: {},
    link: true,
    attached: false,
    element: null,
    texts: () => texts,
    toString: () => texts.join('\n'),
    insert(rules) {
      for (let i = 0; i < rules.length; i += 1) {
        texts.push(rules[i]);
        const css = sheet.element && sheet.element.sheet;
        if (css) {
          try {
            css.insertRule(rules[i], css.cssRules.length);
          } catch (error) {
            // Not for this browser.
          }
        }
      }
    },
  };
  return sheet;
}

/** Writes the rules of a sheet that depends on props again, after they have changed. */
export function rewrite(sheet) {
  if (sheet.element) {
    const texts = sheet.texts();
    const written = texts.join('\n');
    if (sheet.written !== written) {
      sheet.written = written;
      insertAll(sheet, texts);
    }
  }
}

/**
 * Collects sheets, by index, to print them: what ServerStyleSheets needs. JSS's own SheetsRegistry does the same and
 * can take its place.
 */
export class SheetsRegistry {
  constructor() {
    this.registry = [];
  }

  get index() {
    return this.registry.length === 0 ? 0 : this.registry[this.registry.length - 1].options.index;
  }

  add(sheet) {
    const { registry } = this;
    const { index } = sheet.options;
    if (registry.indexOf(sheet) !== -1) {
      return;
    }
    if (registry.length === 0 || index >= this.index) {
      registry.push(sheet);
      return;
    }
    for (let i = 0; i < registry.length; i += 1) {
      if (registry[i].options.index > index) {
        registry.splice(i, 0, sheet);
        return;
      }
    }
  }

  reset() {
    this.registry = [];
  }

  remove(sheet) {
    const index = this.registry.indexOf(sheet);
    if (index !== -1) {
      this.registry.splice(index, 1);
    }
  }

  toString({ attached, ...options } = {}) {
    let css = '';
    for (let i = 0; i < this.registry.length; i += 1) {
      const sheet = this.registry[i];
      if (attached == null || sheet.attached === attached) {
        if (css) {
          css += '\n';
        }
        css += sheet.toString(options);
      }
    }
    return css;
  }
}
