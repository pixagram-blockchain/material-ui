# Material-UI v4, Pixagram fork

Three packages, forked from Material-UI v4, renamed, and made lighter and faster for [pixagram.com](https://pixagram.com):

| Package | Forked from |
| --- | --- |
| `@pixagram/material-ui-core` | `@material-ui/core` 4.12.4 |
| `@pixagram/material-ui-lab` | `@material-ui/lab` 4.11.3-deprecations.1 |
| `@pixagram/material-ui-pickers` | `@material-ui/pickers` 3.3.11 |

Core also contains `@material-ui/styles`, `system`, `utils` and `types`, in `src/foundation`, so nothing
from `@material-ui` is left to install.

What each version changes is in the [changelog](CHANGELOG.md), what comes next in the [plan](PLAN.md).

## Using it in pixagram.com

Install the three packages in place of `@material-ui/core`, `lab` and `pickers`. No source file changes; three things do
in `webpack.config.js`.

The aliases, in `resolve.alias`:

```js
"@material-ui/core": "@pixagram/material-ui-core",
"@material-ui/lab": "@pixagram/material-ui-lab",
"@material-ui/pickers": "@pixagram/material-ui-pickers",
"@material-ui/styles": "@pixagram/material-ui-core/foundation/styles",
"@material-ui/icons": "@material-ui/icons/esm",
```

The names the `mui` chunk group looks for:

```js
function isMui(module) {
    return /@material-ui|@pixagram[\\/]material-ui-/.test(module.resource || "");
}
```

And the size from which that group is split, `minSize: 5000` instead of `50000` in `cacheGroups.mui`, as the comment above
it already says. The modules are smaller now, so with 50,000 fewer of them reach the limit and more are copied into every
dialog that uses them:

| Material-UI in the chunks that load later | KB, minified |
| --- | --- |
| Original packages, `minSize: 50000` (today) | 1,047 |
| 4.13, `minSize: 50000` | 1,245 |
| 4.13, `minSize: 5000` | 506 |

`@material-ui/icons` stays: it imports the core by its old name, and the first alias sends it to the fork. Without that
line the original core would be bundled a second time.

To go back, take the lines out and install the original packages again.

## Working on it

```sh
npm run setup      # dependencies, exact versions (the pickers keep their own older toolchain)
npm run build      # packages/*/build, the folders that are published
npm test           # upstream's test suites, and ours
npm run changes    # which source files differ from Material-UI's
```

What the packages do in a browser is compared with the originals: see [checks](checks/README.md). GitHub Actions runs
all of this on every push.

To publish, after `npm run build` and with the version number raised in the three `package.json`:

```sh
npm publish packages/core/build && npm publish packages/lab/build && npm publish packages/pickers/build
```

## Where it comes from

`tools/import-upstream.mjs` generated `src` and `test` from upstream's tagged sources; the commits are in
`UPSTREAM.json`. It also lists the four changes made to test files so that they run on current Node versions and
against this core. `npm run changes` shows everything that came after.

MIT, like the originals: see [LICENSE](LICENSE) and [packages/pickers/LICENSE](packages/pickers/LICENSE). The
positioner is derived from [Popper.js](https://popper.js.org/docs/v1/) 1.16.1, MIT, Copyright © 2016 Federico Zivolo and
contributors; the style engine from [JSS](https://cssinjs.org) 10.10 with its plugins and from css-vendor 2.0.8, MIT,
Copyright © 2014 Oleg Isonen (Slobodskoi) and contributors. Not affiliated with MUI.
