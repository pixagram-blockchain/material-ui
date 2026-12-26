// Writes packages/core/src/foundation/styles/engine/compile.test.js: what JSS 10.10 gives, with the plugins of
// Material-UI's preset, for each sheet in fixtures.mjs, as the text the fork's compiler has to give as well. Run it
// after adding a sheet there, and let Prettier format what it wrote:
//
//   node styles/tests.mjs && npx prettier --write ../packages/core/src/foundation/styles/engine/compile.test.js
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { checks, root } from '../lib/bundle.mjs';
import fixtures from './fixtures.mjs';

const require = createRequire(path.join(checks, 'package.json'));
const { create, getDynamicStyles } = require('jss');
const plugin = (name) => { const m = require(name); return (m.default || m)(); };
// Without the vendor prefixer: its answers are the browser's, and the tests run where there is none.
const jss = create({ plugins: ['jss-plugin-rule-value-function', 'jss-plugin-global', 'jss-plugin-nested', 'jss-plugin-camel-case', 'jss-plugin-default-unit', 'jss-plugin-props-sort'].map(plugin) });

const copy = (value) => {
  if (typeof value === 'function' || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(copy);
  const to = {}; for (const key in value) to[key] = copy(value[key]); return to;
};
const source = (value, indent = '      ') => {
  if (typeof value === 'function') return value.toString();
  if (value === undefined) return 'undefined';
  if (Array.isArray(value)) return `[${value.map((v) => source(v, indent)).join(', ')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value);
    if (keys.length === 0) return '{}';
    return `{\n${keys.map((k) => `${indent}  ${/^[a-zA-Z_$][\w$]*$/.test(k) ? k : JSON.stringify(k).replace(/^"|"$/g, "'").replace(/'/g, "'")}: ${source(value[k], `${indent}  `)},`).join('\n')}\n${indent}}`;
  }
  return typeof value === 'string' ? `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : String(value);
};
const text = (css) => `[\n${css.split('\n').map((line) => `        ${JSON.stringify(line).replace(/^"|"$/g, "'").replace(/\\"/g, '"').replace(/'/g, (m, at, all) => (at === 0 || at === all.length - 1 ? "'" : "\\'"))},`).join('\n')}\n      ].join('\\n')`;

let out = `import { expect } from 'chai';
import compile, { getDynamicStyles } from './compile';

// Written by checks/styles/tests.mjs from checks/styles/fixtures.mjs: each text below is what JSS 10.10 gave for the
// same styles with the plugins Material-UI used, without the vendor prefixes, which depend on the browser.
// checks/styles.mjs compares many more sheets, in real browsers.
describe('the style compiler', () => {
  function names() {
    let n = 0;
    return (rule, sheet) => {
      n += 1;
      return \`\${sheet.options.classNamePrefix}-\${rule.key}-\${n}\`;
    };
  }

  const sheetFor = (styles, options) =>
    compile(styles, { classNamePrefix: 'Test', link: false, generateId: names(), ...options });
`;
for (const [title, styles, data, global = false] of fixtures) {
  let n = 0;
  const generateId = (rule, sheet) => { n += 1; return `${sheet.options.classNamePrefix}-${rule.key}-${n}`; };
  const sheet = jss.createStyleSheet(copy(styles), { classNamePrefix: 'Test', link: false, generateId });
  out += `\n  it(${JSON.stringify(title).replace(/^"|"$/g, "'")}, () => {\n    const styles = ${source(styles, '    ')};\n    const sheet = sheetFor(styles);\n    expect(sheet.toString()).to.equal(\n      ${text(sheet.toString())},\n    );\n    expect(sheet.classes).to.deep.equal(${JSON.stringify(sheet.classes).replace(/"/g, "'")});\n`;
  out += `    expect(sheet.global).to.equal(${global});\n`;
  if (Object.keys(sheet.keyframes).length) out += `    expect(sheet.keyframes).to.deep.equal(${JSON.stringify(sheet.keyframes).replace(/"/g, "'")});\n`;
  if (data) {
    let m = 0;
    const dynamicId = (rule, s) => { m += 1; return `${s.options.classNamePrefix}-${rule.key}-${m}`; };
    const dynamic = jss.createStyleSheet(getDynamicStyles(copy(styles)), { classNamePrefix: 'Test', link: true, generateId: dynamicId });
    dynamic.update(data);
    out += `\n    const dynamic = sheetFor(getDynamicStyles(styles), { link: true }).update(${JSON.stringify(data).replace(/"/g, "'")});\n    expect(dynamic.toString()).to.equal(\n      ${text(dynamic.toString())},\n    );\n    expect(dynamic.classes).to.deep.equal(${JSON.stringify(dynamic.classes).replace(/"/g, "'")});\n`;
  }
  out += '  });\n';
}
out += '});\n';
const file = path.join(root, 'packages/core/src/foundation/styles/engine/compile.test.js');
fs.writeFileSync(file, out);
console.log(`${fixtures.length} sheets written to ${path.relative(root, file)}`);
