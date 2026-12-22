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
| `npm run gallery` | 494 demos of Material-UI's documentation, used step by step: elements, attributes, positions, computed styles, focus, style sheets | all |
| `npm run sheets` | the rules of every style sheet of the library, and of the app when its source is there | all |
| `npm run positions` | style, placement and arrow of 10,000 poppers per engine, against popper.js | all |
| `npm run package` | the published files: syntax, names, imports, dependencies, addresses | none |
| `npm run renders` | components rendered to show and to change 15 typical things (`budgets.json`) | Chromium |
| `npm run size` | weight of what the app imports, for the first page and altogether (`budgets.json`) | none |
| `npm run language` | Material-UI's own words follow the app's language, without new style sheets | Chromium |
| `npm run app:build` | what the fork saves of the bundle pixagram.com loads first (`budgets.json`), and that no original package is left in it | none |
| `npm run app:screens` | 13 screens of pixagram.com with recorded data | any |

The first line of each script says what it does, the last lines of its header how to narrow it down. The most useful ones:

```sh
npm run gallery -- --only tooltips,Popper --engine chromium
npm run gallery -- --development --engine chromium    # with the code and the warnings that developers get
npm run sheets  -- --app ../../pixagram-blockchain.github.io
npm run renders -- --only Tooltip --by          # which components are rendered
npm run size    -- --by                         # where the weight is
npm run size    -- --library npm                # the same for the original packages
```

GitHub Actions runs all but the last two on every push. Those need the whole app, take longer and are started by hand ("In the app", in
the Actions tab).

**When a check fails on purpose.** A lighter bundle or fewer renders: run the script with `--write`, which stores the new
numbers in `budgets.json`, and commit them. A deliberate change of appearance: there is none planned; it would have to be
listed in the check that reports it, with the reason.
