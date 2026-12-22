// The build of the pickers: upstream's babel.config.js at v3.3.11.
module.exports = {
  presets: [
    '@babel/preset-react',
    '@babel/preset-typescript',
    // Upstream had no .browserslistrc here; the one at the root is for core and lab.
    ['@babel/preset-env', { modules: false, ignoreBrowserslistConfig: true }],
  ],
  plugins: [
    'optimize-clsx',
    ['@babel/plugin-proposal-class-properties', { loose: true }],
    ['@babel/plugin-transform-runtime'],
    '@babel/plugin-transform-object-assign',
    './remove-prop-types.js',
  ],
};
