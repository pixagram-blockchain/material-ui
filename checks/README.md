# Checks

Every check here compares two things in a real browser: the `@material-ui` packages as npm serves them, at the versions
this fork comes from, and what `npm run build` makes of this repository. React is Preact's compat layer, as in the app.

```sh
npm run setup && npm run build     # in the repository's root
npm run setup:checks               # the toolchain of this folder, and Chromium, WebKit and Firefox
npm run check                      # everything that does not need the app
```

| Check | What has to be the same, or stay within its budget | Engines |
| --- | --- | --- |
| `npm run gallery` | 495 demos of Material-UI's documentation, used step by step: elements, attributes, positions, computed styles, focus, style rules | all |
| `npm run sheets` | the rules of every style sheet of the library, and of the app when its source is there | all |
| `npm run styles` | 20,000 style sheets made at random, compiled by JSS and by the fork's compiler: the CSS character for character, the class names, what depends on props | Node, all |
| `npm run positions` | style, placement and arrow of 10,000 poppers per engine, against popper.js | all |
| `npm run package` | the published files: syntax, names, imports, dependencies, addresses | none |
| `npm run renders` | components rendered to show and to change 15 typical things (`budgets.json`) | Chromium |
| `npm run size` | weight of what the app imports, for the first page and altogether (`budgets.json`) | none |
| `npm run language` | Material-UI's own words follow the app's language, without new style sheets | Chromium |
| `npm run server` | a page rendered to a string where there is no document, with `ServerStyleSheets` and without, 40 requests: the rules every element gets, the same CSS each time, nothing in the console, no memory that stays behind for a request | Node |
| `npm run app:build` | what the fork saves of the bundle pixagram.com loads first (`budgets.json`), and that no original package is left in it | none |
| `npm run app:screens` | 13 screens of pixagram.com with recorded data: every element's HTML, position, computed style and order of style sheets | any |

`npm run engine` measures instead of comparing: how long the two take to put every style sheet into the document, the
first time and again. It fails nothing.

The first line of each script says what it does, the last lines of its header how to narrow it down. The most useful ones:

```sh
npm run gallery -- --only tooltips,Popper --engine chromium
npm run gallery -- --development --engine chromium    # with the code and the warnings that developers get
npm run gallery -- --bare --engine chromium           # without a ThemeProvider around the demos (see below)
npm run sheets  -- --app ../../pixagram-blockchain.github.io
npm run renders -- --only Tooltip --by          # which components are rendered
npm run size    -- --by                         # where the weight is
npm run size    -- --library npm                # the same for the original packages
```

GitHub Actions runs all but the last two on every push, the gallery also with `--development` and with `--bare`. Those need the whole app, take longer and are started by hand ("In the app", in
the Actions tab).

**The app, three ways.** pixagram.com installs a published version of the fork. `app:build` builds it with the
original packages (`npm`), with what this repository has just built (`fork`) and, on request, as it is (`installed`):

```sh
npm run app:build   -- --app ../../pixagram-blockchain.github.io                              # the originals and this build
npm run app:build   -- --app ../../pixagram-blockchain.github.io --library installed --out .out/installed
npm run app:screens -- record  --app ../../pixagram-blockchain.github.io --build .out/installed/installed
npm run app:screens -- compare --app ../../pixagram-blockchain.github.io --npm .out/installed/installed --fork .out/app/fork
npm run app:screens -- why     --app ../../pixagram-blockchain.github.io --npm .out/app/npm --fork .out/app/fork --only log-in
```

Lines two to four are what a release is held against: the version the app runs today and the one it would get. `why`
says what kind of difference a screen has and on which elements, where `compare` only says that there is one. Both wait
until the app has its texts, and give it the same "random" number every time: the numbers it draws while its modules
are read come in another order when the bundle is cut into other chunks. The app talks to the API node that answers
fastest; the nodes are made to answer in the order of their names, so that it is the same one at every visit. A
question that was not asked when the screens were recorded, the next page of a feed mostly, gets the answer of a node
that has none; left unanswered, it made the app try node after node. What stays for the moment to decide is whether
some labels of the app are empty (see `visit` in `app/screens.mjs`), which is why a screen is visited up to six times
with each build, until one visit with each is the same.

**Style sheets that stay.** Since 4.14 the fork leaves most style sheets in the document when their last component
goes, as long as a `ThemeProvider` gives their theme out; the original takes each one away. The gallery therefore shows
its demos inside a `ThemeProvider`, as the documentation and pixagram.com do, and compares the rules that have
something to say: one that applies to an element on the page, or names an animation that runs. Each such rule of one
side must exist on the other. A sheet that stays must not be among them once its components are gone, and that is the
point of the comparison: computed styles, and the order in which sheets win on each element, are compared as before.
With `--bare` there is no provider: the fork's sheets then come and go with their components, as the original's do.

**Browsers have moods.** Firefox sometimes sees the pointer leave a checkbox that it never left; in WebKit a long
menu scrolls to its selected item a pixel further on some pages than on others. The gallery shows a demo again when
it differs, up to four times. If it still differs, it shows the original on both pages: where the original is not
the same as itself, the demo is listed with a `~` and says nothing about the fork.

**When a check fails on purpose.** A lighter bundle or fewer renders: run the script with `--write`, which stores the new
numbers in `budgets.json`, and commit them. A deliberate change of appearance: there is none planned; it would have to be
listed in the check that reports it, with the reason.
