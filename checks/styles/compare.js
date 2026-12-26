// Compiles random style sheets twice, with JSS as Material-UI set it up and with this fork's compiler, and holds the
// results against each other. Runs in a browser and in Node.
import { create, getDynamicStyles as dynamicStylesOfJss } from 'jss';
import functions from 'jss-plugin-rule-value-function';
import global from 'jss-plugin-global';
import nested from 'jss-plugin-nested';
import camelCase from 'jss-plugin-camel-case';
import defaultUnit from 'jss-plugin-default-unit';
import vendorPrefixer from 'jss-plugin-vendor-prefixer';
import propsSort from 'jss-plugin-props-sort';
import compile, { getDynamicStyles } from 'virtual:compile';
import { generate } from './random';

// What @material-ui/styles' jssPreset() holds.
const jss = create({
  plugins: [functions(), global(), nested(), camelCase(), defaultUnit(), typeof window === 'undefined' ? null : vendorPrefixer(), propsSort()],
});

function names() {
  let n = 0;
  const asked = [];
  return {
    asked,
    generateId(rule, sheet) {
      n += 1;
      asked.push(rule.key);
      return `${sheet.options.classNamePrefix || ''}${sheet.options.link ? 'dyn-' : ''}${rule.key}-${n}`;
    },
  };
}

/** A picture of a styles object that shows whether anything in it was changed. */
function picture(value, functionsSeen = new Map()) {
  if (typeof value === 'function') { if (!functionsSeen.has(value)) functionsSeen.set(value, functionsSeen.size); return `fn${functionsSeen.get(value)}`; }
  if (Array.isArray(value)) return `[${value.map((v) => picture(v, functionsSeen)).join()}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).map((k) => `${k}:${picture(value[k], functionsSeen)}`).join()}}`;
  return Object.is(value, -0) ? '-0' : String(value);
}

function attempt(fn) {
  try { return { value: fn() }; } catch (error) { return { threw: String(error && error.message).slice(0, 120) }; }
}

function firstDifference(a, b) {
  const x = String(a).split('\n');
  const y = String(b).split('\n');
  const i = x.findIndex((line, k) => line !== y[k]);
  const at = i < 0 ? Math.min(x.length, y.length) : i;
  const around = (lines) => lines.slice(Math.max(0, at - 2), at + 2).join(' ⏎ ').slice(0, 400);
  return { jss: around(x), fork: around(y) };
}

function hold(result, seed, what, a, b) {
  const one = a.threw ? `threw: ${a.threw}` : a.value;
  const two = b.threw ? `threw: ${b.threw}` : b.value;
  if (a.threw && b.threw) { result.threwBoth += 1; return true; }
  if (one === two) return true;
  result.different += 1;
  if (result.failures.length < result.keep) result.failures.push({ seed, what, ...firstDifference(one, two) });
  return false;
}

/**
 * `count` sheets from seed `from` on. Answers with how many were the same in every respect, and the first ones that
 * were not.
 */
export function run(from, count, keep = 5) {
  const result = { sheets: 0, same: 0, different: 0, threwBoth: 0, dynamic: 0, laterUpdatesDifferent: 0, failures: [], keep };
  // One set of options for all sheets, as a registry prints them: it is written to along the way.
  const printing = [{}, {}];
  for (let seed = from; seed < from + count; seed += 1) {
    const { styles, name, data } = generate(seed);
    const options = { name, classNamePrefix: seed % 7 === 0 ? 'WithStyles(ForwardRef(Thing))-' : name, index: seed };
    const before = picture(styles);
    result.sheets += 1;
    let same = true;

    const idsOfJss = names();
    const idsOfFork = names();
    const a = attempt(() => jss.createStyleSheet(styles, { ...options, link: false, generateId: idsOfJss.generateId }));
    const b = attempt(() => compile(styles, { ...options, link: false, generateId: idsOfFork.generateId }));
    same = hold(result, seed, 'does it compile', a.threw ? a : { value: 'yes' }, b.threw ? b : { value: 'yes' }) && same;
    if (picture(styles) !== before) { same = false; result.different += 1; if (result.failures.length < keep) result.failures.push({ seed, what: 'the styles were changed', jss: before.slice(0, 300), fork: picture(styles).slice(0, 300) }); }
    if (!a.threw && !b.threw) {
      same = hold(result, seed, 'the CSS', attempt(() => a.value.toString()), attempt(() => b.value.toString())) && same;
      same = hold(result, seed, 'the CSS, printed with shared options', attempt(() => a.value.toString(printing[0])), attempt(() => b.value.toString(printing[1]))) && same;
      same = hold(result, seed, 'the class names', { value: JSON.stringify(a.value.classes) }, { value: JSON.stringify(b.value.classes) }) && same;
      same = hold(result, seed, 'the names of the keyframes', { value: JSON.stringify(a.value.keyframes) }, { value: JSON.stringify(b.value.keyframes) }) && same;
      same = hold(result, seed, 'the order in which class names are asked for', { value: idsOfJss.asked.join() }, { value: idsOfFork.asked.join() }) && same;

      const dynamicOfJss = dynamicStylesOfJss(styles);
      const dynamicOfFork = getDynamicStyles(styles);
      same = hold(result, seed, 'what depends on props', { value: picture(dynamicOfJss) }, { value: picture(dynamicOfFork) }) && same;
      if (dynamicOfJss && !b.value.dynamic) same = hold(result, seed, 'that something depends on props', { value: 'noticed' }, { value: 'missed' }) && same;
      if (dynamicOfJss) {
        result.dynamic += 1;
        const idsA = names();
        const idsB = names();
        const linkedA = attempt(() => jss.createStyleSheet(dynamicOfJss, { ...options, link: true, generateId: idsA.generateId }).update(data[0]));
        const linkedB = attempt(() => compile(dynamicOfFork, { ...options, link: true, generateId: idsB.generateId }).update(data[0]));
        same = hold(result, seed, 'do the rules that depend on props compile', linkedA.threw ? linkedA : { value: 'yes' }, linkedB.threw ? linkedB : { value: 'yes' }) && same;
        if (!linkedA.threw && !linkedB.threw) {
          same = hold(result, seed, 'the CSS that depends on props', attempt(() => linkedA.value.toString()), attempt(() => linkedB.value.toString())) && same;
          same = hold(result, seed, 'the class names that depend on props', { value: JSON.stringify(linkedA.value.classes) }, { value: JSON.stringify(linkedB.value.classes) }) && same;
          same = hold(result, seed, 'the order in which their class names are asked for', { value: idsA.asked.join() }, { value: idsB.asked.join() }) && same;
          // JSS changes its rules in place when props change; the fork writes them again. Counted, not held against it:
          // JSS keeps what an earlier value left behind in a few cases.
          const again = attempt(() => linkedA.value.update(data[1]).toString());
          const fresh = attempt(() => compile(dynamicOfFork, { ...options, link: true, generateId: names().generateId }).update(data[1]).toString());
          if ((again.threw ? 'threw' : again.value) !== (fresh.threw ? 'threw' : fresh.value)) result.laterUpdatesDifferent += 1;
        }
      }
    }
    if (same) result.same += 1;
  }
  return result;
}

if (typeof window !== 'undefined') window.styles = { run };
