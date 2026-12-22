// Creates packages/{core,lab,pickers} from the untouched upstream checkouts.
//
//   node tools/import-upstream.mjs <material-ui checkout> <material-ui-pickers checkout> <folder to write to>
//
// This is how the repository started (4.12.4). Since 4.13 its sources have changes of their own, which this would
// undo: tools/changes.mjs runs it into an empty folder to list them.
//
// It copies and renames; it does not edit code. Four small upstream packages
// that core cannot work without (styles, system, utils, types) move into
// packages/core/src/foundation, so nothing from @material-ui is left to install.
//
//   @material-ui/core     → @pixagram/material-ui-core
//   @material-ui/lab      → @pixagram/material-ui-lab
//   @material-ui/pickers  → @pixagram/material-ui-pickers
//   @material-ui/styles   → @pixagram/material-ui-core/foundation/styles
//   @material-ui/system   → @pixagram/material-ui-core/foundation/system
//   @material-ui/utils    → @pixagram/material-ui-core/foundation/utils
//   @material-ui/types    → @pixagram/material-ui-core/foundation/types
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { renameSpecifiers } from './rename.mjs';

const [mui, pickers, root] = process.argv.slice(2).map((p) => path.resolve(p));
if (!root) throw new Error('usage: import-upstream.mjs <material-ui> <material-ui-pickers> <folder to write to>');

