// Style sheets at random: every piece of syntax that JSS, with the plugins Material-UI gave it, understands, put together
// in ways that sheets written by hand do not think of. The same seed always gives the same sheets.

export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PROPS = `color backgroundColor margin marginTop marginLeft padding paddingLeft paddingBottom width height minWidth maxHeight top left bottom right
  display position flex flexGrow flexShrink flexBasis flexDirection flexFlow flexWrap order alignItems alignContent alignSelf justifyContent
  fontSize fontWeight fontFamily font lineHeight letterSpacing border borderTop borderBottom borderWidth borderRadius borderTopLeftRadius
  borderColor borderStyle boxShadow textShadow opacity zIndex transform transformOrigin transition transitionDuration transitionDelay
  transitionProperty transitionTimingFunction animation animationName animationDuration animationDelay animationIterationCount userSelect
  appearance WebkitAppearance MozAppearance WebkitTapHighlightColor WebkitFontSmoothing MozOsxFontSmoothing msTransform WebkitTransform
  colorAdjust printColorAdjust mask maskImage maskSize maskPositionX WebkitMaskImage textOrientation writingMode breakInside breakAfter
  breakBefore pageBreakInside marginInlineStart marginInlineEnd paddingInlineStart paddingInlineEnd borderInlineStart borderInlineEnd
  borderInlineStartWidth borderInlineEndColor marginInline paddingInline borderInline marginBlockStart insetInlineStart inset backdropFilter
  WebkitBackdropFilter textSizeAdjust boxDecorationBreak hyphens tabSize lineClamp WebkitLineClamp WebkitBoxOrient scrollSnapType
  scrollSnapAlign overscrollBehavior overscrollBehaviorY scrollbarWidth scrollbarColor fontFeatureSettings willChange cursor pointerEvents
  overflow overflowX overflowWrap textOverflow whiteSpace wordBreak content gap rowGap columnGap gridGap gridTemplateColumns gridAutoRows
  gridArea gridColumn outline outlineOffset outlineWidth fill stroke strokeWidth objectFit filter clipPath touchAction imageRendering
  backgroundImage backgroundSize backgroundPosition backgroundPositionX backgroundClip WebkitBackgroundClip WebkitTextFillColor textFillColor
  textStroke textStrokeWidth perspective perspectiveOrigin perspectiveOriginX verticalAlign textIndent wordSpacing columnWidth columnRule
  columnRuleWidth columns size motion motionOffset float direction unicodeBidi textAlign textAlignLast textDecoration textDecorationThickness
  textTransform listStyle listStyleType counterReset quotes resize isolation mixBlendMode aspectRatio contain visibility boxSizing tableLayout
  shapeMargin fontSizeDelta textEmphasis initialLetter userDrag touchCallout overflowScrolling textSecurity fooBar foo unknownThing
  margin-top user-select -webkit-user-select -moz-user-select background-color -webkit-appearance --custom --customCamel --x-y -webkit-box-shadow
  border-inline-start break-inside mask-image`.split(/\s+/);

