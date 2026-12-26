// Runs inside the browser: attaches every style sheet of the library and the app at once, and says how long that took.
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { ThemeProvider } from '@material-ui/core/styles';
import theme from 'virtual:theme';
import files from 'virtual:files';

const host = document.createElement('div');
document.body.appendChild(host);
const declared = (window.declaredSheets = window.declaredSheets || []);

function All() {
  for (let i = 0; i < declared.length; i++) declared[i].use({});
  return null;
}

// The theme's provider stays, as the one around an app does; what uses the sheets comes and goes.
const show = (all) => ReactDOM.render(<ThemeProvider theme={theme}>{all ? <All /> : null}</ThemeProvider>, host);

window.engine = {
  async load() {
    for (const load of Object.values(files)) {
      try { await load(); } catch (e) { /* the sheets check reports files that cannot be loaded */ }
    }
    show(false);
    return declared.length;
  },
  /** Milliseconds to attach every sheet, and how many style elements and rules that made. */
  attach() {
    const start = performance.now();
    show(true);
    const ms = performance.now() - start;
    const styles = [...document.querySelectorAll('style')];
    return { ms, sheets: styles.length, rules: styles.reduce((n, s) => n + s.sheet.cssRules.length, 0) };
  },
  detach() {
    show(false);
  },
};
