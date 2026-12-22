# Optimisation plan

How the fork goes from "Material-UI v4 under another name" to a library built for pixagram.com, one release at a
time, without a visible change along the way.

Every number here was measured on 22 December 2026 on the production build of `pixagram-blockchain.github.io`
(commit c237b4e), in Chromium. "Slow CPU" is Chrome's 4× slowdown, roughly a mid-range phone. "Prototype" is a
throwaway version of four of the changes below, written to find out what they are worth; none of it is in this
repository.

## 1. What it costs today

**Size.** Material-UI and the packages it brings are 257 KB of the 1,000 KB start-up bundle (minified).

| In the start-up bundle | KB, minified |
| --- | --- |
| Core components | 158 |
| JSS and its plugins, css-vendor | 32 |
| popper.js | 20 |
| Icons | 19 |
| styles, system, utils | 15 |
| react-transition-group, react-is, prop-types and other small ones | 12 |

The core is bundled in two formats. `@material-ui/core/styles/withStyles`, which 124 files import, resolves to the
CommonJS build, while the components use the ES build: 25 KB exist twice.

**Work per component.** Preact renders far more components than there are elements on screen.

| To mount one | Components rendered | Elements |
| --- | --- | --- |
| `Typography` | 2 | 1 |
| Icon | 4 | 2 |
| `ButtonBase` | 10 | 2 |
| `IconButton` with its icon | 16 | 5 |
| The same inside a `Tooltip` | 26 | 5 |
| Feed card (`PaperCard`) | 122 | 48 |

Where they come from: every component is two, a `withStyles` wrapper and the component itself, and icons add two more
layers; every button renders a second time after mounting, only to add its ripple; every tooltip renders a second time
to remember its anchor.

**Style sheets.** A sheet is removed when its last user unmounts and rebuilt from JavaScript at the next opening.
A form dialog alone on a page rebuilds 22 of its 24 sheets every time it opens.

**Listeners.** React listens once, at the root. Preact attaches each handler to the element: 82 listeners per feed
card, 13 of them touch listeners the browser has to consult before it may scroll. One of those covers the whole
artwork.

**What the prototype gave.** Same HTML, and the same computed style on every element of the real card.

| | Today | Prototype | Same HTML, no components |
| --- | --- | --- | --- |
| Components rendered per card | 122 | 60 | 0 |
| Listeners per card, scroll-blocking ones | 82, 13 | 57, 3 | 0 |
| Replacing 4 feed cards, slow CPU | 55 ms | 42 ms | 22 ms |
| Opening a form dialog, slow CPU | 51 ms | 27 ms | |

In the full app the gain is smaller, because the app's own code and the browser take their share: see section 6.

## 2. What must not change

These are the points where a faster version could silently break the app. Each one has a check in section 3.

- **Class names.** The app's own CSS names about 180 `Mui…` classes, in 112 files. They stay, character for character,
  and so do the names of the keyframes, one of which the theme uses.
- **Order of the style sheets.** It decides which rule wins. The app also registers three sheets of its own under the
  name `MuiButton` (`RainbowButton`, `WebglButtonFlower`, `WebglButtonPlasma`).
- **`theme.props` changes in place.** `theme/locale.js` rewrites it when the language changes, so its values are read
  at every render and never cached by theme.
- **Props and exports** of everything the app uses: 93 entry points of core, 12 of lab, 2 of the pickers.
- **React's public API only.** The package imports `react`, and the app decides that this is Preact. No Preact
  internals, so an update of Preact cannot break it.

## 3. Phase 0: the safety net

Built first, run on every push, in GitHub Actions. All of it is in [checks](checks/README.md).

| Check | What it compares |
| --- | --- |
| Upstream's tests | 2,941 tests for core and lab, 84 for the pickers (`npm test`) |
| Changes | every source file against upstream's; lists what we changed (`npm run changes`) |
| Published files | syntax, names, imports, dependencies, and every address the app uses |
| Gallery | 494 demos of Material-UI's documentation, used step by step in Chromium, WebKit and Firefox: elements, attributes, positions, computed styles, focus, style sheets |
| Style sheets | all 383 sheets of the library and the app, rule by rule (10,415 rules), in the three engines |
| Positions | 10,000 poppers per engine against popper.js |
| Render count | components rendered to show and to change 15 typical things; exact, so it can fail a build |
| Size | weight of what the app imports, for the first page and altogether; exact as well |
| Language switch | Material-UI's built-in texts follow the app's language |
| The app itself | its start-up bundle, and 13 recorded screens: HTML, positions and computed style of every element. Takes 20 minutes, so it is started by hand before a release |

The app is not identical from one visit to the next (rotating tagline, idle-time work), so its screens are visited
until one visit with each library is the same.

Timings vary from run to run, so they inform decisions but do not fail a build. Render counts and sizes do.

## 4. The phases

They go from mechanical to delicate. Each phase is one release of the three packages, with the same version number,
and the app can stay on any of them.

### Phase 1 · 4.12.4 · Swap it in · done

Nothing but names: the build was identical to the 1,598 files npm serves.

The pickers were written for core 4.9 and use two names that 4.12 calls deprecated (`fade`, `justify`). That only logs
messages in development; phase 6 fixes it.

### Phase 2 · 4.13 · Weight · done

1. **One modern build.** ES modules only, in current syntax, for the browsers in the app's own `browserslist`. No second
   CommonJS copy, no ES5 helpers. It makes nothing faster by itself.
2. **popper.js out.** Its replacement gives the same positions in 10,000 random cases per engine: anchors, sizes, window
   edges, scrolled pages, fractions of pixels.
3. **Small packages out:** `react-is`, `hoist-non-react-statics`, `prop-types`, Babel's runtime.

