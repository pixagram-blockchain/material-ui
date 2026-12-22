// The pickers are tested with the sources of core, compiled by the toolchain in the repository's root: the published
// modules are ES modules, which Jest 24 cannot load.
const path = require('path');

const root = path.resolve(__dirname, '../..');
const babel = require(path.join(root, 'node_modules/@babel/core'));

module.exports = {
  process: (code, filename) =>
    babel.transformSync(code, { filename, cwd: root, root, sourceMaps: 'inline' }).code,
};
