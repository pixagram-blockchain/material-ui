// Bundles a page for the browser with one of the two libraries every check compares:
//
//   npm    the @material-ui packages as npm serves them, at the versions this fork comes from
//   fork   packages/*/build, installed under the @pixagram names and reached through the aliases
//          that pixagram.com uses (see the README)
//
// React is Preact's compat layer, as in the app.
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const checks = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const root = path.resolve(checks, '..');
export const out = path.join(checks, '.out');
const stage = path.join(checks, '.stage/node_modules');

export const forkAliases = {
  '@material-ui/core': '@pixagram/material-ui-core',
  '@material-ui/lab': '@pixagram/material-ui-lab',
  '@material-ui/pickers': '@pixagram/material-ui-pickers',
  '@material-ui/styles': '@pixagram/material-ui-core/foundation/styles',
  '@material-ui/icons': '@material-ui/icons/esm',
  // Not needed by the app, only by a few of the demos.
  '@material-ui/system': '@pixagram/material-ui-core/foundation/system',
};

/** Installs packages/*​/build the way npm would: a copy per package, dependencies found further up. */
export function installFork() {
  fs.rmSync(stage, { recursive: true, force: true });
  for (const name of ['core', 'lab', 'pickers']) {
    const from = path.join(root, 'packages', name, 'build');
    if (!fs.existsSync(path.join(from, 'package.json'))) throw new Error(`packages/${name}/build is missing: run "npm run build" first`);
    fs.cpSync(from, path.join(stage, '@pixagram', `material-ui-${name}`), { recursive: true });
  }
}

export async function bundle({ page, library, plugins = [], define = {}, minify = false, format = 'iife', name = path.basename(page, '.js') }) {
  if (library === 'fork' && !fs.existsSync(stage)) installFork();
  const outfile = path.join(out, `${name}.${library}.js`);
  const result = await esbuild.build({
    entryPoints: [page],
    outfile,
    bundle: true,
    format,
    minify,
    metafile: true,
    platform: 'browser',
    target: 'chrome100',
    mainFields: ['browser', 'module', 'main'],
    absWorkingDir: checks,
    nodePaths: [stage, path.join(checks, 'node_modules')],
    loader: { '.js': 'jsx' },
    define: { 'process.env.NODE_ENV': '"production"', global: 'globalThis', ...define },
    alias: { react: 'preact/compat', 'react-dom': 'preact/compat', 'react/jsx-runtime': 'preact/jsx-runtime', ...(library === 'fork' ? forkAliases : {}) },
    plugins,
    logLevel: 'error',
  });
  const strays = Object.keys(result.metafile.inputs).filter((f) => library === 'fork' && /node_modules\/@material-ui\/(?!icons)/.test(f));
  if (strays.length) throw new Error(`the fork's bundle still contains ${strays[0]} (${strays.length} files of the original packages)`);
  return { outfile, metafile: result.metafile };
}
