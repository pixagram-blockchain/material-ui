// The published packages, as files: what a bundler and the browsers of pixagram.com will make of them.
//
//   syntax         nothing newer than those browsers can read (tools/browsers.js): ES2020, no class fields
//   names          every name a module uses is declared, imported or known to browsers
//   imports        every import names a file that exists, or a package that is a declared dependency
//   dependencies   every declared dependency is used
//   addresses      everything the app imports can be reached (size/imports.json), and every address leads to a file
//
//   node package.mjs
import fs from 'node:fs';
import path from 'node:path';
import * as acorn from 'acorn';
import * as eslintScope from 'eslint-scope';
import * as esbuild from 'esbuild';
import { checks, forkAliases, installFork, out } from './lib/bundle.mjs';

const BROWSER = 'window document navigator console process globalThis global getComputedStyle requestAnimationFrame cancelAnimationFrame setTimeout clearTimeout setInterval clearInterval Element HTMLElement Node Event CSS Image getSelection self performance'.split(' ');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const packageOf = (name) => name.split('/').slice(0, name.startsWith('@') ? 2 : 1).join('/');

installFork();
const stage = path.join(checks, '.stage/node_modules/@pixagram');
const problems = [];
for (const name of fs.readdirSync(stage)) {
  const dir = path.join(stage, name);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const allowed = { ...manifest.dependencies, ...manifest.peerDependencies };
  const used = new Set();
  const say = (file, text) => problems.push(`${name}/${path.relative(dir, file)}: ${text}`);
  const modules = walk(dir).filter((f) => f.endsWith('.js'));
  for (const file of modules) {
    let tree;
    try { tree = acorn.parse(fs.readFileSync(file, 'utf8'), { ecmaVersion: 2020, sourceType: 'module', ranges: true, locations: true }); } catch (e) { say(file, `syntax: ${e.message}`); continue; }
    const unknown = new Set(eslintScope.analyze(tree, { ecmaVersion: 2020, sourceType: 'module' }).globalScope.through.map((r) => r.identifier.name).filter((n) => !(n in globalThis) && !BROWSER.includes(n)));
    if (unknown.size) say(file, `unknown names: ${[...unknown].join(', ')}`);
    for (const { source } of tree.body) {
      if (!source) continue;
      if (source.value.startsWith('.')) { if (!fs.existsSync(path.resolve(path.dirname(file), source.value)) || !source.value.endsWith('.js')) say(file, `no such file: ${source.value}`); continue; }
      used.add(packageOf(source.value));
      if (!allowed[packageOf(source.value)]) say(file, `not a dependency: ${source.value}`);
    }
  }
  const declarations = walk(dir).filter((f) => f.endsWith('.d.ts')).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  for (const dependency of Object.keys(manifest.dependencies)) {
    const typed = dependency.replace('@types/', '');
    if (!used.has(dependency) && !new RegExp(`from '${typed.replace('/', '\\/')}[/']`).test(declarations)) problems.push(`${name}: ${dependency} is a dependency nothing uses`);
  }
  const targets = Object.values(manifest.exports).flatMap((t) => (typeof t === 'string' ? [t] : Object.values(t)));
  for (const t of targets) if (!fs.existsSync(path.join(dir, t))) problems.push(`${name}: exports names ${t}, which does not exist`);
  console.log(`${name.padEnd(22)} ${String(modules.length).padStart(3)} modules, ${Object.keys(manifest.exports).length} addresses, depends on ${Object.keys(manifest.dependencies).length} packages`);
}

// Names that are imported but not exported only show when everything is put together.
const { everything } = JSON.parse(fs.readFileSync(path.join(checks, 'size/imports.json'), 'utf8'));
const contents = [
  ...Object.entries(everything).flatMap(([from, names]) => names.map((n, i) => `import ${n === '*' ? '* as' : `{ ${n} as`} a${i}${n === '*' ? '' : ' }'} from ${JSON.stringify(from)}; use(a${i});`.replace(/\ba(\d+)\b/g, `a${Object.keys(everything).indexOf(from)}_$1`))),
  ...Object.keys(forkAliases).filter((p) => /core|lab|pickers/.test(p)).map((p, i) => `import * as all${i} from ${JSON.stringify(p)}; use(all${i});`),
].join('\n');
try {
  const result = await esbuild.build({
    stdin: { contents: `const use = (x) => { globalThis.used = [globalThis.used, x]; };\n${contents}`, resolveDir: checks },
    bundle: true, format: 'esm', outfile: path.join(out, 'package.js'), platform: 'browser', absWorkingDir: checks,
    nodePaths: [path.join(checks, '.stage/node_modules'), path.join(checks, 'node_modules')], alias: forkAliases, external: ['react', 'react-dom'], logLevel: 'silent',
  });
  result.warnings.forEach((w) => problems.push(`${w.location ? w.location.file : ''}: ${w.text}`));
} catch (e) { e.errors.forEach((x) => problems.push(`${x.location ? x.location.file : ''}: ${x.text}`)); }

for (const p of problems) console.log(`  ✗ ${p}`);
console.log(problems.length ? `${problems.length} problems` : `every import of the app is there (${Object.keys(everything).length} addresses)`);
process.exit(problems.length ? 1 : 0);
