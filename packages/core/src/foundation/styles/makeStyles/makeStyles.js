import React from 'react';
import mergeClasses from '../mergeClasses';
import multiKeyStore from './multiKeyStore';
import useTheme from '../useTheme';
import { StylesContext } from '../StylesProvider';
import { increment } from './indexCounter';
import getStylesCreator from '../getStylesCreator';
import noopTheme from '../getStylesCreator/noopTheme';
import compile, { getDynamicStyles } from '../engine/compile';
import {
  attach,
  createOpenSheet,
  createSheet,
  detach,
  forgetRules,
  inBrowser,
  rewrite,
} from '../engine/sheets';
import { forget, keep, remember } from '../engine/lifetime';

// How many styles were declared under each name. Under one name, the classes of Material-UI's own components have
// one name too (MuiButton-root), whichever styles they come from: such sheets reach each other's elements.
const declared = new Map();

// Styles are meant to be declared once, where a module is read. Declared while a component renders, they are new
// styles at every render, and each time their sheet would stay behind with nothing left that could use it. Two limits
// keep that from growing without end: past the first, new sheets no longer stay in the document, they come and go
// with their components; past the second, the sheets that wait outside the document are given up, oldest first.
const MOST = 2000;
let staying = 0;
const waiting = new Set();
let warned = false;

// On a server nothing is counted: every request makes its sheets, none is taken away again, and all of them go with
// the request.
function count(by) {
  if (inBrowser()) {
    staying += by;
  }
}

// What the class names of the sheets that stay begin with, where it is not a number that tells them apart. The styles
// of a Material-UI component have the same names under every theme that is not nested in another (MuiButton-root):
// next to a sheet that stays, a second one with its names comes and goes with its components, so that it is not there
// to be seen when they are not.
const taken = new Map();

/** "MuiButton-" for a sheet whose class names are those of every sheet of its styles, or null. */
function sharedBeginning(name, classes) {
  if (!name || name.indexOf('Mui') !== 0) {
    return null;
  }
  // eslint-disable-next-line guard-for-in
  for (const key in classes) {
    const className = classes[key];
    // Not the name of a state (Mui-disabled), which the sheets of all components share and leave empty.
    if (className.length !== key.length + 4 || className.indexOf('Mui-') !== 0) {
      return className.slice(-key.length) === key ? className.slice(0, -key.length) : null;
    }
  }
  return null;
}

function claim(entry, name) {
  const beginning = sharedBeginning(name, entry.classes);
  if (beginning !== null) {
    if (taken.has(beginning)) {
      return false;
    }
    taken.set(beginning, entry);
    entry.claimed = beginning;
  }
  return true;
}

function unclaim(entry) {
  if (entry.claimed !== null && taken.get(entry.claimed) === entry) {
    taken.delete(entry.claimed);
  }
}

// The classes of a sheet together with the `classes` a component was given: the same two always give the same object,
// so that a component which is handed it again does not see a change.
const merged = new WeakMap();

function withClassesProp(classes, given, Component) {
  if (!given) {
    return classes;
  }
  if (typeof given !== 'object') {
    // An error: mergeClasses says so and leaves the classes as they are.
    return mergeClasses({ baseClasses: classes, newClasses: given, Component });
  }
  let known = merged.get(classes);
  if (!known) {
    known = new WeakMap();
    merged.set(classes, known);
  }
  let both = known.get(given);
  if (!both) {
    both = mergeClasses({ baseClasses: classes, newClasses: given, Component });
    known.set(given, both);
  }
  return both;
}

// The names JSS gave by itself where a provider handed out no class name generator: "MuiButtonroot-0-1-5".
let unnamed = 0;

function generateIdLikeJss(rule, sheet) {
  unnamed += 1;
  return `${sheet.options.classNamePrefix || ''}${rule.key}-0-1-${unnamed}`;
}
generateIdLikeJss.ownNames = true;

/** Into the document, and into the registry of the provider, if it has one. */
function show(sheet, sheetsRegistry) {
  attach(sheet);
  if (sheetsRegistry) {
    sheetsRegistry.add(sheet);
  }
}

function hide(sheet, sheetsRegistry) {
  detach(sheet);
  if (sheetsRegistry) {
    sheetsRegistry.remove(sheet);
  }
}

/**
 * What is made, once, for a pair of styles and theme: the sheet, and what its styles need from props, if anything.
 * It lasts for as long as the theme is in use. Whether its sheet is in the document all that time is another matter:
 * see `stays`.
 */
