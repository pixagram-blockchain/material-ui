# Changelog

The three packages always carry the same version number.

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
