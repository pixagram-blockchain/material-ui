// The unit a bare number gets, per property: `padding: 8` is 8px, `transitionDuration: 200` is 200ms.
// The list is the one of jss-plugin-default-unit 10.10.
const PX =
  'background-position background-position-x background-position-y background-size border border-bottom ' +
  'border-bottom-left-radius border-bottom-right-radius border-bottom-width border-left border-left-width border-radius ' +
  'border-right border-right-width border-top border-top-left-radius border-top-right-radius border-top-width border-width ' +
  'border-block border-block-end border-block-end-width border-block-start border-block-start-width border-block-width ' +
  'border-inline border-inline-end border-inline-end-width border-inline-start border-inline-start-width border-inline-width ' +
  'border-start-start-radius border-start-end-radius border-end-start-radius border-end-end-radius margin margin-bottom ' +
  'margin-left margin-right margin-top margin-block margin-block-end margin-block-start margin-inline margin-inline-end ' +
  'margin-inline-start padding padding-bottom padding-left padding-right padding-top padding-block padding-block-end ' +
  'padding-block-start padding-inline padding-inline-end padding-inline-start mask-position-x mask-position-y mask-size ' +
  'height width min-height max-height min-width max-width bottom left top right inset inset-block inset-block-end ' +
  'inset-block-start inset-inline inset-inline-end inset-inline-start box-shadow text-shadow column-gap column-rule ' +
  'column-rule-width column-width font-size font-size-delta letter-spacing text-decoration-thickness text-indent ' +
  'text-stroke text-stroke-width word-spacing motion motion-offset outline outline-offset outline-width perspective ' +
  'vertical-align flex-basis shape-margin size gap grid grid-gap row-gap grid-row-gap grid-column-gap ' +
  'grid-template-rows grid-template-columns grid-auto-rows grid-auto-columns box-shadow-x box-shadow-y box-shadow-blur ' +
  'box-shadow-spread font-line-height text-shadow-x text-shadow-y text-shadow-blur';
const MS = 'animation-delay animation-duration transition-delay transition-duration';
const PERCENT =
  'perspective-origin-x perspective-origin-y transform-origin transform-origin-x transform-origin-y transform-origin-z';

const units = Object.create(null);
PX.split(' ').forEach((prop) => {
  units[prop] = 'px';
});
MS.split(' ').forEach((prop) => {
  units[prop] = 'ms';
});
PERCENT.split(' ').forEach((prop) => {
  units[prop] = '%';
});

// Where the browser has CSS Typed OM, JSS lets it write the number: Chromium keeps six significant digits, WebKit
// six decimals. Whole numbers below a million come out the same either way, so those are not sent through it.
let typed;

function withUnit(value, unit) {
  if (typed === undefined) {
    typed =
      typeof CSS === 'object' && CSS != null && 'number' in CSS
        ? { px: CSS.px, ms: CSS.ms, '%': CSS.percent }
        : null;
  }
  if (typed === null || (value % 1 === 0 && value > -1e6 && value < 1e6)) {
    return `${value}${unit}`;
  }
  return typed[unit](value).toString();
}

/**
 * Numbers become strings, with their unit; everything else is returned as it is. Arrays and objects are changed in
 * place: the caller hands in copies.
 */
export default function unit(prop, value) {
  if (value == null) {
    return value;
  }
  if (typeof value === 'number') {
    // eslint-disable-next-line no-restricted-globals
    if (isNaN(value)) {
      return value;
    }
    const known = units[prop];
    // 0 needs no unit where the unit is px; `transitionDuration: 0` stays 0ms.
    return known && !(value === 0 && known === 'px') ? withUnit(value, known) : value.toString();
  }
  if (typeof value === 'object') {
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i += 1) {
        value[i] = unit(prop, value[i]);
      }
    } else if (prop === 'fallbacks') {
      // eslint-disable-next-line guard-for-in
      for (const inner in value) {
        value[inner] = unit(inner, value[inner]);
      }
    } else {
      // eslint-disable-next-line guard-for-in
      for (const inner in value) {
        value[inner] = unit(`${prop}-${inner}`, value[inner]);
      }
    }
  }
  return value;
}