function createEntry(stylesCreator, theme, stylesOptions, name, provided) {
  const options = {
    ...stylesCreator.options,
    ...stylesOptions,
    theme,
    flip: typeof stylesOptions.flip === 'boolean' ? stylesOptions.flip : theme.direction === 'rtl',
  };
  options.generateId =
    options.serverGenerateClassName || options.generateClassName || generateIdLikeJss;
  const { sheetsCache, sheetsManager, sheetsRegistry } = stylesOptions;

  let sheet;
  if (sheetsCache) {
    sheet = multiKeyStore.get(sheetsCache, stylesCreator, theme);
  }
  const styles = stylesCreator.create(theme, name);
  if (!sheet) {
    sheet = createSheet(styles, { link: false, ...options });
    if (sheetsCache) {
      multiKeyStore.set(sheetsCache, stylesCreator, theme, sheet);
    }
  }

  const entry = {
    sheet,
    options,
    classes: sheet.classes,
    dynamicStyles: sheet.dynamic ? getDynamicStyles(styles) : null,
    shared: null,
    claimed: null,
    gone: false,
    // Whether the sheet stays in the document when no component uses it.
    //
    // It can if it has nothing to say then: all its rules are about elements that carry its own class names, and no
    // other sheet has those names. That is nearly every sheet. It cannot
    // - if it has rules for the whole page (@global, @font-face),
    // - if its styles share their name with other styles, which gives both the same class names (MuiButton-root),
    // - if a sheet that stays has its class names: the same styles under a second theme that is not nested,
    // - if its theme comes from no ThemeProvider: the same styles then give the same class names with every such
    //   theme and with the theme of the first provider, and no provider says when the theme is no longer needed,
    // - or if the class names come from a generator we know nothing about.
    // Such a sheet is in the document exactly while a component uses it, as every sheet was with JSS, because its
    // being there changes what other elements look like.
    stays: false,
    // The components that are counted in and out, and those that are not and were last seen with this sheet.
    users: 0,
    held: 0,
    kept: false,
    shown: false,
    show() {
      if (!entry.shown) {
        entry.shown = true;
        waiting.delete(entry);
        show(sheet, sheetsRegistry);
        if (entry.shared) {
          show(entry.shared.sheet, sheetsRegistry);
        }
      }
    },
    hide() {
      if (entry.shown) {
        entry.shown = false;
        hide(sheet, sheetsRegistry);
        if (entry.shared) {
          hide(entry.shared.sheet, sheetsRegistry);
        }
      }
    },
    use() {
      entry.users += 1;
      entry.show();
    },
    release() {
      entry.users -= 1;
      if (entry.users === 0 && !entry.stays && !entry.gone) {
        // Out of the document, not out of memory: the next component that needs the sheet gets it back without
        // the styles being read again.
        entry.hide();
        waiting.add(entry);
        if (waiting.size > MOST) {
          waiting.values().next().value.remove();
        }
      }
    },
    // For a component that is not counted. Its sheet has to be there for as long as nothing says otherwise, also a
    // sheet that would rather go with its last component: that one is kept in place for the time being.
    hold() {
      entry.held += 1;
      if (!entry.stays) {
        entry.stays = true;
        entry.kept = true;
        count(1);
        entry.show();
      }
    },
    // A component that is not counted has moved on to another sheet. When all of them have, and nothing is counted
    // either, no component is left that this one is for. It goes once the render that moved them is over: until
    // then the page still shows what was there before.
    letGo() {
      entry.held -= 1;
      if (entry.held === 0 && !entry.gone) {
        if (entry.kept) {
          entry.kept = false;
          entry.stays = false;
          count(-1);
        }
        if (entry.users === 0) {
          Promise.resolve().then(() => {
            if (entry.held === 0 && entry.users === 0) {
              entry.remove();
            }
          });
        }
      }
    },
    remove() {
      if (!entry.gone) {
        entry.gone = true;
        entry.hide();
        waiting.delete(entry);
        if (entry.stays) {
          count(-1);
        }
        unclaim(entry);
        forget(theme, entry);
        // Nothing of these styles is left in the manager once their last theme is gone.
        const themes = sheetsManager.get(stylesCreator);
        if (themes && themes.get(theme) === entry) {
          themes.delete(theme);
          if (themes.size === 0) {
            sheetsManager.delete(stylesCreator);
          }
        }
      }
    },
  };
  entry.stays =
    provided &&
    !sheet.global &&
    options.generateId.ownNames === true &&
    !(name && declared.get(name) > 1) &&
    staying < MOST &&
    // On a server no sheet is in the way of another: each request has its own, and prints them once.
    (!inBrowser() || claim(entry, name));
  if (entry.stays) {
    count(1);
  } else if (process.env.NODE_ENV !== 'production' && staying >= MOST && !warned) {
    warned = true;
    console.error(
      [
        `Material-UI: ${MOST} style sheets are being kept, more than an application declares.`,
        'This happens when makeStyles(), withStyles() or styled() is called while a component renders: ' +
          'every render then declares new styles.',
        'Call them once, outside of the component. From here on, new style sheets come and go with their components.',
      ].join('\n'),
    );
  }
  entry.show();
  multiKeyStore.set(sheetsManager, stylesCreator, theme, entry);
  if (sheet.element) {
    // In a document. On a server nothing is taken away again, and nothing has to be remembered.
    remember(theme, entry);
    if (!sheetsRegistry && !sheetsCache && !sheet.link) {
      // Nobody else reads this sheet: all that is needed from here on is its class names, and its text if it can
      // leave the document and come back.
      forgetRules(sheet, !entry.stays);
    }
  }
  return entry;
}

