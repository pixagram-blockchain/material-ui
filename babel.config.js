// One configuration for core and lab. BABEL_ENV=build makes the published modules; the tests run the sources through
// the same compiler, as CommonJS.
const path = require('path');
const targets = require('./tools/browsers');

const build = process.env.BABEL_ENV === 'build';

module.exports = {
  presets: [
    [
      '@babel/preset-env',
      { targets, ignoreBrowserslistConfig: true, bugfixes: true, modules: build ? false : 'commonjs' },
    ],
    ['@babel/preset-react', { useSpread: true }],
    '@babel/preset-typescript',
  ],
  plugins: [
    // Error messages become numbers in production.
    [
      'babel-plugin-macros',
      {
        muiError: {
          errorCodesPath: path.resolve(__dirname, './tools/macros/error-codes.json'),
          missingError: 'annotate',
        },
      },
    ],
    'babel-plugin-optimize-clsx',
    ['@babel/plugin-proposal-class-properties', { loose: true }],
    ...(build
      ? [
          '@babel/plugin-transform-react-constant-elements',
          'babel-plugin-transform-dev-warning',
          ['babel-plugin-react-remove-properties', { properties: ['data-mui-test'] }],
          './tools/stripPropTypes.js',
          './tools/fullSpecifiers.js',
        ]
      : [
          [
            'babel-plugin-module-resolver',
            {
              root: ['./'],
              alias: {
                '@pixagram/material-ui-core': './packages/core/src',
                '@pixagram/material-ui-lab': './packages/lab/src',
              },
            },
          ],
        ]),
  ],
  ...(build ? {} : { sourceMaps: 'both' }),
};
