const { JSDOM } = require('jsdom');

// We can use jsdom-global at some point if maintaining these lists is a burden.
const whitelist = [
  // required for fake getComputedStyle
  'CSSStyleDeclaration',
  'Element',
  'Event',
  'Image',
  'HTMLElement',
  'HTMLInputElement',
  'Node',
  'Performance',
  'document',
];
const blacklist = ['sessionStorage', 'localStorage'];

function createDOM() {
  const dom = new JSDOM('', { pretendToBeVisual: true });
  global.window = dom.window;
  // Not yet supported: https://github.com/jsdom/jsdom/issues/2152
  class Touch {
    constructor(instance) {
      this.instance = instance;
    }

    get identifier() {
      return this.instance.identifier;
    }

    get pageX() {
      return this.instance.pageX;
    }

    get pageY() {
      return this.instance.pageY;
    }

    get clientX() {
      return this.instance.clientX;
    }

    get clientY() {
      return this.instance.clientY;
    }
  }
  global.window.Touch = Touch;

  Object.defineProperty(global, 'navigator', {
    configurable: true,
    writable: true,
    value: { userAgent: 'node.js' },
  });

  Object.keys(dom.window)
    .filter((key) => !blacklist.includes(key))
    .concat(whitelist)
    .forEach((key) => {
      const nodeHasItsOwn = /^(Event|EventTarget|CustomEvent|MessageEvent|Performance|performance)$/.test(key);
      if (typeof global[key] === 'undefined' || nodeHasItsOwn) {
        Object.defineProperty(global, key, {
          configurable: true,
          writable: true,
          value: dom.window[key],
        });
      }
    });
}

module.exports = createDOM;
