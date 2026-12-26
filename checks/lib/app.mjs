// Where the source of pixagram.com is, for the checks that use it.
import fs from 'node:fs';
import path from 'node:path';
import { checks, root } from './bundle.mjs';

export function appSource(given) {
  const places = [given, process.env.PIXAGRAM_APP, path.join(root, '../pixagram-blockchain.github.io')].filter(Boolean).map((p) => path.resolve(p));
  const found = places.find((p) => fs.existsSync(path.join(p, 'src/js/client.js')));
  if (given && !found) throw new Error(`${given} is not a checkout of pixagram-blockchain.github.io`);
  return found || null;
}

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
export const appFiles = (app) => walk(path.join(app, 'src/js')).filter((f) => /\.jsx?$/.test(f));

/**
 * Lets the app's components be loaded on their own, without the app's packages: whatever they import that is not React
 * or Material-UI becomes an object that answers every question with itself. React and Material-UI are those of the
 * check, also when the app has its dependencies installed: its own copies would be a second Preact on the page, and
 * the version of the fork it has published rather than the one that was just built.
 */
export const appAlone = (app) => ({
  name: 'app-alone',
  setup(build) {
    const inApp = (importer) => importer.startsWith(app + path.sep);
    build.onResolve({ filter: /.*/ }, (a) => {
      if (!inApp(a.importer)) return undefined;
      if (/^(react|react-dom|preact|clsx|@material-ui)(\/|$)/.test(a.path)) return build.resolve(a.path, { resolveDir: checks, kind: a.kind });
      if (a.path.startsWith('.')) {
        const base = path.resolve(a.resolveDir, a.path);
        if ([base, `${base}.js`, `${base}.jsx`, path.join(base, 'index.js')].some((f) => /\.jsx?$/.test(f) && fs.existsSync(f) && fs.statSync(f).isFile())) return undefined;
      }
      return { path: a.path, namespace: 'stub' };
    });
    build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
      loader: 'js',
      contents: `const stub = new Proxy(function () {}, {
        get: (t, k) => (k === '__esModule' ? true : k === Symbol.toPrimitive ? () => '' : k === 'prototype' ? t.prototype : stub),
        apply: () => stub, construct: () => stub, set: () => true, defineProperty: () => true,
      }); module.exports = Object.create(stub);`,
    }));
  },
});
