// Finds the first difference between two snapshots (see describe.js) and says it in words.
const shorten = (s, n = 700) => (s.length > n ? `${s.slice(0, n)}…` : s);
const report = (what, a, b) => `${what}\n      npm   ${shorten(a || '(nothing)')}\n      fork  ${shorten(b || '(nothing)')}`;

/** `styleOf(which, index)` answers with the full style of one element, as a list. */
export async function difference(a, b, styleOf) {
  const html = a.html.findIndex((x, i) => x !== b.html[i]);
  if (html >= 0 || a.html.length !== b.html.length) { const i = html < 0 ? a.html.length : html; return report(`elements ${a.html.length} / ${b.html.length}`, a.html[i], b.html[i]); }
  if (a.body !== b.body) return report('body', a.body, b.body);
  const box = a.box.findIndex((x, i) => x !== b.box[i]);
  if (box >= 0) return report(`position or size of ${shorten(a.html[box], 120)}`, a.box[box], b.box[box]);
  const css = a.css.findIndex((x, i) => x !== b.css[i]);
  if (css >= 0) {
    const [x, y] = styleOf ? await Promise.all([styleOf(0, css), styleOf(1, css)]) : [[], []];
    const only = (l, m) => l.filter((v) => !m.includes(v)).slice(0, 5).join('; ');
    return report(`computed style of ${shorten(a.html[css], 120)}`, only(x, y), only(y, x));
  }
  const order = a.cascade.findIndex((x, i) => x !== b.cascade[i]);
  if (order >= 0) return report(`order of the style sheets for ${shorten(a.html[order], 120)}`, a.cascade[order], b.cascade[order]);
  // The rules are compared as sets, and only those that have something to say right now (see describe.js). The fork
  // leaves most style sheets on the page when their last component goes, where the original takes them away, and
  // gives one class to boxes with the same style where the original has a class each. And the original sometimes
  // leaves a sheet behind itself: it loses count when one element is used in several places, as an icon in a rating.
  const [original, fork] = [a, b].map((side) => new Set(side.rules.map((r) => r.rule)));
  const missing = a.rules.find((r) => r.live && !fork.has(r.rule));
  if (missing) return report('a style rule is missing', missing.rule, '');
  const extra = b.rules.find((r) => r.live && !original.has(r.rule));
  if (extra) return report('a style rule that only the fork has applies to something on the page', '', extra.rule);
  return null;
}