| Production build of the app | Before | 4.13 |
| --- | --- | --- |
| Start-up bundle, minified | 999.6 KB | 923.7 KB |
| The same with Brotli | 243 KB | 231 KB |
| Material-UI in it | 257 KB | 191 KB |
| Material-UI in the chunks that load later (with `minSize: 5000`, see the README) | 1,047 KB | 506 KB |

**Gate:** start-up bundle at or under 935 KB. Reached, with every check of section 3 green.

### Phase 3 · 4.14 · Style engine

1. **Sheets stay.** Of the 362 style sheets of the library and the app that the prototype read, only `Box` has values that depend on props.
   The others are attached once per theme and kept, with no bookkeeping per component instance.
2. **JSS out.** A small compiler turns style objects into CSS. A first version, 6 KB against JSS's 32, already gives
   the same rules as JSS on 359 of 361 sheets; the other two differ in the number of a generated keyframe name.
3. **A prefix table.** JSS tests each property and value against the browser. For the browsers we support, a short
   table is enough (`appearance`, `user-select`, `backdrop-filter`, `mask`, `print-color-adjust`…).
4. **`Box`.** Today each `Box` creates a style sheet of its own. Equal styles will share one class. 70 uses.

**Gate:** 383 of 383 sheets identical, in Chromium, WebKit and Firefox. If that is not reached, JSS stays and points 1
and 4 ship alone.

### Phase 4 · 4.15 · The components everything is made of

1. **One layer per component** instead of two, and two instead of four for icons.
2. **`ButtonBase`.** One render. The ripple becomes plain DOM work: no component, no re-render per press. Same elements,
   same classes, same animation. Press listeners attached while a press lasts; touch listeners never block scrolling.
3. **Icons, `Typography`, `Avatar`, `Chip`, `ListItem`, `Card`.** `Avatar` also stops loading every picture through a
   second, invisible image.
4. **`Tooltip`.** One render; its popper exists from the first opening on.
5. **`useMediaQuery`.** Right on the first render. Today it answers "no" once, so six of the app's components first
   render their desktop version on a phone.

**Gate:** rendered components per feed card ≤ 60 (122 today), `IconButton` with its icon ≤ 4 (16), inside a `Tooltip`
≤ 8 (26).

### Phase 5 · 4.16 · What opens, moves and takes text

1. **`Dialog`, `Menu`, `Popover`.** Opening and closing the log-in dialog on a slow CPU costs 128 ms in layouts that
   Material-UI forces by itself: when a transition starts, and when focus is given back. One per frame is enough. The
   focus trap also checks 20 times a second, as long as a dialog is open, where events do.
2. **`Fade`, `Collapse`, `Grow`, `Slide`.** A hook instead of react-transition-group's class component. 197 uses of `Fade`.
3. **`Tabs`.** Measured after every render today; only when a size or the selection changes tomorrow.
4. **`TextField`.** 14 components rendered per keystroke, and two forced layouts more when it grows with its text.
5. **`Slider`, `Autocomplete`.** Measure first, then decide.

**Gate:** at most two forced layouts per opening and closing; reopening the log-in dialog on a slow CPU in
280 ms or less, press to paint (392 ms today, 304 ms with the prototype).

### Phase 6 · 4.17 · Pickers and tidying up

1. The pickers: current names, and only the parts of date-fns they need. The app uses `KeyboardDatePicker` in four places.
2. Rewrite the app's imports to the `@pixagram` names (266 files, mechanical), once the versions have settled.
3. Move the tests from the 2019 toolchain to a current one.

## 5. Left out on purpose

- **Deleting components the app does not use.** It would save nothing: webpack already leaves them out of the bundle.
- **Forking `@material-ui/icons`.** One alias line makes it use this core. Its ES build saves about 18 KB, which phase 2
  gets by an alias as well.
- **Moving to MUI v5 or later.** It would replace the style engine under 202 of the app's own sheets.
- **Server rendering.** The Worker writes its own HTML. The functions stay and are not worked on.

## 6. What to expect in the app

Measured in the full app with recorded data, on a slow CPU. The prototype holds phase 3.1 and most of phase 4.

| | Today | Prototype |
| --- | --- | --- |
| Reopening the log-in dialog, press to paint | 392 ms | 304 ms |
| Reopening the settings, press to paint | 208 ms | 168 ms |
| Reopening a card's menu, press to paint | 104 ms | 96 ms |
| Loading the feed, JavaScript without WebAssembly | 5.4 s | 5.5 s, within the noise |
| Scrolling the recorded feed to the end and back | | no difference |

So the fork makes opening things faster and the start-up bundle smaller: 924 KB with phase 2, an estimated 899 KB once
JSS is out. It will not make the feed load or scroll noticeably faster. Loading: Material-UI is
0.6 s of those 5.4 s, and more than half of that is the style engine building its sheets, which phase 3.2 shortens.
Scrolling: the app already keeps its cards alive, and mounted only 7 new ones on the whole way.

## 7. Seen on the way, outside this fork

1. **Duplicates in the app's chunks.** In `webpack.config.js`, the `mui` group has `minSize: 50000`; the comment above it
   says 5 KB. With 50,000, `Slider` is in 13 chunks and `Tabs` in 10. Setting it to 5,000 halves the Material-UI code in
   the lazy chunks, with today's packages as well; with 4.13 it is part of the swap (see the README).
2. **The wallet's benchmark blocks the first visit.** `autoTuneParams` in `pq-secure-vault.js` times Argon2 on the main
   thread while the page loads: 0.5 s here, 5.7 to 7.5 s on a slow CPU. It runs on a first visit and then every
   seven days. In a worker, or at the first log-in, it would block nothing.
3. **`LoginDialog.js`** reads `offsetTop` and `height` while opening, and each read recalculates the whole page: 89 ms on a
   slow CPU.
