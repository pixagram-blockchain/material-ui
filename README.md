# Material-UI v4, Pixagram fork

Three packages, forked from Material-UI v4 and renamed:

| Package | Forked from |
| --- | --- |
| `@pixagram/material-ui-core` | `@material-ui/core` 4.12.4 |
| `@pixagram/material-ui-lab` | `@material-ui/lab` 4.11.3-deprecations.1 |
| `@pixagram/material-ui-pickers` | `@material-ui/pickers` 3.3.11 |

Core also contains `@material-ui/styles`, `system`, `utils` and `types`, in `src/foundation`, so nothing
from `@material-ui` is left to install.

**4.12.4 is the untouched baseline.** Only names differ from upstream. The optimisation work is planned in
[PLAN.md](PLAN.md) and starts with 4.13.

## Working on it

```sh
npm run setup    # dependencies, exact versions (the pickers keep their own older toolchain)
npm run build    # packages/*/build, the folders that are published
npm run parity   # compares the build with the files npm serves for @material-ui
npm test         # upstream's test suites
```

`npm run parity` reports 1,598 of 1,598 files identical for the baseline. Once optimisation starts it lists the
files that have changed.

What the packages do in a browser is compared with the originals too: see [checks](checks/README.md).

## Using it in pixagram.com

Install the three packages in place of `@material-ui/core`, `lab` and `pickers`, then add to `resolve.alias` in
`webpack.config.js`:

```js
"@material-ui/core": "@pixagram/material-ui-core",
"@material-ui/lab": "@pixagram/material-ui-lab",
"@material-ui/pickers": "@pixagram/material-ui-pickers",
"@material-ui/styles": "@pixagram/material-ui-core/foundation/styles",
```

and let the `mui` chunk group recognise the new names:

```js
function isMui(module) {
    return /@material-ui|@pixagram[\\/]material-ui-/.test(module.resource || "");
}
```

No source file changes. `@material-ui/icons` stays: it imports the core by its old name, and the first alias sends it
to the fork. Without that line the original core would be bundled a second time. Removing the alias lines goes back to
the original packages.

## Where it comes from

`tools/import-upstream.mjs` generates `src` and `test` from upstream's tagged sources; the commits are in
`UPSTREAM.json`. It also lists the four changes made to test files so that they run on current Node versions and
against this core.

MIT, like the originals: see [LICENSE](LICENSE) and [packages/pickers/LICENSE](packages/pickers/LICENSE). Not
affiliated with MUI.
