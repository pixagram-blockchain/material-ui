// The app's own production config, with the original packages or with this fork behind the aliases of the README.
const path = require('path');
const { APP, LIBRARY, STAGE, OUT } = process.env;
const config = require(path.join(APP, 'webpack.ci.js'));

config.context = APP;
config.output = { ...config.output, path: OUT };
if (LIBRARY === 'fork') {
  const { forkAliases } = JSON.parse(process.env.ALIASES);
  config.resolve = {
    ...config.resolve,
    alias: { ...forkAliases, ...config.resolve.alias },
    // The fork is not installed in the app: it is found in STAGE, and finds its own dependencies in the app.
    modules: ['node_modules', path.join(APP, 'node_modules'), STAGE],
  };
  const { mui } = config.optimization.splitChunks.cacheGroups;
  mui.test = (module) => /@material-ui|@pixagram[\\/]material-ui-/.test(module.resource || '');
  mui.minSize = 5000;
}
config.plugins.push({
  apply(compiler) {
    compiler.hooks.done.tap('Report', (stats) => {
      const { errors, assets, entrypoints, modules } = stats.toJson({ all: false, errors: true, assets: true, entrypoints: true, modules: true, nestedModules: true, modulesSpace: Infinity, nestedModulesSpace: Infinity, assetsSpace: Infinity });
      const from = {};
      const visit = (list) => (list || []).forEach((m) => { if (m.modules) return visit(m.modules); const p = (m.name || '').match(/node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)(?!.*node_modules)/); if (p) from[p[1]] = (from[p[1]] || 0) + 1; return undefined; });
      visit(modules);
      require('fs').writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({
        errors: errors.map((e) => e.message.slice(0, 500)),
        startup: Object.values(entrypoints).flatMap((e) => e.assets.map((a) => a.name)),
        javascript: assets.filter((a) => a.name.endsWith('.js')).reduce((t, a) => t + a.size, 0),
        files: assets.filter((a) => a.name.endsWith('.js')).length,
        materialUi: Object.fromEntries(Object.entries(from).filter(([p]) => /material-ui/.test(p))),
      }, null, 2));
    });
  },
});
module.exports = config;
