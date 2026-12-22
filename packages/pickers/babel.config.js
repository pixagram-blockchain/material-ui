const targets = require('../../tools/browsers');

module.exports = {
  presets: [
    ['@babel/preset-react', { useSpread: true }],
    '@babel/preset-typescript',
    ['@babel/preset-env', { targets, ignoreBrowserslistConfig: true, modules: false }],
  ],
  plugins: [
    'optimize-clsx',
    ['@babel/plugin-proposal-class-properties', { loose: true }],
    '../../tools/stripPropTypes.js',
  ],
};
