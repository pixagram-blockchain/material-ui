// Runs inside the browser: shows one demo at a time.
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { ThemeProvider, createTheme } from '@material-ui/core/styles';
import demos from 'virtual:demos';
import { finishAnimations, snapshot, styleOf } from '../lib/describe';

const host = document.createElement('div');
document.body.insertBefore(host, document.body.firstChild);
// Links and forms stay on the page.
document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('a[href]')) e.preventDefault(); }, true);
document.addEventListener('submit', (e) => e.preventDefault(), true);

const TARGETS = 'button,a[href],input:not([type=hidden]),textarea,select,[role=button],[role=slider],[role=tab],[role=treeitem],[tabindex="0"],[aria-haspopup],[aria-describedby],[title]';

window.gallery = {
  finishAnimations,
  snapshot,
  styleOf,
  /**
   * Answers false for the files next to the demos that hold data or helpers instead of a component that stands alone.
   *
   * A demo is shown inside a ThemeProvider, as the documentation and pixagram.com show their components, unless `bare`
   * says otherwise. The difference matters to the fork: with a provider most style sheets stay on the page for as long
   * as the theme is given out; without one they come and go with their components, as they always did with JSS.
   */
  async mount(name, bare) {
    const Demo = (await demos[name]()).default;
    if (typeof Demo !== 'function' && !(Demo && Demo.$$typeof)) return false;
    try { ReactDOM.render(bare ? <Demo /> : <ThemeProvider theme={createTheme()}><Demo /></ThemeProvider>, host); } catch (e) { return false; }
    return true;
  },
  unmount() {
    ReactDOM.unmountComponentAtNode(host);
  },
  /** What a visitor could point at: the centre of every visible control, without repeats. */
  targets() {
    const seen = new Set();
    const list = [];
    for (const e of document.querySelectorAll(TARGETS)) {
      const r = e.getBoundingClientRect();
      const x = Math.round(r.x + r.width / 2);
      const y = Math.round(r.y + r.height / 2);
      const key = `${x},${y}`;
      if (!r.width || !r.height || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight || seen.has(key)) continue;
      seen.add(key);
      list.push({ x, y, label: `${e.nodeName.toLowerCase()} ${JSON.stringify((e.getAttribute('aria-label') || e.title || e.textContent || '').trim().slice(0, 24))}` });
    }
    return list;
  },
};
