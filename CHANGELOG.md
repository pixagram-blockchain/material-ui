# Changelog

The three packages always carry the same version number.

## 4.14.0 · Style engine

In pixagram.com: the style sheets of the library and the app, 383 with 10,415 rules, take 0.66 s to reach the document
on a slow CPU where they took 1.16 s, and 10 ms instead of 0.70 s when the components that use them have gone and come
back. In use they hold 2.4 MB of memory instead of 8.2; they keep it when their components are gone, where JSS gave all
but 1.3 MB back. The bundle that loads first goes from 924.8 to 911.9 KB (231.3 to 229.5 KB with Brotli). Every sheet
has the same rules as before, in Chromium, WebKit and Firefox, and the app's real screens come out the same
([checks](https://github.com/pixagram-blockchain/material-ui/tree/main/checks)).

- **Style sheets stay.** A sheet is made when its first component renders, and stays in the document for as long as a
  `ThemeProvider` gives its theme out. Until now it left with its last component and was built again from JavaScript
  for the next one: a form dialog alone on a page rebuilt 22 of its 24 sheets at every opening. Nothing is counted per
  component any more.
- **JSS is gone**, with its seven plugins and css-vendor: core depends on 5 packages instead of 13. A compiler written
  for the purpose gives the same CSS, character for character, with the same class names and keyframe names, asked for
  in the same order. It is held against JSS on 20,000 style sheets made at random, in Node and in the three browser
  engines.
- **Vendor prefixes** are decided as css-vendor decided them, by asking the browser: each property and each value once,
  and not at all for values that have no prefixed form in any engine (colours, `var()`, `url()`, transforms).
- **`Box`, and `styled()` with styles that depend on props.** Components whose props give the same styles share one
  class, written once. Until now each of them had a style sheet of its own.

A few sheets still come and go with their components, because their being in the document changes what other elements
look like: those with rules for the whole page (`@global`: `CssBaseline`, `InputBase` and four of the app's), and those
that share a name and with it their class names, as `Button` does with the app's `RainbowButton`, `WebglButtonFlower`
and `WebglButtonPlasma`, all four called `MuiButton`. Nothing in the app imports those three today, so there `Button`'s
sheet stays too. The same goes for a component outside any `ThemeProvider`. These sheets are no longer built again
either: they leave the document and come back as they were.

For whoever uses more of it than pixagram.com does:

- **No JSS plugins.** `StylesProvider`'s `jss` prop is only read for where the sheets go (`jss.options.insertionPoint`,
  which is what `injectFirst` uses too). A plugin given to a JSS instance, `jss-rtl` for one, is not run, which
  development says in the console, and `jssPreset()` answers with an empty list. `jss` is no longer a dependency: the
  TypeScript declarations carry their own `GenerateId` and `StyleSheetFactoryOptions`.
- **Styles that take the name of a Material-UI component** (`{ name: 'MuiButton' }`) are best declared before the
  first component of that name renders, in a module of the first bundle. Declared later, they come and go with their
  components as they should, but the sheet that was there first stays under them.
- **Two `ThemeProvider`s side by side** with different themes give the sheets of Material-UI's components the same
  class names, as before; only a provider inside another one gets names of its own. The sheets of the theme that came
  first stay. Those of the other come and go with their components, behind the first, so that they count while their
  components are there and at no other time.
- **A theme is read once for each style sheet**, for as long as it is given out. A theme changed in place no longer
  reaches a component the next time it appears; give the `ThemeProvider` a new object. (`theme.props` is read at every
  render, as before.)
- **Styles that depend on props are always those of the current props.** JSS kept a value when its function went back
  to `undefined`, and kept the nested rules and media queries that a function had answered with for earlier props.
- **A `Box` has no class to itself**: `MuiBox-root-12` is on every `Box` with that style, and its rule stays when the
  last of them is gone. Sharing takes fewer numbers, so the class names that carry one (`makeStyles-root-12`, `jss12`)
  count lower from there on. A value that changes all the time, like a position while something is dragged, belongs
  in the `style` prop: as a prop of `Box` or of a `styled()` component every new value is a new rule. Development says
  so in the console at 2,000.
- **On a server**, where there is no document, `ServerStyleSheets` gives every element the same rules as before, in
  about a third less time, and keeps nothing from one request to the next.
- **Styles declared while a component renders** (`makeStyles()` inside the component) work as before: a sheet goes
  when the render that replaced it is over. If such styles are given to a new component each time, their sheets stay
  until 2,000 have gathered; from then on new sheets come and go with their components. Development says so in the
  console.
- **A class name generator of your own** (`generateClassName`) makes every sheet come and go with its components, as
  before: nothing says that its names belong to one sheet only. `createGenerateClassName()` with any options is not
  affected.

## 4.13.0 · Weight

In pixagram.com, measured on its production build: the bundle that loads first goes from 999.6 to 923.7 KB (243 to
231 KB with Brotli), and Material-UI's part of it from 257 to 191 KB. Demos, style sheets, positions and the app's real
screens come out the same in every comparison ([checks](https://github.com/pixagram-blockchain/material-ui/tree/main/checks)).

- **One format.** ES modules in current syntax, for the browsers pixagram.com supports. Every address of Material-UI v4
  still works (`…/Button`, `…/styles/withStyles`, `…/Button/Button`), and now leads to the same copy.
- **popper.js is gone**, replaced by `Popper/Positioner`: 7 KB instead of 20, the same positions, a fifth to a third
  less work each time something is placed. `modifiers`, `popperOptions` and `popperRef` stay.
- **react-is, hoist-non-react-statics and prop-types are gone** as well, and so is Babel's runtime.

For whoever uses more of it than pixagram.com does:

- No CommonJS: Node needs a bundler, and so does Jest.
- No `propTypes`: no warnings about wrong props in development. Preact only gives them with `preact/debug`, which
  pixagram.com does not load. The TypeScript declarations are unchanged.
- No `test-utils` (they need enzyme).
- `popperOptions` no longer knows the `auto` placements, the `inner` modifier, and the `x`, `y` and `gpuAcceleration`
  options of `computeStyle`.
- Inside a positioned element with a border, or one that is scrolled, a popper with `disablePortal` now finds the edges
  of the window where they are. popper.js was off by the border or the scroll.

## 4.12.4 · The fork

`@material-ui/core` 4.12.4, `@material-ui/lab` 4.11.3-deprecations.1 and `@material-ui/pickers` 3.3.11 under their new
names, identical to the files npm serves. Core also holds `@material-ui/styles`, `system`, `utils` and `types`.
