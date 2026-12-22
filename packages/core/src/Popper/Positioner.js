/**
 * Places an element next to another one: on the side that is asked for, on the opposite side if there is no room, and
 * inside the window or whatever else its boundary is.
 *
 * It takes the options of Popper.js 1.16.1 (https://popper.js.org/docs/v1/) and gives the same positions:
 * checks/positions.mjs compares the two in Chromium, WebKit and Firefox. The modifiers follow the original (MIT license,
 * Copyright © 2016 Federico Zivolo and contributors). The measuring is new: everything is measured once per update, from
 * the corner that `top: 0; left: 0` stands for.
 *
 * Not supported: `auto` placements, the `inner` modifier, and the `x`, `y` and `gpuAcceleration` options of
 * `computeStyle`.
 */

const { floor, max, min, round } = Math;

// An axis: where it starts, where it ends, what its size is called.
const X = ['left', 'right', 'width'];
const Y = ['top', 'bottom', 'height'];
const baseOf = (placement) => placement.split('-')[0];
const isStart = (side) => side === 'left' || side === 'top';
const isPage = (node) => !node || /^(BODY|HTML|#document)$/.test(node.nodeName);
/** Above and below its anchor a popper can still move along X, beside it along Y. */
const axes = (base) => (base === 'top' || base === 'bottom' ? [X, Y] : [Y, X]);
const withEdges = (box) => ({ ...box, right: box.left + box.width, bottom: box.top + box.height });
const sum = (style, ...names) => names.reduce((total, name) => total + parseFloat(style[name]), 0);

/** The closest element around `node` that scrolls, or nothing if that is the page. */
function scrollerOf(node) {
  while (!isPage(node)) {
    // A shadow root has no style.
    const { overflowX, overflowY } = node.nodeType === 1 ? getComputedStyle(node) : {};
    if (/auto|scroll|overlay/.test(overflowX + overflowY)) return node;
    node = node.parentNode || node.host;
  }
  return null;
}

/** Position and size in the window, without scrollbars. */
function boxOf(element) {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  const box = { left, top, width: right - left, height: bottom - top };
  const extraWidth = element.offsetWidth - (element.clientWidth || box.width);
  const extraHeight = element.offsetHeight - (element.clientHeight || box.height);
  if (extraWidth || extraHeight) {
    const style = getComputedStyle(element);
    box.width -= extraWidth - sum(style, 'borderLeftWidth', 'borderRightWidth');
    box.height -= extraHeight - sum(style, 'borderTopWidth', 'borderBottomWidth');
  }
  return box;
}

function outerSizeOf(element) {
  const style = getComputedStyle(element);
  return {
    width: element.offsetWidth + sum(style, 'marginLeft', 'marginRight'),
    height: element.offsetHeight + sum(style, 'marginTop', 'marginBottom'),
  };
}

function setStyles(element, styles) {
  Object.keys(styles).forEach((name) => {
    const value = styles[name];
    element.style[name] =
      typeof value === 'number' && /^(width|height|top|right|bottom|left)$/.test(name)
        ? `${value}px`
        : value;
  });
}

const modifiers = {
  /** "-start" and "-end" line the popper up with one end of its anchor. */
  shift: {
    order: 100,
    fn(data) {
      const { placement, offsets } = data;
      const { popper, reference } = offsets;
      const [[start, , length]] = axes(baseOf(placement));
      if (/-/.test(placement))
        popper[start] = /start/.test(placement)
          ? reference[start]
          : reference[start] + reference[length] - popper[length];
    },
  },

  /** "10", "0, 8", "50%p + 4, -1vh": first along the anchor, then away from it. */
  offset: {
    order: 200,
    offset: 0,
    fn({ placement, offsets }, { offset }) {
      const base = baseOf(placement);
      const [[start, , length], [side, , thickness]] = axes(base);
      let second;
      `${offset}`.replace(/([-+,\s]*)(\d*\.?\d+)([a-z%]*)/g, (match, before, number, unit, at) => {
        second = second || (at && !/^\s*[-+]/.test(before));
        const whole = /%/.test(unit)
          ? offsets[unit === '%p' ? 'popper' : 'reference'][second ? thickness : length]
          : { vw: window.innerWidth, vh: window.innerHeight }[unit] || 100;
        const distance = ((/-/.test(before) ? -number : +number) * whole) / 100;
        offsets.popper[second ? side : start] += second && isStart(base) ? -distance : distance;
      });
    },
  },

  /** Keeps the popper inside its boundaries. */
  preventOverflow: {
    order: 300,
    priority: ['left', 'right', 'top', 'bottom'],
    padding: 5,
    boundariesElement: 'scrollParent',
    fn({ offsets: { popper }, limitsOf }, options) {
      const limits = limitsOf(options);
      options.boundaries = limits;
      if (options.escapeWithReference) return;
      options.priority.forEach((side) => {
        if (isStart(side)) {
          popper[side] = max(popper[side], limits[side]);
        } else if (popper[side] > limits[side]) {
          const [start, , length] = side === 'right' ? X : Y;
          popper[start] = min(popper[start], limits[side] - popper[length]);
        }
      });
    },
  },

  /** Boundaries or not, the popper stays in touch with its anchor. */
  keepTogether: {
    order: 400,
    fn({ placement, offsets: { popper, reference } }) {
      const [[start, end, length]] = axes(baseOf(placement));
      if (popper[end] < floor(reference[start]))
        popper[start] = floor(reference[start]) - popper[length];
      if (popper[start] > floor(reference[end])) popper[start] = floor(reference[end]);
    },
  },

  arrow: {
    order: 500,
    element: '[x-arrow]',
    fn(data, { element }) {
      const { instance, placement, offsets } = data;
      const { popper, reference } = offsets;
      const arrow = element && element.nodeType ? element : instance.popper.querySelector(element);
      if (
        !arrow ||
        !instance.popper.contains(arrow) ||
        !instance.options.modifiers.keepTogether.enabled
      )
        return;
      const [[start, end, length], [other]] = axes(baseOf(placement));
      const size = outerSizeOf(arrow)[length];
      popper[start] -= max(0, popper[start] - (reference[end] - size));
      popper[start] += max(0, reference[start] + size - popper[end]);
      const name = start === 'top' ? 'Top' : 'Left';
      const place =
        reference[start] +
        reference[length] / 2 -
        size / 2 -
        popper[start] -
        sum(getComputedStyle(instance.popper), `margin${name}`, `border${name}Width`);
      data.arrowElement = arrow;
      offsets.arrow = { [start]: round(max(min(popper[length] - size, place), 0)), [other]: '' };
    },
  },

  /** Changes sides when there is not enough room. */
  flip: {
    order: 600,
    behavior: 'flip',
    padding: 5,
    boundariesElement: 'viewport',
    fn(data, options) {
      if (data.flipped && data.placement === data.originalPlacement) return;
      const limits = data.limitsOf(options);
      const { behavior } = options;
      let [side, variation] = data.placement.split('-');
      const order = Array.isArray(behavior)
        ? behavior
        : [side, { left: 'right', right: 'left', bottom: 'top', top: 'bottom' }[side]];
      order.forEach((step, index) => {
        if (side !== step || order.length === index + 1) return;
        const { popper, reference } = data.offsets;
        side = baseOf(data.placement);
        const [[start, end], [near, far]] = axes(side);
        const isOver = (edge) =>
          isStart(edge)
            ? floor(popper[edge]) < floor(limits[edge])
            : floor(popper[edge]) > floor(limits[edge]);
        const touching = floor(popper[side === near ? far : near]);
        const change =
          isOver(side) ||
          (isStart(side) ? touching > floor(reference[side]) : touching < floor(reference[side]));
        const [first, last] = variation === 'end' ? [end, start] : [start, end];
        const swap =
          variation &&
          ((options.flipVariations && isOver(first)) ||
            (options.flipVariationsByContent && isOver(last)));
        if (!change && !swap) return;
        data.flipped = true;
        if (change) side = order[index + 1];
        if (swap) variation = variation === 'end' ? 'start' : 'end';
        data.placement = variation ? `${side}-${variation}` : side;
        data.instance.run(data, 'flip');
      });
    },
  },

  /** Marks the popper when its anchor has left the boundaries. */
  hide: {
    order: 800,
    fn({ attributes, instance, offsets: { reference } }) {
      const { enabled, boundaries } = instance.options.modifiers.preventOverflow;
      if (enabled) {
        const hidden =
          reference.bottom < boundaries.top ||
          reference.left > boundaries.right ||
          reference.top > boundaries.bottom ||
          reference.right < boundaries.left;
        attributes['x-out-of-boundaries'] = hidden ? '' : false;
      }
    },
  },

  computeStyle: {
    order: 850,
    fn(data) {
      const { placement, offsets } = data;
      const { popper, reference, arrow } = offsets;
      let { left, top } = popper;
      // Whole pixels keep text sharp. An odd width centred on an even one has half a pixel to give away.
      if (window.devicePixelRatio < 2 || !/Firefox/i.test(navigator.userAgent)) {
        const [a, b] = [reference, popper].map((box) => round(box.width) % 2);
        const centred = !/-/.test(placement);
        left =
          centred && a !== b && !/left|right/.test(placement)
            ? floor(left)
            : round(a && b && centred ? left - 1 : left);
        top = round(top);
      }
      data.styles = {
        position: popper.position,
        transform: `translate3d(${left}px, ${top}px, 0)`,
        top: 0,
        left: 0,
        willChange: 'transform',
        ...data.styles,
      };
      data.attributes = { 'x-placement': placement, ...data.attributes };
      data.arrowStyles = { ...arrow, ...data.arrowStyles };
    },
  },

  applyStyle: {
    order: 900,
    fn({ instance: { popper }, attributes, styles, arrowElement, arrowStyles }) {
      setStyles(popper, styles);
      Object.keys(attributes).forEach((name) =>
        attributes[name] === false
          ? popper.removeAttribute(name)
          : popper.setAttribute(name, attributes[name]),
      );
      if (arrowElement) setStyles(arrowElement, arrowStyles);
    },
  },
};

const noop = () => {};

export default class Positioner {
  constructor(reference, popper, options = {}) {
    const all = {};
    this.modifiers = Object.keys({ ...modifiers, ...options.modifiers })
      .map(
        (name) =>
          (all[name] = {
            name,
            enabled: name in modifiers,
            ...modifiers[name],
            ...(options.modifiers || {})[name],
          }),
      )
      .sort((a, b) => a.order - b.order);
    this.reference = reference;
    this.popper = popper;
    this.options = {
      placement: 'bottom',
      eventsEnabled: true,
      onCreate: noop,
      onUpdate: noop,
      ...options,
      modifiers: all,
    };
    this.state = { listening: [] };

    // However often it is asked for, one update per tick.
    let asked;
    this.update = () => {
      asked =
        asked ||
        Promise.resolve().then(() => {
          asked = null;
          this.place();
        });
    };
    this.scheduleUpdate = () => requestAnimationFrame(this.update);

    popper.setAttribute('x-placement', this.options.placement);
    popper.style.position = this.options.positionFixed ? 'fixed' : 'absolute';
    this.update();
    if (this.options.eventsEnabled) this.enableEventListeners();
  }

  place() {
    const { popper, reference, state } = this;
    const { onCreate, onUpdate, placement, positionFixed } = this.options;
    if (state.isDestroyed) return;
    const { body, documentElement: html } = popper.ownerDocument;
    const page = html.getBoundingClientRect();
    const parent = isPage(popper.offsetParent) ? null : popper.offsetParent;

    // The corner that `top: 0; left: 0` stands for.
    let corner = { left: 0, top: 0, scrollLeft: 0, scrollTop: 0, borderLeft: 0, borderTop: 0 };
    if (parent) {
      const { left, top } = parent.getBoundingClientRect();
      const { borderLeftWidth, borderTopWidth } = getComputedStyle(parent);
      corner = {
        left,
        top,
        scrollLeft: parent.scrollLeft,
        scrollTop: parent.scrollTop,
        borderLeft: parseFloat(borderLeftWidth),
        borderTop: parseFloat(borderTopWidth),
      };
    } else if (!positionFixed) {
      corner = { ...corner, left: page.left, top: page.top };
    }
    const within = (box) =>
      withEdges({
        ...box,
        left: box.left - corner.left - corner.borderLeft + corner.scrollLeft,
        top: box.top - corner.top - corner.borderTop + corner.scrollTop,
      });

    let pageSize;
    const limitsOf = ({ boundariesElement, padding }) => {
      let box;
      if (boundariesElement === 'viewport') {
        box = {
          left: 0,
          top: 0,
          width: max(html.clientWidth, window.innerWidth),
          height: max(html.clientHeight, window.innerHeight),
        };
      } else {
        const element =
          boundariesElement === 'scrollParent'
            ? scrollerOf(reference.parentNode)
            : boundariesElement;
        if (!element || element === 'window' || element === html) {
          if (!pageSize) {
            // The page has to be measured as if the popper were not there.
            const { style } = popper;
            const { left, top, transform } = style;
            const size = (name) =>
              max(
                body[`offset${name}`],
                body[`scroll${name}`],
                html[`client${name}`],
                html[`offset${name}`],
                html[`scroll${name}`],
              );
            Object.assign(style, { left: '', top: '', transform: '' });
            pageSize = { width: size('Width'), height: size('Height') };
            Object.assign(style, { left, top, transform });
          }
          box = { left: page.left, top: page.top, ...pageSize };
        } else {
          box = boxOf(element);
        }
      }
      const { left, top, right, bottom } = within(box);
      const room = (side) => (padding && padding[side]) || +padding || 0;
      return {
        left: left + room('left'),
        top: top + room('top'),
        right: right - room('right'),
        bottom: bottom - room('bottom'),
      };
    };

    const data = {
      instance: this,
      placement,
      originalPlacement: placement,
      positionFixed,
      limitsOf,
      size: { ...outerSizeOf(popper), position: positionFixed ? 'fixed' : 'absolute' },
      offsets: { reference: within(boxOf(reference)) },
      styles: {},
      attributes: {},
      arrowStyles: {},
    };
    this.run(data);
    const first = !state.isCreated;
    state.isCreated = true;
    (first ? onCreate : onUpdate)(data);
  }

  /** Centres the popper on the side it is placed at, then lets the modifiers move it. */
  run(data, until) {
    const { offsets, placement, size } = data;
    const { reference } = offsets;
    const base = baseOf(placement);
    const [[start, , length], [near, far, thickness]] = axes(base);
    offsets.popper = {
      ...size,
      [start]: reference[start] + reference[length] / 2 - size[length] / 2,
      [near]: base === near ? reference[near] - size[thickness] : reference[far],
    };
    this.modifiers.some((modifier) => {
      if (modifier.name === until) return true;
      if (modifier.enabled && modifier.fn) {
        offsets.popper = withEdges(offsets.popper);
        modifier.fn(data, modifier);
      }
      return false;
    });
  }

  enableEventListeners() {
    const { reference, state } = this;
    const listen = (target, event) => {
      target.addEventListener(event, this.scheduleUpdate, { passive: true });
      state.listening.push([target, event]);
    };
    if (state.listening.length) return;
    // An anchor in an iframe has a window of its own.
    const view = reference.ownerDocument ? reference.ownerDocument.defaultView : window;
    listen(view, 'resize');
    listen(view, 'scroll');
    for (let scroller = scrollerOf(reference); scroller; scroller = scrollerOf(scroller.parentNode))
      listen(scroller, 'scroll');
  }

  disableEventListeners() {
    this.state.listening.forEach(([target, event]) =>
      target.removeEventListener(event, this.scheduleUpdate),
    );
    this.state.listening = [];
  }

  destroy() {
    const { options, popper, state } = this;
    state.isDestroyed = true;
    popper.removeAttribute('x-placement');
    Object.assign(popper.style, { position: '', top: '', left: '', willChange: '', transform: '' });
    this.disableEventListeners();
    if (options.removeOnDestroy) popper.remove();
  }
}
