// Babel plugin: './Button' → './Button.js', '../ButtonBase' → '../ButtonBase/index.js'.
// ES modules name files, not folders. Bundlers forgive it, Node and browsers do not.
const fs = require('fs');
const path = require('path');

const isFile = (f) => fs.existsSync(f) && fs.statSync(f).isFile();

module.exports = () => ({
  visitor: {
    'ImportDeclaration|ExportNamedDeclaration|ExportAllDeclaration'(node, { filename }) {
      const { source } = node.node;
      if (!source || !source.value.startsWith('.') || source.value.endsWith('.js')) return;
      const target = path.resolve(path.dirname(filename), source.value);
      const ending = ['.js', '.ts'].some((e) => isFile(target + e)) ? '.js' : '/index.js';
      if (ending === '/index.js' && !['index.js', 'index.ts'].some((f) => isFile(path.join(target, f)))) {
        throw node.buildCodeFrameError(`${source.value} is neither a module nor a folder with an index`);
      }
      source.value = source.value.replace(/\/$/, '') + ending;
      delete source.extra;
    },
  },
});
