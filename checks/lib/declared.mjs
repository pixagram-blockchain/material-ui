// Lets a page see every style sheet that is declared: makeStyles is wrapped while the page is bundled, so that each
// hook it returns lands in window.declaredSheets with its options, whatever the style engine behind it. withStyles and
// styled() go through it; in this fork styled() has an entrance of its own for functions, which is wrapped as well.
import fs from 'node:fs';

const ENTRANCES = [
  ['export default function makeStyles(', 'function makeStylesInside(', 'export default function makeStyles(styles, options = {}) { return declareSheet(makeStylesInside(styles, options), options); }'],
  ['export function makeSharedStyles(', 'function makeSharedStylesInside(', 'export function makeSharedStyles(styles, options = {}) { return declareSheet(makeSharedStylesInside(styles, options), options); }'],
];

/** For the `setup` of an esbuild plugin. */
export function listenToMakeStyles(build) {
  build.onLoad({ filter: /[\\/]makeStyles[\\/]makeStyles\.js$/ }, (a) => {
    let source = fs.readFileSync(a.path, 'utf8');
    let wrappers = 'function declareSheet(use, options) { (window.declaredSheets = window.declaredSheets || []).push({ use, options }); return use; }';
    ENTRANCES.forEach(([from, to, wrapper], i) => {
      if (source.includes(from)) { source = source.replace(from, to); wrappers += `\n${wrapper}`; } else if (i === 0) throw new Error(`cannot listen to makeStyles in ${a.path}`);
    });
    return { loader: 'js', contents: `${source}\n${wrappers}` };
  });
}
