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
  const sheets = a.sheets.findIndex((x, i) => x !== b.sheets[i]);
  if (sheets >= 0 || a.sheets.length !== b.sheets.length) { const i = sheets < 0 ? a.sheets.length : sheets; return report(`style sheets ${a.sheets.length} / ${b.sheets.length}`, a.sheets[i], b.sheets[i]); }
  return null;
}
