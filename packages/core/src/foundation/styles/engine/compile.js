// Turns a styles object into CSS, the way JSS 10.10 does with the plugins Material-UI gave it: rules that depend on
// props, @global, nested rules and `$references`, camelCase, default units, vendor prefixes, sorted properties.
//
// The text that comes out is, character for character, what JSS's `sheet.toString()` gives for the same styles, and
// the class names are asked for in the same order. JSS gets there with an object per rule and seven plugins that each
// walk every style; here one function reads a style once. checks/styles.mjs holds the two against each other.
import prefixer from './prefix';
import unit from './units';

const hyphens = new Map();
const upper = /[A-Z]/g;
const toHyphen = (letter) => `-${letter.toLowerCase()}`;

function hyphenate(name) {
  let hyphenated = hyphens.get(name);
  if (hyphenated === undefined) {
    hyphenated = name.replace(upper, toHyphen);
    if (/^ms-/.test(hyphenated)) {
      hyphenated = `-${hyphenated}`;
    }
    hyphens.set(name, hyphenated);
  }
  return hyphenated;
}

const needsEscape = /([[\].#*$><+~=|^:(),"'`\s])/g;
const needsNone = /^-?[a-zA-Z_][\w-]*$/;

function escape(name) {
  if (needsNone.test(name)) {
    return name;
  }
  return typeof CSS !== 'undefined' && CSS.escape
    ? CSS.escape(name)
    : name.replace(needsEscape, '\\$1');
}

function join(list, by) {
  let result = '';
  for (let i = 0; i < list.length; i += 1) {
    if (list[i] === '!important') {
      break;
    }
    if (result) {
      result += by;
    }
    result += list[i];
  }
  return result;
}

/** `[1, 2]` is "1, 2", `[[1, 2]]` is "1 2", and a last '!important' is put back at the end. */
function toCssValue(value) {
  if (!Array.isArray(value)) {
    return value;
  }
  let text = '';
  if (Array.isArray(value[0])) {
    for (let i = 0; i < value.length; i += 1) {
      if (value[i] === '!important') {
        break;
      }
      if (text) {
        text += ', ';
      }
      text += join(value[i], ' ');
    }
  } else {
    text = join(value, ', ');
  }
  if (value[value.length - 1] === '!important') {
    text += ' !important';
  }
  return text;
}

const isPlain = (value) => value.constructor === Object;

/** A copy of what plugins change in place. Class instances are shared, as they are in JSS. */
function clone(value) {
  if (value == null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(clone);
  }
  if (!isPlain(value)) {
    return value;
  }
  const copy = {};
  // eslint-disable-next-line guard-for-in
  for (const name in value) {
    copy[name] = clone(value[name]);
  }
  return copy;
}

function hasFunction(value) {
  if (typeof value === 'function') {
    return true;
  }
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    // eslint-disable-next-line guard-for-in
    for (const name in value) {
      if (hasFunction(value[name])) {
        return true;
      }
    }
  }
  return false;
}

/** camelCase to hyphens, for a style and for its fallbacks. */
function hyphenated(style) {
  const result = {};
  // eslint-disable-next-line guard-for-in
  for (const prop in style) {
    result[prop.indexOf('--') === 0 ? prop : hyphenate(prop)] = style[prop];
  }
  if (style.fallbacks) {
    result.fallbacks = Array.isArray(style.fallbacks)
      ? style.fallbacks.map(hyphenated)
      : hyphenated(style.fallbacks);
  }
  return result;
}

/** Gives the properties and values of `style` their prefixes. Says whether a property got another name. */
function prefixed(style, props, prefix) {
  let renamed = false;
  for (let i = 0; i < props.length; i += 1) {
    const prop = props[i];
    const value = style[prop];
    if (prop === 'fallbacks' && Array.isArray(value)) {
      for (let j = 0; j < value.length; j += 1) {
        const names = [];
        // eslint-disable-next-line guard-for-in
        for (const name in value[j]) {
          names.push(name);
        }
        prefixed(value[j], names, prefix);
      }
    } else {
      const name = prefix.property(prop);
      const text = prefix.value(name, toCssValue(value));
      if (name && name !== prop) {
        renamed = true;
        delete style[prop];
        style[name] = text || value;
      } else if (text && text !== value) {
        style[prop] = text;
      }
    }
  }
  return renamed;
}

// Shorter names first, then by the alphabet: `margin` before `margin-top`, so that the longhand wins.
const byLength = (a, b) => (a.length === b.length ? (a > b ? 1 : -1) : a.length - b.length);

const reference = /\$([\w-]+)/g;

function withKeyframes(value, keyframes) {
  return typeof value === 'string'
    ? value.replace(reference, (match, name) => {
        if (name in keyframes) {
          return keyframes[name];
        }
        if (process.env.NODE_ENV !== 'production') {
          console.warn(
            `Material-UI: The keyframes "${name}" that an animation refers to are not defined.`,
          );
        }
        return match;
      })
    : value;
}

const separator = /\s*,\s*/g;
const word = /^[\w-]+$/;

function scoped(selector, scope) {
  const parts = selector.split(separator);
  let result = '';
  for (let i = 0; i < parts.length; i += 1) {
    result += `${scope} ${parts[i].trim()}`;
    if (parts[i + 1]) {
      result += ', ';
    }
  }
  return result;
}

function nestedSelector(nested, parent) {
  const parents = parent.split(separator);
  const children = nested.split(separator);
  let result = '';
  for (let i = 0; i < parents.length; i += 1) {
    for (let j = 0; j < children.length; j += 1) {
      if (result) {
        result += ', ';
      }
      // Replace every & by the parent, or put the parent in front.
      result +=
        children[j].indexOf('&') !== -1
          ? children[j].replace(/&/g, parents[i])
          : `${parents[i]} ${children[j]}`;
    }
  }
  return result;
}

// ---------------------------------------------------------------------------------------------------------------------
// Rules. A list is what JSS calls a RuleList: the rules of a sheet, of an @media block, of @keyframes or of @global.

function newList(parent, isScoped) {
  return { parent, scoped: isScoped, map: {}, raw: {}, index: [], counter: 0 };
}

// What JSS hands to a rule as its options, as far as they decide anything: where the rule is, whether it gets a
// class name, the selector it was given. Always the same six, so that the engine underneath sees one kind of object.
function ruleOptions(parent, isScoped, name, selector, index, nestingLevel) {
  return { parent, scoped: isScoped, name, selector, index, nestingLevel };
}

// A rule with declarations: a style rule, a step of @keyframes, @font-face or @viewport.
function newRule(type, key, o, decl) {
  return {
    type,
    key,
    o,
    decl,
    style: decl, // what is written out, once the rule is processed
    props: null, // the names in `style`, in the order in which they are written
    values: undefined, // the values that are functions of props
    selector: undefined,
    id: undefined,
    fn: undefined, // the rule itself, where it is a function of props
    frame: false, // a step of @keyframes
    done: false,
  };
}

// A rule without: a block of rules (@media, @supports, @keyframes, @global), or @import, @charset and @namespace.
function newBlock(type, key, o) {
  return {
    type,
    key,
    o,
    style: undefined,
    fn: undefined,
    done: false,
    rules: undefined, // the list of a block
    rule: undefined, // the one rule of "@global selector"
    at: undefined,
    name: undefined,
    id: undefined,
    query: undefined,
    value: undefined,
  };
}

function fill(sheet, rule, rules, framesOf) {
  const list = newList(rule, rule.o.scoped);
  rule.rules = list;
  // eslint-disable-next-line guard-for-in
  for (const name in rules) {
    // The steps of @keyframes are given the options of the @keyframes rule, its name included.
    const o = framesOf
      ? ruleOptions(
          rule,
          framesOf.scoped,
          framesOf.name,
          framesOf.selector,
          framesOf.index,
          framesOf.nestingLevel,
        )
      : ruleOptions(rule, list.scoped, name, undefined, undefined, undefined);
    add(sheet, list, name, rules[name], o);
  }
  processAll(sheet, list);
  return rule;
}

function create(sheet, key, decl, o) {
  if (typeof decl === 'function') {
    sheet.dynamic = true;
    const rule = create(sheet, key, {}, o);
    rule.fn = decl;
    return rule;
  }
  const { parent } = o;
  if (key) {
    if (key === '@global') {
      return fill(sheet, newBlock('global', key, o), decl);
    }
    if (key[0] === '@' && key.substr(0, 8) === '@global ') {
      const rule = newBlock('global', key, o);
      const selector = key.substr(8);
      rule.rule = create(
        sheet,
        selector,
        decl === undefined ? {} : decl,
        ruleOptions(rule, o.scoped, selector, o.selector, o.index, o.nestingLevel),
      );
      if (rule.rule) {
        processRule(sheet, rule.rule);
      }
      return rule;
    }
    if (parent.type === 'global' || (parent.o.parent && parent.o.parent.type === 'global')) {
      o.scoped = false;
    }
    if (!o.selector && o.scoped === false) {
      o.selector = key;
    }
    if (o.scoped === false) {
      // A selector or keyframes under @global: it holds for the whole page, not only for who uses this sheet.
      sheet.global = true;
    }
  }
  if (!(key[0] === '@' || parent.type === 'keyframes')) {
    const rule = newRule('style', key, o, decl);
    if (o.selector) {
      rule.selector = o.selector;
    } else if (o.scoped !== false) {
      rule.id = sheet.generateId(rule, sheet);
      rule.selector = `.${escape(rule.id)}`;
    }
    return rule;
  }
  if (/@container|@media|@supports\s+/.test(key)) {
    const at = key.match(/@([\w-]+)/);
    const rule = newBlock('conditional', key, o);
    rule.query = o.name || `@${at ? at[1] : 'unknown'}`;
    return fill(sheet, rule, decl);
  }
  if (/@keyframes\s+/.test(key)) {
    const named = key.match(/@keyframes\s+([\w-]+)/);
    const rule = newBlock('keyframes', '', o);
    rule.at = '@keyframes';
    rule.name = named && named[1] ? named[1] : 'noname';
    rule.key = `keyframes-${rule.name}`;
    rule.id = o.scoped === false ? rule.name : escape(sheet.generateId(rule, sheet));
    return fill(sheet, rule, decl, o);
  }
  if (parent.type === 'keyframes') {
    const rule = newRule('style', key, o, decl);
    rule.frame = true;
    return rule;
  }
  if (/@font-face/.test(key)) {
    const rule = newRule('font-face', key, o, decl);
    rule.at = '@font-face';
    sheet.global = true;
    return rule;
  }
  if (key === '@viewport' || key === '@-ms-viewport') {
    sheet.global = true;
    return newRule('viewport', key, o, decl);
  }
  if (key === '@charset' || key === '@import' || key === '@namespace') {
    sheet.global = true;
    const rule = newBlock('simple', key, o);
    rule.value = decl;
    return rule;
  }
  if (process.env.NODE_ENV !== 'production' && key[0] === '@') {
    console.warn(`Material-UI: Unknown rule ${key}.`);
  }
  return null;
}

/** Makes the rule `name` and puts it into `list`, at `o.index` or at the end. */
function add(sheet, list, name, decl, o) {
  let key = name;
  // Rules are looked up by `$name` only, and such a name is made of letters, digits, _ and -. The names of nested
  // rules have an & in them: nothing refers to them, and no two of them can be the same, so they are not kept.
  const nested = name.indexOf('&') !== -1;
  if (!nested) {
    // The same name twice comes from rules that add rules: @media or @global inside two rules.
    if (name in list.raw) {
      key = `${name}-d${list.counter}`;
      list.counter += 1;
    }
    list.raw[key] = decl;
  }
  if (key in sheet.classes) {
    // A rule inside @media that is named like a rule of the sheet is that rule, there.
    o.selector = `.${escape(sheet.classes[key])}`;
  }
  const rule = create(sheet, key, decl, o);
  if (!rule) {
    return null;
  }
  if (!nested) {
    list.map[rule.key] = rule;
  }
  if (rule.type === 'style' && !rule.frame) {
    if (rule.id) {
      sheet.classes[rule.key] = rule.id;
    } else if (word.test(rule.selector)) {
      // A selector that is one word, as in @global, can be referred to as well.
      list.map[rule.selector] = rule;
    }
  } else if (rule.type === 'keyframes') {
    sheet.keyframes[rule.name] = rule.id;
  }
  if (o.index === undefined || o.index >= list.index.length) {
    list.index.push(rule);
  } else {
    list.index.splice(o.index, 0, rule);
  }
  return rule;
}

/** Adds a rule to what holds rules: the sheet, an @media block or @global. As JSS does, it is processed at once. */
function addTo(sheet, container, name, decl, o) {
  if (!container.rules || container.type === 'keyframes') {
    throw new TypeError(
      `Material-UI: "${name}" cannot be nested in ${container.key || 'this rule'}.`,
    );
  }
  const rule = add(sheet, container.rules, name, decl, o);
  if (rule) {
    processRule(sheet, rule);
  }
  return rule;
}

function processAll(sheet, list) {
  const rules = list.index.slice(0);
  for (let i = 0; i < rules.length; i += 1) {
    processRule(sheet, rules[i]);
  }
}

function processRule(sheet, rule) {
  if (rule.done) {
    return;
  }
  if (rule.type === 'keyframes' && sheet.prefix) {
    rule.at = sheet.prefix.keyframes(rule.at);
  }
  if (rule.style) {
    processStyle(sheet, rule, rule.style, true);
  }
  rule.done = true;
}

/**
 * Everything the plugins did to a style, in their order, in one pass. Sets rule.style and rule.props, the names in the
 * order in which they are written.
 *
 * `first` is false when a rule that is a function is filled in again: JSS then looks for nested rules, but no longer
 * for @global.
 */
function processStyle(sheet, rule, decl, first) {
  if (rule.type !== 'style') {
    // @font-face and @viewport: camelCase to hyphens, and that is all.
    if (Array.isArray(decl)) {
      rule.style = decl.map(hyphenated);
      return;
    }
    const plain = {};
    // eslint-disable-next-line guard-for-in
    for (const prop in decl) {
      const value = decl[prop];
      if (typeof value === 'function') {
        sheet.dynamic = true;
      } else {
        if (typeof value === 'object' && hasFunction(value)) {
          sheet.dynamic = true;
        }
        plain[prop] = value;
      }
    }
    rule.style = hyphenated(plain);
    return;
  }

  const style = {};
  let fallbacks = false;
  let globals;
  let nested;
  let values;
  // eslint-disable-next-line guard-for-in
  for (const prop in decl) {
    const value = decl[prop];
    if (first && prop[0] === '@' && prop.substr(0, 7) === '@global') {
      (globals = globals || []).push(prop);
    } else if (typeof value === 'function' && !rule.fn) {
      // A value that depends on props: not in the sheet that all instances share.
      sheet.dynamic = true;
      (values = values || {})[prop] = value;
    } else if (prop.indexOf('&') !== -1 || prop[0] === '@') {
      (nested = nested || []).push(prop);
    } else {
      const name = prop.indexOf('--') === 0 ? prop : hyphenate(prop);
      if (name === 'fallbacks') {
        fallbacks = true;
        style.fallbacks = value;
      } else if (typeof value === 'object' && value !== null) {
        if (!Array.isArray(value) && hasFunction(value)) {
          sheet.dynamic = true;
        }
        style[name] = unit(name, clone(value));
      } else {
        style[name] = typeof value === 'number' ? unit(name, value) : value;
      }
    }
  }

  const { o } = rule;
  if (globals) {
    // @global inside a rule: its rules go to the sheet, with this rule's selector in front. They take this rule's
    // options with them, which is what JSS does.
    const all = decl['@global'];
    if (all) {
      // eslint-disable-next-line guard-for-in
      for (const name in all) {
        const selector = scoped(name, rule.selector);
        addTo(
          sheet,
          sheet,
          name,
          all[name],
          ruleOptions(o.parent, o.scoped, o.name, selector, o.index, o.nestingLevel),
        );
      }
    }
    for (let i = 0; i < globals.length; i += 1) {
      if (globals[i] !== '@global' || !all) {
        const selector = scoped(globals[i].substr(7), rule.selector);
        addTo(
          sheet,
          sheet,
          selector,
          decl[globals[i]],
          ruleOptions(o.parent, o.scoped, o.name, selector, o.index, o.nestingLevel),
        );
      }
    }
  }

  if (nested) {
    // Nested rules and nested @media become rules of their own, right behind this one, in the order they are written.
    const container = o.parent;
    if (!container.rules || container.type === 'keyframes') {
      throw new TypeError(
        `Material-UI: "${nested[0]}" cannot be nested in ${container.key || 'this rule'}.`,
      );
    }
    const level = o.nestingLevel === undefined ? 1 : o.nestingLevel + 1;
    let index = container.rules.index.indexOf(rule);
    const refer = (match, key) => {
      const other = container.rules.map[key] || sheet.rules.map[key];
      if (other) {
        return other.selector;
      }
      if (process.env.NODE_ENV !== 'production') {
        console.warn(
          `Material-UI: Could not find the rule "${key}" that ${rule.key} refers to${
            sheet.options.name ? ` in ${sheet.options.name}` : ''
          }.`,
        );
      }
      return key;
    };
    for (let i = 0; i < nested.length; i += 1) {
      const prop = nested[i];
      index += 1;
      if (prop.indexOf('&') !== -1) {
        const selector = nestedSelector(prop, rule.selector).replace(reference, refer);
        const name = `${rule.key}-${prop}`;
        addTo(
          sheet,
          container,
          name,
          decl[prop],
          ruleOptions(container, o.scoped, name, selector, index, level),
        );
      } else {
        const inside = addTo(
          sheet,
          container,
          prop,
          {},
          ruleOptions(container, o.scoped, prop, o.selector, index, level),
        );
        if (!inside) {
          throw new TypeError(
            `Material-UI: "${prop}" cannot be nested in a rule${rule.key ? ` (${rule.key})` : ''}.`,
          );
        }
        if (!inside.rules || inside.type === 'keyframes') {
          throw new TypeError(
            `Material-UI: "${prop}" cannot be nested in a rule${rule.key ? ` (${rule.key})` : ''}.`,
          );
        }
        addTo(
          sheet,
          inside,
          rule.key,
          decl[prop],
          ruleOptions(inside, inside.rules.scoped, rule.key, rule.selector, undefined, undefined),
        );
      }
    }
  }

  if (fallbacks) {
    const given = style.fallbacks;
    let copy = given;
    if (given) {
      copy = Array.isArray(given)
        ? given.map((fallback) => hyphenated(clone(fallback)))
        : hyphenated(clone(given));
    }
    style.fallbacks = unit('fallbacks', copy);
  }
  let props = Object.keys(style);
  if (sheet.prefix && prefixed(style, props, sheet.prefix)) {
    // A property got another name.
    props = Object.keys(style);
  }
  if (props.length > 1) {
    props.sort(byLength);
  }
  if ('animation-name' in style) {
    style['animation-name'] = withKeyframes(style['animation-name'], sheet.keyframes);
  }
  if ('animation' in style) {
    style.animation = withKeyframes(style.animation, sheet.keyframes);
  }
  rule.style = style;
  rule.props = props;
  rule.values = values;
}

// ---------------------------------------------------------------------------------------------------------------------
// Rules that depend on props. JSS keeps them in a sheet of their own (`link: true`) and fills them in afterwards.

function setValue(sheet, rule, prop, given) {
  const { style } = rule;
  if (given === undefined) {
    return;
  }
  if (prop.indexOf('--') !== 0) {
    const name = hyphenate(prop);
    if (name !== prop) {
      setValue(sheet, rule, name, given);
      return;
    }
  }
  if (style[prop] === given) {
    return;
  }
  let value = unit(prop, clone(given));
  if (sheet.prefix) {
    value = sheet.prefix.value(prop, toCssValue(value)) || value;
  }
  if (prop === 'animation' || prop === 'animation-name') {
    value = withKeyframes(value, sheet.keyframes);
  }
  const defined = prop in style;
  if (value == null || value === false) {
    if (defined) {
      delete style[prop];
      rule.props.splice(rule.props.indexOf(prop), 1);
    }
  } else {
    style[prop] = value;
    if (!defined) {
      rule.props.push(prop);
    }
  }
}

function update(sheet, list, data) {
  // The list grows while it is walked: a rule made by a function can bring nested rules.
  for (let i = 0; i < list.index.length; i += 1) {
    const rule = list.index[i];
    if (rule.rules) {
      update(sheet, rule.rules, data);
    } else if (rule.type === 'style') {
      if (rule.fn) {
        rule.decl = rule.fn(data) || {};
        processStyle(sheet, rule, rule.decl, false);
        // What a function leaves empty is taken out, also `false`, which a rule that is written out keeps.
        const { style } = rule;
        rule.props = rule.props.filter((prop) => {
          const keep = style[prop] !== null && style[prop] !== false;
          if (!keep) {
            delete style[prop];
          }
          return keep;
        });
      }
      if (rule.values) {
        // eslint-disable-next-line guard-for-in
        for (const prop in rule.values) {
          setValue(sheet, rule, prop, rule.values[prop](data));
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Text.

function block(selector, style, props, indent, allowEmpty) {
  if (!style) {
    return '';
  }
  let pad = '';
  for (let i = selector ? -1 : 0; i < indent; i += 1) {
    pad += '  ';
  }
  let result = '';
  const { fallbacks } = style;
  if (fallbacks) {
    const all = Array.isArray(fallbacks) ? fallbacks : [fallbacks];
    for (let i = 0; i < all.length; i += 1) {
      // eslint-disable-next-line guard-for-in
      for (const prop in all[i]) {
        const value = all[i][prop];
        if (value != null) {
          result += `${result ? '\n' : ''}${pad}${prop}: ${toCssValue(value)};`;
        }
      }
    }
  }
  if (props) {
    for (let i = 0; i < props.length; i += 1) {
      const value = style[props[i]];
      if (value != null && props[i] !== 'fallbacks') {
        result += `${result ? '\n' : ''}${pad}${props[i]}: ${
          typeof value === 'string' ? value : toCssValue(value)
        };`;
      }
    }
  } else {
    // eslint-disable-next-line guard-for-in
    for (const prop in style) {
      const value = style[prop];
      if (value != null && prop !== 'fallbacks') {
        result += `${result ? '\n' : ''}${pad}${prop}: ${toCssValue(value)};`;
      }
    }
  }
  if ((!result && !allowEmpty) || !selector) {
    return result;
  }
  pad = pad.slice(2);
  return `${pad}${selector} {${result ? `\n${result}\n` : ''}${pad}}`;
}

const INSIDE = { indent: 1, children: true };
// True while the rules are written for the document, one by one, instead of as one text.
let inserting = false;

function text(sheet, rule, options) {
  let o = options;
  switch (rule.type) {
    case 'style':
      return block(
        rule.frame ? rule.key : rule.selector,
        rule.style,
        rule.props,
        o && o.indent !== undefined ? o.indent : 0,
        sheet.link,
      );
    case 'conditional':
    case 'keyframes': {
      // What is passed on is given an indent here and keeps it: JSS does the same, and so its text is indented
      // from the first of these on when a registry prints several sheets with one set of options.
      if (o === undefined) {
        o = INSIDE;
      } else {
        if (o.indent == null) {
          o.indent = 1;
        }
        if (o.children == null) {
          o.children = true;
        }
      }
      const head = rule.type === 'keyframes' ? `${rule.at} ${rule.id}` : rule.query;
      if (o.children === false) {
        return `${head} {}`;
      }
      const children = textOf(sheet, rule.rules, o);
      if (rule.type === 'keyframes') {
        return `${head} {${children ? `\n${children}\n` : ''}}`;
      }
      if (children) {
        return `${head} {\n${children}\n}`;
      }
      return inserting ? `${head} {}` : '';
    }
    case 'font-face':
      if (Array.isArray(rule.style)) {
        let result = '';
        for (let i = 0; i < rule.style.length; i += 1) {
          result += block(rule.at, rule.style[i], null, 0);
          if (rule.style[i + 1]) {
            result += '\n';
          }
        }
        return result;
      }
      return block(rule.at, rule.style, null, o && o.indent !== undefined ? o.indent : 0);
    case 'viewport':
      return block(rule.key, rule.style, null, o && o.indent !== undefined ? o.indent : 0);
    case 'simple':
      if (Array.isArray(rule.value)) {
        let result = '';
        for (let i = 0; i < rule.value.length; i += 1) {
          result += `${rule.key} ${rule.value[i]};`;
          if (rule.value[i + 1]) {
            result += '\n';
          }
        }
        return result;
      }
      return `${rule.key} ${rule.value};`;
    default:
      // @global
      if (rule.rules) {
        return textOf(sheet, rule.rules, o);
      }
      return rule.rule ? text(sheet, rule.rule, o) : '';
  }
}

function textOf(sheet, list, options) {
  let result = '';
  for (let i = 0; i < list.index.length; i += 1) {
    const rule = list.index[i];
    const css =
      rule.type === 'style' && options === undefined
        ? block(rule.frame ? rule.key : rule.selector, rule.style, rule.props, 0, sheet.link)
        : text(sheet, rule, options);
    // No need for an empty rule, except where rules are filled in later.
    if (css || sheet.link) {
      if (result) {
        result += '\n';
      }
      result += css;
    }
  }
  return result;
}

/** One text per rule that goes into the document, for a sheet whose rules are inserted one by one. */
function inserts(sheet, list, all) {
  for (let i = 0; i < list.index.length; i += 1) {
    const rule = list.index[i];
    if (rule.type === 'global' && rule.rules) {
      inserts(sheet, rule.rules, all);
    } else {
      const css = text(sheet, rule);
      if (css) {
        all.push(css);
      }
    }
  }
  return all;
}

// ---------------------------------------------------------------------------------------------------------------------

/**
 * The sheet for `styles`.
 *
 * `options` is what makeStyles gives to a sheet: name, classNamePrefix, theme, link and the rest; class names come
 * from `options.generateId(rule, sheet)`, which reads `rule.key` and `sheet.options`. With `link`, the rules are the
 * ones that depend on props, and `sheet.update(data)` fills them in.
 *
 * The result has the class names (`classes`), the names of the keyframes, whether a function was met (`dynamic`),
 * whether a rule reaches beyond the elements that carry the sheet's class names (`global`: @global, @font-face,
 * @import), `toString()` for the CSS and, for a sheet with `link`, `texts()`: the same rule by rule, as the document
 * takes them.
 */
export default function compile(styles, options) {
  const sheet = {
    options,
    classes: {},
    keyframes: {},
    generateId: options.generateId,
    link: Boolean(options.link),
    prefix: prefixer(),
    dynamic: false,
    global: false,
    update(data) {
      update(sheet, sheet.rules, data);
      return sheet;
    },
    toString(printing) {
      return textOf(sheet, sheet.rules, printing);
    },
    texts() {
      inserting = true;
      try {
        return inserts(sheet, sheet.rules, []);
      } finally {
        inserting = false;
      }
    },
  };
  // A sheet is its own parent, and the parent of its rules: that is how a rule knows where to add another.
  sheet.o = { parent: sheet };
  sheet.rules = newList(sheet, options.scoped);
  // eslint-disable-next-line guard-for-in
  for (const name in styles) {
    add(
      sheet,
      sheet.rules,
      name,
      styles[name],
      ruleOptions(sheet, options.scoped, name, undefined, undefined, undefined),
    );
  }
  processAll(sheet, sheet.rules);
  return sheet;
}

/** The part of `styles` that depends on props: the functions, with the rules and blocks they are in. */
export function getDynamicStyles(styles) {
  let to = null;
  // eslint-disable-next-line guard-for-in
  for (const key in styles) {
    const value = styles[key];
    if (typeof value === 'function') {
      to = to || {};
      to[key] = value;
    } else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      const extracted = getDynamicStyles(value);
      if (extracted) {
        to = to || {};
        to[key] = extracted;
      }
    }
  }
  return to;
}

export { escape, hasFunction };
