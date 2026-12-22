// CommonJS bundle and ES modules, as upstream builds them at v3.3.11. The UMD bundles are gone:
// nothing loads the pickers with a <script> tag.
import path from 'path';
import babel from 'rollup-plugin-babel';
import nodeResolve from 'rollup-plugin-node-resolve';

const external = (id) => !id.startsWith('.') && !path.isAbsolute(id);
const extensions = ['.ts', '.tsx', '.js'];
const plugins = (useESModules) => [
  nodeResolve({ extensions }),
  babel({
    exclude: /node_modules/,
    runtimeHelpers: true,
    extensions,
    plugins: [['@babel/plugin-transform-runtime', { useESModules }]],
  }),
];
// Imported types do not exist at run time.
const onwarn = (warning) => {
  if (warning.code === 'NON_EXISTENT_EXPORT') return;
  throw Error(String(warning));
};

export default [
  {
    input: './src/index.ts',
    external,
    onwarn,
    output: { file: 'build/dist/material-ui-pickers.js', format: 'cjs', sourcemap: true },
    plugins: plugins(false),
  },
  {
    input: {
      index: './src/index',
      DatePicker: './src/DatePicker',
      TimePicker: './src/TimePicker',
      DateTimePicker: './src/DateTimePicker',
      Calendar: './src/views/Calendar/Calendar',
      Day: './src/views/Calendar/Day',
      ClockView: './src/views/Clock/ClockView',
      Clock: './src/views/Clock/Clock',
      Picker: './src/Picker/Picker',
    },
    external,
    onwarn,
    output: { dir: 'build/esm', format: 'esm', sourcemap: true },
    plugins: plugins(true),
  },
];