const STRINGS = `none|auto|inherit|initial|unset|revert|flex|inline-flex|block|inline-block|grid|contents|sticky|fixed|absolute|relative|red|#fff|#ff000080|
rgb(0, 0, 0)|rgba(0, 0, 0, 0.54)|rgba(0,0,0,.2)|hsl(120, 50%, 50%)|hsla(0,0%,0%,.5)|transparent|currentColor|8px|1em|100%|50vh|0 2px 4px rgba(0,0,0,.2)|
1px solid #ccc|2px dashed|solid|calc(100% - 16px)|calc(1px + 2px)|linear-gradient(45deg, #FE6B8B 30%, #FF8E53 90%)|radial-gradient(circle, red, blue)|
repeating-linear-gradient(45deg, red 0 10px, blue 10px 20px)|url(x.png)|url("y.svg") no-repeat|var(--x)|var(--x, 4px)|translateX(10px) scale(1.2)|
translate3d(0, 0, 0)|rotate(45deg)|scale(0)|matrix(1, 0, 0, 1, 0, 0)|skewX(3deg)|perspective(100px)|fit-content|min-content|max-content|
fill-available|stretch|available|center|left|right|start|end|grab|grabbing|zoom-in|pointer|pixelated|crisp-edges|optimize-contrast|isolate|
plaintext|match-parent|text|padding-box|border-box|opacity 200ms cubic-bezier(0.4, 0, 0.2, 1) 0ms|opacity 200ms, transform 300ms|
opacity 200ms,transform 300ms|user-select 1s|appearance 1s, mask 2s|all 1s|all 1s, margin-inline-start 2s|opacity 1s, all 2s|var(--t)|
 opacity 1s|transform|box-shadow 300ms cubic-bezier(0.4, 0, 0.2, 1) 0ms,background-color 250ms|background-color 1s, nonsense 2s|nonsense 1s|
$spin 1s linear infinite|$missing 2s|$spin|$fade-in 1s, $spin 2s|spin 1s|$spin, $spin|"Roboto", "Helvetica", sans-serif|inherit, Arial|Arial, sans-serif|
"\\201C"|''|""| |red !important|10px !important|none !important|image-set("a.png" 1x, "b.png" 2x)|-webkit-box|-webkit-fill-available|-moz-none|
-webkit-sticky|bold|1|0|10|100%|.5em|-.5em|+1|1e3|1 1 auto|ease-in-out|cubic-bezier(.4,0,.2,1)|steps(2, end)|anywhere|overlay|thin|exact|economy|
vertical-rl|sideways|mixed|upright|avoid|avoid-column|page|manual|slice|clone|element|contain|cover|repeat(3, 1fr)|minmax(0, 1fr)|1 / 2|span 2|
subgrid|hidden auto|underline wavy|x mandatory|touch|antialiased|grayscale|scroll-position|opacity, transform|counter(x)|attr(data-x)|
transparent transparent|not-a-value|foo(bar)|[linename] 100px|a b c|blur(2px)|drop-shadow(0 0 2px red)|inset(0 round 4px)|circle(50%)|
polygon(0 0, 100% 0, 100% 100%)|path("M0 0")|env(safe-area-inset-top)|min(1px, 2px)|max(10%, 20px)|clamp(1rem, 2vw, 3rem)|x-large|smaller|
italic bold 12px/30px Georgia, serif|uppercase|capitalize|nowrap|pre-wrap|break-all|ellipsis|"…"|row wrap|column nowrap|space-evenly|baseline|
flex-start|stretch|both|vertical|multiply|auto 1fr|1fr 2fr|10px 20px|50% 50%|top left|0 0|-1px|0px|0%|0s|200ms|.2s|infinite|alternate|forwards|
paused|running|discard|economy|strict|paint layout|size|layout|all|manipulation|pan-x pan-y|optimizeLegibility|geometricPrecision|
subpixel-antialiased|"liga" 1|tnum|normal|small-caps|ltr|rtl|embed|bidi-override|isolate-override|flow-root|table|table-cell|list-item|
inline-grid|ruby|run-in|box|inline-box|-ms-flexbox|system-ui|monospace|emoji|math|fangsong|ui-rounded|outside none square|decimal|disc|
context-fill|context-stroke|accent-color|Canvas|CanvasText|LinkText|Highlight|-webkit-link|-webkit-focus-ring-color|-moz-default-color|
link|activelink|focus-ring-color|default-color|dialog|field|pictograph|standard|baseline-middle|xxx-large|paged-x|marquee|compact|deck|popup|stack|
groupbox|hang|zoom|body|control|small-control|mini-control|intrinsic|min-intrinsic|pre|initial-letter|element(#x)|image-rect(url(x), 0, 0, 0, 0)|
cross-fade(url(a), url(b), 50%)|canvas(x)|named-image(x)|gradient(linear, left top, left bottom, from(red), to(blue))|conic-gradient(red, blue)|
light-dark(red, blue)|color-mix(in srgb, red, blue)|oklch(0.5 0.2 240)|lab(50% 40 59.5)|color(display-p3 1 0 0)|rgb(0 0 0 / 50%)|#ffff|#12|
anchor(top)|fit-content(100px)|round(1px, 2px)|sin(1)|1fr|1x|90deg|1turn|2dppx|10q|1cap|100dvh|5cqw|1lh`.replace(/\n/g, '').split('|');

const NUMBERS = [0, -0, 1, 2, 8, 16, -4, 0.5, 1.5, 12.34, 100, 1300, 33.333333333333336, 0.30000000000000004, 0.875, 999999, 1000000, 1234567.5, -1000000, 1e-7, 0.00001, 2.0000001, 1e21, NaN];
const ARRAYS = [
  () => [1, 2], () => ['a', 'b'], () => [[1, 2], [3, 4]], () => [[5, 'auto'], '!important'], () => ['red', '!important'], () => [], () => [[]], () => ['!important'],
  () => ['opacity 1s', 'transform 2s'], () => ['$spin 1s', '$missing 2s'], () => [0, 0, 4, 'rgba(0,0,0,.5)'], () => [['0 0 1px red', '0 1px 2px blue']],
  () => [[0, 1.5, 100], [2, 0.25]], () => [null, 1], () => [[1, null], 2], () => [['$spin', '1s'], ['$fade-in', '2s']], () => [8], () => [[8]], () => [[8, 16], '!important'],
  () => ['#fff', '#000'], () => [['translateX(1px)', 'scale(2)']], () => ['user-select 1s', 'all 2s'], () => [1234567.5, 0.30000000000000004],
];
const SELECTORS = ['&:hover', '&:focus-visible', '&::before', '&::-moz-focus-inner', '&::-webkit-scrollbar', '& > span', '& + &', '&&', '& ~ $OTHER', '&$OTHER', '& $OTHER $OTHER2',
  '&:hover, &:active', '&.a, &.b > c', 'span', 'b, i', '.x &', '.x & .y &', '& $missing', '&:not($OTHER)', '&[data-x="a,b"]', '&:nth-child(2n + 1)', '&$OTHER:hover', '& .Mui-focused',
  '@media (hover: none)', '@media (min-width:600px)', '@media print', '@supports (display: grid)', '@supports not (display: grid)', '@container (min-width: 400px)', '@media (min-width:0px) and (orientation: landscape)'];