const COPY = [
  [mui, 'packages/material-ui/src', 'packages/core/src'],
  [mui, 'packages/material-ui/test', 'packages/core/test'],
  [mui, 'packages/material-ui-styles/src', 'packages/core/src/foundation/styles'],
  [mui, 'packages/material-ui-system/src', 'packages/core/src/foundation/system'],
  [mui, 'packages/material-ui-utils/src', 'packages/core/src/foundation/utils'],
  [mui, 'packages/material-ui-types/index.d.ts', 'packages/core/src/foundation/types/index.d.ts'],
  [mui, 'packages/material-ui-lab/src', 'packages/lab/src'],
  [mui, 'packages/material-ui-lab/test', 'packages/lab/test'],
  [mui, 'packages/material-ui-utils/macros/MuiError.macro.js', 'tools/macros/MuiError.macro.js'],
  [mui, 'packages/material-ui-utils/macros/MuiError.macro.test.js', 'tools/macros/MuiError.macro.test.js'],
  [mui, 'packages/material-ui-utils/macros/__fixtures__', 'tools/macros/__fixtures__'],
  [mui, 'docs/public/static/error-codes.json', 'tools/macros/error-codes.json'],
  [mui, 'test/utils', 'test/utils'],
  // One core test sorts a table with this icon. Its own copy keeps @material-ui/icons, and the
  // second core that package would install, out of the tests.
  [mui, 'packages/material-ui-icons/src/Sort.js', 'test/fixtures/icons/Sort.js'],
  [mui, 'packages/material-ui-icons/src/utils/createSvgIcon.js', 'test/fixtures/icons/utils/createSvgIcon.js'],
  [pickers, 'lib/src', 'packages/pickers/src'],
  [pickers, 'lib/typings.d.ts', 'packages/pickers/typings.d.ts'],
  [pickers, 'lib/remove-prop-types.js', 'packages/pickers/remove-prop-types.js'],
];
// Tests of the UMD bundle and of upstream's own type-check set-up have no counterpart here.
const SKIP = [/^packages\/core\/test\/(umd|typescript)\//, /^test\/utils\/.*\.d\.ts$/];

const stats = { files: 0, renamed: 0 };
function put(from, to) {
  if (SKIP.some((r) => r.test(to))) return;
  fs.mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
  let body = fs.readFileSync(from);
  if (/\.(js|ts|tsx)$/.test(to)) {
    body = renameSpecifiers(body.toString('utf8'), to, () => { stats.renamed += 1; });
  }
  fs.writeFileSync(path.join(root, to), body);
  stats.files += 1;
}
function walk(from, to) {
  if (fs.statSync(from).isFile()) return put(from, to);
  for (const e of fs.readdirSync(from).sort()) walk(path.join(from, e), `${to}/${e}`);
}
for (const [base, from, to] of COPY) walk(path.join(base, from), to);

// The error macro writes one import into the code it compiles. Point it at the new home.
const macro = path.join(root, 'tools/macros/MuiError.macro.js');
const src = fs.readFileSync(macro, 'utf8');
const marker = `        babelPath,
        'formatMuiErrorMessage',
        '@material-ui/utils',`;
if (!src.includes(marker)) throw new Error('MuiError.macro.js changed upstream');
fs.writeFileSync(macro, src.replace(marker, `        babelPath,
        'formatMuiErrorMessage',
        foundationUtils(state.file.opts.filename),`)
  .replace('function muiError({ references, babel, config }) {', 'function muiError({ references, babel, config, state }) {')
  .replace("const fs = require('fs');", `const fs = require('fs');
const path = require('path');

// core reaches its own foundation/utils by a relative path, the other packages by name.
const coreSrc = path.resolve(__dirname, '../../packages/core/src');
function foundationUtils(filename) {
  if (!filename || !filename.startsWith(coreSrc + path.sep)) {
    return '@pixagram/material-ui-core/foundation/utils';
  }
  const rel = path
    .relative(path.dirname(filename), path.join(coreSrc, 'foundation/utils'))
    .split(path.sep)
    .join('/');
  return rel.startsWith('.') ? rel : \`./\${rel}\`;
}`));

// One error message quotes an import. The macro finds a message's code by its exact text, so the
// list of codes has to quote the same, renamed, import.
const codes = path.join(root, 'tools/macros/error-codes.json');
fs.writeFileSync(codes, fs.readFileSync(codes, 'utf8').replaceAll('@material-ui/core/colors', '@pixagram/material-ui-core/colors'));

// One pickers test builds a theme with a function that core has since renamed, and core says so
// with console.error, which these tests turn into a failure. Same function, current name.
const themeTest = path.join(root, 'packages/pickers/src/__tests__/e2e/Theme.test.tsx');
fs.writeFileSync(themeTest, fs.readFileSync(themeTest, 'utf8').replaceAll('createMuiTheme', 'createTheme'));

// The tests' fake browser was written for Node 14. Node 21 defines `navigator` itself, as a getter,
// and Node 15 its own Event classes, which jsdom's dispatchEvent refuses: jsdom's have to win.
const dom = path.join(root, 'test/utils/createDOM.js');
const domSource = fs.readFileSync(dom, 'utf8');
const domPatched = domSource
  .replace(`  global.navigator = {
    userAgent: 'node.js',
  };
`, `  Object.defineProperty(global, 'navigator', {
    configurable: true,
    writable: true,
    value: { userAgent: 'node.js' },
  });
`)
  .replace(`      if (typeof global[key] === 'undefined') {
        global[key] = dom.window[key];
      }
`, `      const nodeHasItsOwn = /^(Event|EventTarget|CustomEvent|MessageEvent|Performance|performance)$/.test(key);
      if (typeof global[key] === 'undefined' || nodeHasItsOwn) {
        Object.defineProperty(global, key, {
          configurable: true,
          writable: true,
          value: dom.window[key],
        });
      }
`);
if (domPatched.split('defineProperty').length !== 3) throw new Error('test/utils/createDOM.js changed upstream');
fs.writeFileSync(dom, domPatched);

// The pickers were written for core 4.9. Core 4.12 still takes the Grid prop and the colour function
// they use, and logs that both have new names. Until the pickers' source moves to the new names, their
// tests, which treat every logged error as a failure, let these two messages through.
const setup = path.join(root, 'packages/pickers/src/__tests__/setup.js');
const throwing = 'console.error = (...args) => {\n';
fs.writeFileSync(setup, fs.readFileSync(setup, 'utf8').replace(throwing, `const renamedInCore = /The prop \`justify\` of .*Grid|The \`fade\` color utility was renamed/;
${throwing}  if (renamedInCore.test(args.map(String).join(' '))) return;
`));

const commit = (d) => execFileSync('git', ['-C', d, 'rev-parse', 'HEAD']).toString().trim();
fs.writeFileSync(path.join(root, 'UPSTREAM.json'), `${JSON.stringify({
  'material-ui': { repository: 'https://github.com/mui/material-ui', tag: 'v4.12.4', commit: commit(mui), packages: { '@material-ui/core': '4.12.4', '@material-ui/lab': '4.11.3-deprecations.1', '@material-ui/styles': '4.11.5', '@material-ui/system': '4.12.2', '@material-ui/utils': '4.11.3', '@material-ui/types': '5.1.0' } },
  'material-ui-pickers': { repository: 'https://github.com/mui/material-ui-pickers', tag: 'v3.3.11', commit: commit(pickers), packages: { '@material-ui/pickers': '3.3.11' } },
}, null, 2)}\n`);
console.log(`${stats.files} files copied, ${stats.renamed} module specifiers renamed`);