/** The styles that depend on props, with what the functions answer for these props in their place. */
function resolve(dynamicStyles, props) {
  const resolved = {};
  // eslint-disable-next-line guard-for-in
  for (const key in dynamicStyles) {
    const value = dynamicStyles[key];
    resolved[key] = typeof value === 'function' ? value(props) : resolve(value, props);
  }
  return resolved;
}

/** The same styles again, as functions that answer what was resolved. */
function settled(dynamicStyles, resolved) {
  const styles = {};
  // eslint-disable-next-line guard-for-in
  for (const key in dynamicStyles) {
    const value = resolved[key];
    styles[key] =
      typeof dynamicStyles[key] === 'function' ? () => value : settled(dynamicStyles[key], value);
  }
  return styles;
}

/**
 * Classes for styles that depend on props, shared: whoever asks with props that give the same styles gets the same
 * class names, and the rules are written once. Nothing is kept per component.
 */
function sharedClasses(entry, props) {
  let { shared } = entry;
  if (!shared) {
    shared = { sheet: createOpenSheet({ link: true, ...entry.options }), known: new Map() };
    entry.shared = shared;
    if (entry.shown) {
      show(shared.sheet, entry.options.sheetsRegistry);
    }
  }
  const resolved = resolve(entry.dynamicStyles, props);
  const key = JSON.stringify(resolved);
  let classes = shared.known.get(key);
  if (!classes) {
    const rules = compile(settled(entry.dynamicStyles, resolved), shared.sheet.options).update(
      props,
    );
    shared.sheet.insert(rules.texts());
    classes = mergeClasses({ baseClasses: entry.classes, newClasses: rules.classes });
    shared.known.set(key, classes);
    if (process.env.NODE_ENV !== 'production' && shared.known.size === MOST) {
      console.error(
        [
          `Material-UI: the props of a styled component (${entry.options.classNamePrefix}) ` +
            `gave ${MOST} different styles.`,
          'Each of them is a class, and its rule stays in the document.',
          'A value that changes all the time, like a position while something is dragged, ' +
            'belongs in the `style` prop.',
        ].join('\n'),
      );
    }
  }
  return classes;
}

/**
 * A sheet of its own for one component, for styles that depend on props: its rules are written again when the props
 * change, and its class names stay. This is what JSS did for every such component.
 */
function createInstance(entry, props) {
  const { generateId } = entry.options;
  const names = [];
  let asked = 0;
  // Writing the rules again must not ask for new class names.
  const options = {
    link: true,
    ...entry.options,
    generateId(rule, sheet) {
      if (asked === names.length) {
        names.push(generateId(rule, sheet));
      }
      asked += 1;
      return names[asked - 1];
    },
  };
  const sheet = createSheet(entry.dynamicStyles, options);
  sheet.update(props);
  const { sheetsRegistry } = entry.options;
  show(sheet, sheetsRegistry);
  return {
    classes: mergeClasses({ baseClasses: entry.classes, newClasses: sheet.classes }),
    update(next) {
      asked = 0;
      const again = compile(entry.dynamicStyles, options).update(next);
      sheet.rules = again.rules;
      sheet.keyframes = again.keyframes;
      rewrite(sheet);
    },
    remove() {
      hide(sheet, sheetsRegistry);
    },
  };
}

function useSynchronousEffect(func, values) {
  const key = React.useRef([]);
  let output;

  // Store "generation" key. Just returns a new object every time
  const currentKey = React.useMemo(() => ({}), values); // eslint-disable-line react-hooks/exhaustive-deps

  // "the first render", or "memo dropped the value"
  if (key.current !== currentKey) {
    key.current = currentKey;
    output = func();
  }

  React.useEffect(
    () => () => {
      if (output) {
        output();
      }
    },
    [currentKey], // eslint-disable-line react-hooks/exhaustive-deps
  );
}

const noClasses = {};

// Whether a component is counted in and out of its sheet (see useStyles).
const NO = 0;
const YES = 1;
const WITH_OWN_SHEET = 2;