const QUERIES = ['@media (min-width:600px)', '@media print', '@media (hover: none)', '@media (prefers-reduced-motion: reduce)', '@supports (display: grid)', '@supports (-webkit-backdrop-filter: none) or (backdrop-filter: none)', '@container (min-width: 400px)', '@container card (min-width: 400px)', '@media', '@supports  (x: y)'];
const GLOBALS = ['html', 'body', '*, *::before, *::after', 'a', '.global', '.a, .b', 'strong, b', '.MuiButton-root', '#root', 'h1'];
const NAMES = ['root', 'label', 'icon', 'selected', 'disabled', 'focusVisible', 'sizeSmall', 'colorPrimary', 'a', 'b1', 'from', 'spin', 'keyframes-spin', 'x-y', 'under_score', 'media'];
const FRAMES = ['from', 'to', '0%', '50%', '100%', '0%, 100%', '33.3%', 'from, 50%'];
const KEYFRAMES = ['spin', 'fade-in', 'pulse', 'a_b', 'x'];

// JSS changes what a function hands it (it takes the nested rules out, and puts units into arrays), so every call
// answers with a copy of its own.
const copy = (value) => (Array.isArray(value) ? value.map(copy) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).map((k) => [k, copy(value[k])])) : value);

export function generate(seed) {
  const r = random(seed);
  const pick = (list) => list[Math.floor(r() * list.length)];
  const chance = (p) => r() < p;
  const functions = [];
  const names = [];
  const count = 1 + Math.floor(r() * 5);
  while (names.length < count) { const n = pick(NAMES); if (!names.includes(n)) names.push(n); }
  const other = () => (chance(0.85) ? pick(names) : pick(NAMES));
  const selector = () => pick(SELECTORS).replace('$OTHER2', `$${other()}`).replace(/\$OTHER/g, `$${other()}`);

  const plainValue = () => {
    const k = r();
    if (k < 0.3) return pick(NUMBERS);
    if (k < 0.82) return pick(STRINGS);
    if (k < 0.92) return pick(ARRAYS)();
    if (k < 0.94) return null;
    if (k < 0.95) return undefined;
    if (k < 0.97) return chance(0.5);
    if (k < 0.985) return { top: pick(NUMBERS), left: pick(STRINGS) };
    return { x: 1, y: pick(NUMBERS), blur: 3, inset: null };
  };
  // A value that depends on props: `data.a` chooses between two values, one of which may be nothing.
  const dynamicValue = () => {
    const one = plainValue();
    const two = chance(0.3) ? pick([null, undefined, false, '']) : plainValue();
    const f = (data) => copy(data && data.a ? one : two);
    functions.push(f);
    return f;
  };
  const value = (dynamic) => (dynamic && chance(0.12) ? dynamicValue() : plainValue());
  const declarations = (dynamic, n = 1 + Math.floor(r() * 6)) => {
    const style = {};
    for (let i = 0; i < n; i += 1) style[pick(PROPS)] = value(dynamic);
    if (chance(0.08)) {
      const fallback = () => { const f = {}; for (let i = 0; i < 1 + Math.floor(r() * 3); i += 1) f[pick(PROPS)] = plainValue(); return f; };
      style.fallbacks = chance(0.7) ? Array.from({ length: 1 + Math.floor(r() * 2) }, fallback) : fallback();
    }
    return style;
  };
  const rule = (depth, dynamic, inFunction) => {
    const style = declarations(dynamic && !inFunction);
    if (depth < 3) {
      for (let i = Math.floor(r() * 3.2 * (depth === 0 ? 1 : 0.5)); i > 0; i -= 1) style[selector()] = chance(0.03) ? pick([null, undefined, 'x', 5]) : rule(depth + 1, dynamic, inFunction);
    }
    if (chance(0.004)) style[pick(['@keyframes inner', '@font-face', '@unknown', '@global'])] = { from: { color: 'red' } };
    if (!inFunction && chance(0.05)) { const inside = {}; inside[pick(GLOBALS)] = rule(depth + 2, dynamic); if (chance(0.3)) inside[pick(GLOBALS)] = declarations(dynamic); style['@global'] = inside; }
    if (!inFunction && chance(0.04)) style[`@global ${pick(GLOBALS)}`] = rule(depth + 2, dynamic);
    return style;
  };
  // A rule that is a function of props.
  const dynamicRule = () => {
    const one = rule(1, false, true);
    const two = chance(0.3) ? pick([null, undefined, {}]) : rule(2, false, true);
    delete one.fallbacks;
    if (two) delete two.fallbacks;
    const f = (data) => copy(data && data.b ? one : two);
    functions.push(f);
    return f;
  };
  const frames = (dynamic) => {
    const all = {};
    for (let i = 1 + Math.floor(r() * 3); i > 0; i -= 1) all[pick(FRAMES)] = declarations(dynamic, 1 + Math.floor(r() * 3));
    if (chance(0.01)) all[pick(FRAMES)] = { color: 'red', [pick(['&:hover', '@media print', '@global'])]: { color: 'blue' } };
    return all;
  };
  const block = (depth, dynamic) => {
    const inside = {};
    for (let i = 1 + Math.floor(r() * 3); i > 0; i -= 1) {
      const k = r();
      if (k < 0.75) inside[other()] = dynamic && chance(0.1) ? dynamicRule() : rule(1, dynamic);
      else if (k < 0.85 && depth < 2) inside[pick(QUERIES)] = block(depth + 1, dynamic);
      else if (k < 0.93) inside[`@keyframes ${pick(KEYFRAMES)}`] = frames(dynamic);
      else inside['@font-face'] = { fontFamily: 'X', src: 'url(x.woff2)' };
    }
    return inside;
  };

  const dynamic = chance(0.35);
  const styles = {};
  const top = () => {
    const k = r();
    if (k < 0.07) styles[`@keyframes ${pick(KEYFRAMES)}`] = frames(dynamic);
    else if (k < 0.14) styles[pick(QUERIES)] = block(0, dynamic);
    else if (k < 0.18) { const inside = {}; for (let i = 1 + Math.floor(r() * 3); i > 0; i -= 1) { const g = r(); if (g < 0.7) inside[pick(GLOBALS)] = rule(1, dynamic); else if (g < 0.8) inside[pick(QUERIES)] = block(1, dynamic); else if (g < 0.9) inside[`@keyframes ${pick(KEYFRAMES)}`] = frames(dynamic); else inside['@font-face'] = { fontFamily: 'G', fontDisplay: 'swap' }; } styles['@global'] = inside; }
    else if (k < 0.2) styles[`@global ${pick(GLOBALS)}`] = chance(0.85) ? declarations(dynamic) : chance(0.6) ? rule(1, dynamic) : undefined;
    else if (k < 0.22) styles['@font-face'] = chance(0.5) ? { fontFamily: 'A', src: ['url(a.woff2) format("woff2")', 'url(a.woff)'], fontWeight: 400, fallbacks: [{ src: 'url(a.eot)' }], unicodeRange: 'U+0000-00FF' } : [{ fontFamily: 'A', fontStyle: 'normal' }, { fontFamily: 'B', src: 'url(b.woff)', fallbacks: { fontWeight: 5 } }];
    else if (k < 0.23) styles['@viewport'] = { width: 'device-width', minZoom: 1 };
    else if (k < 0.24) styles['@import'] = chance(0.5) ? 'url(a.css)' : ['url(a.css)', 'url(b.css) print'];
    else if (k < 0.245) styles['@charset'] = '"utf-8"';
    else if (k < 0.25) styles['@unknown x'] = { a: { color: 'red' } };
    else if (k < 0.26) styles[pick(names)] = pick([null, undefined, 'x', 0, true]);
    else if (dynamic && k < 0.36) styles[pick(names)] = dynamicRule();
    else styles[pick(names)] = rule(0, dynamic);
  };
  for (const n of names) if (chance(0.8)) styles[n] = dynamic && chance(0.12) ? dynamicRule() : rule(0, dynamic);
  for (let i = Math.floor(r() * 4); i > 0; i -= 1) top();
  // Now and then, the order that matters: a block before the rules it names, keyframes after the rules that use them.
  let ordered = styles;
  if (chance(0.3)) { ordered = {}; const keys = Object.keys(styles); while (keys.length) { const [key] = keys.splice(Math.floor(r() * keys.length), 1); ordered[key] = styles[key]; } }
  return { styles: ordered, dynamic, name: chance(0.5) ? pick(['MuiButton', 'MuiBox', 'Thing']) : undefined, data: [{ a: chance(0.5), b: chance(0.7) }, { a: chance(0.5), b: chance(0.5) }] };
}
