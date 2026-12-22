// Runs inside the browser: attaches every style sheet that was declared with makeStyles or withStyles, one by one.
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { ThemeProvider } from '@material-ui/core/styles';
import theme from 'virtual:theme';
import files from 'virtual:files';

const host = document.createElement('div');
document.body.appendChild(host);

// The bundler wraps makeStyles so that each hook it returns lands here, whatever the style engine behind it.
const declared = (window.declaredSheets = window.declaredSheets || []);

/** Generated class names keep their place in the sheet and lose their number. */
function normal(text, names) {
  return text.replace(/\bjss\d+\b/g, (n) => { if (!names.has(n)) names.set(n, `jss-${names.size + 1}`); return names.get(n); });
}

window.sheets = {
  async load() {
    const failed = [];
    for (const [name, load] of Object.entries(files)) {
      try { await load(); } catch (e) { failed.push(`${name}: ${String(e && e.message).slice(0, 100)}`); }
    }
    return { files: Object.keys(files).length, failed, declared: declared.length };
  },
  compile() {
    const seen = {};
    return declared.map(({ use, options }) => {
      const label = options.name || options.classNamePrefix || 'unnamed';
      seen[label] = (seen[label] || 0) + 1;
      const id = `${label} ${seen[label]}`;
      const before = new Set(document.querySelectorAll('style'));
      let classes = null;
      const Use = () => { classes = use({}); return null; };
      try { ReactDOM.render(<ThemeProvider theme={theme}><Use /></ThemeProvider>, host); } catch (e) { return { id, error: String(e.message).slice(0, 120) }; }
      const names = new Map();
      const added = [...document.querySelectorAll('style')].filter((s) => !before.has(s));
      const rules = added.flatMap((s) => [...s.sheet.cssRules].map((r) => normal(r.cssText, names)));
      const map = normal(JSON.stringify(classes), names);
      ReactDOM.unmountComponentAtNode(host);
      return { id, rules, classes: map, media: added.map((s) => s.media.mediaText).join() };
    });
  },
};