function makeStylesWith(stylesOrCreator, options, share) {
  const {
    // alias for classNamePrefix, if provided will listen to theme (required for theme.overrides)
    name,
    // Help with debuggability.
    classNamePrefix: classNamePrefixOption,
    Component,
    defaultTheme = noopTheme,
    ...stylesOptions2
  } = options;
  const stylesCreator = getStylesCreator(stylesOrCreator);
  const classNamePrefix = name || classNamePrefixOption || 'makeStyles';
  stylesCreator.options = {
    index: increment(),
    name,
    meta: classNamePrefix,
    classNamePrefix,
  };
  if (name) {
    declared.set(name, (declared.get(name) || 0) + 1);
  }
  const hasOptions = Object.keys(stylesOptions2).length > 0;

  // What the last call found, for the next one: most of the time it asks for the same.
  let lastContext;
  let lastOptions;
  let lastTheme;
  let lastEntry;
  let lastKept;

  const useEntry = () => {
    const contextTheme = useTheme();
    const theme = contextTheme || defaultTheme;
    const context = React.useContext(StylesContext);
    let stylesOptions = context;
    if (hasOptions) {
      if (context !== lastContext) {
        lastContext = context;
        lastOptions = { ...context, ...stylesOptions2 };
      }
      stylesOptions = lastOptions;
    }
    if (stylesOptions.disableGeneration) {
      return null;
    }
    if (contextTheme === null && lastKept !== theme) {
      // Used without a ThemeProvider: no provider will say when this theme is no longer needed.
      lastKept = theme;
      keep(theme);
    }
    if (
      lastEntry &&
      !lastEntry.gone &&
      lastEntry.context === stylesOptions &&
      lastTheme === theme
    ) {
      return lastEntry;
    }
    let entry = multiKeyStore.get(stylesOptions.sheetsManager, stylesCreator, theme);
    if (!entry || entry.gone) {
      entry = createEntry(stylesCreator, theme, stylesOptions, name, contextTheme !== null);
    }
    entry.context = stylesOptions;
    lastTheme = theme;
    lastEntry = entry;
    return entry;
  };

  const useStyles = (props = {}) => {
    const entry = useEntry();
    let classes = noClasses;

    // Whether this component is counted in and out, decided when it renders for the first time and kept, because
    // the hooks below depend on it. Most components are not: their sheet stays, and nothing in it depends on props.
    const mine = React.useRef(null);
    if (mine.current === null) {
      let counted = NO;
      if (entry) {
        if (entry.dynamicStyles !== null && !share) {
          counted = WITH_OWN_SHEET;
        } else if (!entry.stays) {
          counted = YES;
        }
      }
      mine.current = { counted, entry: null };
    }
    const { counted } = mine.current;

    if (counted !== NO) {
      // What JSS did for every component: in while it renders for the first time, out when it is gone.
      /* eslint-disable react-hooks/rules-of-hooks */
      const instance = React.useRef(null);
      const shouldUpdate = React.useRef(false);

      useSynchronousEffect(() => {
        if (!entry) {
          instance.current = null;
          return undefined;
        }
        entry.use();
        // Styles that depend on props: a sheet for this component alone.
        const current =
          counted === WITH_OWN_SHEET && entry.dynamicStyles ? createInstance(entry, props) : null;
        shouldUpdate.current = false;
        instance.current = current;
        return () => {
          if (current) {
            current.remove();
          }
          entry.release();
        };
      }, [entry]);

      if (counted === WITH_OWN_SHEET) {
        React.useEffect(() => {
          if (shouldUpdate.current && instance.current) {
            instance.current.update(props);
          }
          shouldUpdate.current = true;
        });
      }
      /* eslint-enable react-hooks/rules-of-hooks */

      if (instance.current) {
        classes = instance.current.classes;
      } else if (entry) {
        classes = entry.dynamicStyles ? sharedClasses(entry, props) : entry.classes;
      }
    } else if (entry) {
      // Not counted. What is remembered is the sheet the component was last seen with: when that changes, with the
      // theme, the provider or the styles themselves, the one before has one component less to be there for.
      const last = mine.current.entry;
      if (last !== entry) {
        mine.current.entry = entry;
        // Also when the sheet is one that would go with its last component: nothing says when this one goes.
        entry.hold();
        if (last) {
          last.letGo();
        }
      }
      classes = entry.dynamicStyles ? sharedClasses(entry, props) : entry.classes;
    }

    classes = entry ? withClassesProp(classes, props.classes, Component) : props.classes || {};
    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line react-hooks/rules-of-hooks
      React.useDebugValue(classes);
    }

    return classes;
  };

  return useStyles;
}

export default function makeStyles(stylesOrCreator, options = {}) {
  return makeStylesWith(stylesOrCreator, options, false);
}

/**
 * For styles that are one function of props, as `styled()` makes them: components whose props give the same styles
 * share a class, instead of each having a sheet.
 */
export function makeSharedStyles(stylesOrCreator, options = {}) {
  return makeStylesWith(stylesOrCreator, options, true);
}
