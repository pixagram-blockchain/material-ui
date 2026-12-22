// ES modules for the browsers in tools/browsers.js, one per source file.
import path from 'path';
import babel from 'rollup-plugin-babel';
import nodeResolve from 'rollup-plugin-node-resolve';

const extensions = ['.ts', '.tsx', '.js'];

export default {
  input: ['index', 'DatePicker/index', 'TimePicker/index', 'DateTimePicker/index'].map(f => `./src/${f}`),
  preserveModules: true,
  external: id => !id.startsWith('.') && !path.isAbsolute(id),
  treeshake: { moduleSideEffects: 'no-external' },
  // Imported types do not exist at run time.
  onwarn: warning => {
    if (warning.code === 'NON_EXISTENT_EXPORT') return;
    throw Error(String(warning));
  },
  output: { dir: 'build', format: 'esm' },
  plugins: [nodeResolve({ extensions }), babel({ exclude: /node_modules/, extensions })],
};
