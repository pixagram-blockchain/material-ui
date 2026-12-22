// The build of core and lab: upstream's babel.config.js at v4.12.4 with the paths of this
// repository. It must stay as it is until the parity check (tools/parity.mjs) is retired:
// the check compares our output with the files npm serves for @material-ui, byte for byte.
const path = require('path');

const errorCodesPath = path.resolve(__dirname, './tools/macros/error-codes.json');

let defaultPresets;

// `es` keeps the syntax of the source (ES2018), the other formats compile to ES5.
if (process.env.BABEL_ENV === 'es') {
  defaultPresets = [];
} else {
  defaultPresets = [
    [
      '@babel/preset-env',
      {
        bugfixes: true,
        modules: process.env.BABEL_ENV === 'esm' ? false : 'commonjs',
      },
    ],
  ];
}

const defaultAlias = {
  '@pixagram/material-ui-core': './packages/core/src',
  '@pixagram/material-ui-lab': './packages/lab/src',
};

const productionPlugins = [
  '@babel/plugin-transform-react-constant-elements',
  'babel-plugin-transform-dev-warning',
  ['babel-plugin-react-remove-properties', { properties: ['data-mui-test'] }],
  ['babel-plugin-transform-react-remove-prop-types', { mode: 'unsafe-wrap' }],
];

module.exports = {
  presets: defaultPresets.concat(['@babel/preset-react', '@babel/preset-typescript']),
  plugins: [
    ['babel-plugin-macros', { muiError: { errorCodesPath, missingError: 'annotate' } }],
    'babel-plugin-optimize-clsx',
    ['@babel/plugin-proposal-class-properties', { loose: true }],
    ['@babel/plugin-proposal-object-rest-spread', { loose: true }],
    ['@babel/plugin-transform-runtime', { version: '^7.4.4' }],
    '@babel/plugin-transform-object-assign',
  ],
  ignore: [/@babel[\\|/]runtime/],
  env: {
    cjs: { plugins: productionPlugins },
    esm: {
      plugins: [...productionPlugins, ['@babel/plugin-transform-runtime', { useESModules: true }]],
    },
    es: {
      plugins: [...productionPlugins, ['@babel/plugin-transform-runtime', { useESModules: true }]],
    },
    test: {
      sourceMaps: 'both',
      plugins: [['babel-plugin-module-resolver', { root: ['./'], alias: defaultAlias }]],
    },
  },
};
