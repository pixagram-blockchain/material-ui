// The app's own production config, with the original packages or with what this repository builds.
//
// The app installs a published version of the fork and reaches it through the aliases of the README. Here it is built
// with two other things in that place: the original packages, which only the checks still install (LIBRARY=npm), and
// the build of this repository (fork). LIBRARY=installed leaves the app as it is.
const path = require('path');
const { APP, LIBRARY, STAGE, ORIGINALS, OUT } = process.env;
const config = require(path.join(APP, 'webpack.ci.js'));
const fork = /@pixagram[\\/]material-ui-/;

config.context = APP;
config.output = { ...config.output, path: OUT };
if (LIBRARY === 'fork') {
  const { forkAliases } = JSON.parse(process.env.ALIASES);
  config.resolve = {
    ...config.resolve,
    alias: { ...forkAliases, ...config.resolve.alias },
    // This repository's build comes before the version the app has installed; its dependencies are the app's.
    modules: [STAGE, 'node_modules', path.join(APP, 'node_modules')],
  };
  const { mui } = config.optimization.splitChunks.cacheGroups;
  mui.test = (module) => /@material-ui|@pixagram[\\/]material-ui-/.test(module.resource || '');
  mui.minSize = 5000;
} else if (LIBRARY === 'npm') {
  // Without the aliases that lead to the fork, the names in the app's source are the original packages again. The
  // app still has the original core, which the icons ask for; lab and the pickers come from the checks.
  const alias = Object.fromEntries(Object.entries(config.resolve.alias || {}).filter(([, to]) => !fork.test(String(to))));
  config.resolve = { ...config.resolve, alias, modules: ['node_modules', path.join(APP, 'node_modules'), ORIGINALS] };
  // In the checks' folder a second core and a second Preact sit next to lab and the pickers, and components rendered
  // by one Preact with the hooks of another fail. So what those two ask for is looked up from the app, as if they
  // were installed there; what the app does not have is still found in the checks' folder, last.
  config.plugins.push({
    apply(compiler) {
      compiler.hooks.normalModuleFactory.tap('AsInstalled', (factory) => {
        factory.hooks.beforeResolve.tap('AsInstalled', (data) => {
          if (data.context.startsWith(ORIGINALS + path.sep) && !/^[./]/.test(data.request)) data.context = APP;
        });
      });
    },
  });
}
config.plugins.push({
  apply(compiler) {
    compiler.hooks.done.tap('Report', (stats) => {
      const { errors, assets, entrypoints, modules } = stats.toJson({ all: false, errors: true, assets: true, entrypoints: true, modules: true, nestedModules: true, modulesSpace: Infinity, nestedModulesSpace: Infinity, assetsSpace: Infinity });
      const from = {};
      // A package that is bundled from two places is there twice: two Preacts do not know each other's components.
      const places = {};
      const visit = (list) => (list || []).forEach((m) => { if (m.modules) return visit(m.modules); const p = (m.name || '').match(/^(.*)node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)(?!.*node_modules)/); if (p) { from[p[2]] = (from[p[2]] || 0) + 1; (places[p[2]] = places[p[2]] || new Set()).add(p[1]); } return undefined; });
      visit(modules);
      // webpack may hand the assets out in groups.
      const flat = (list) => (list || []).flatMap((a) => (a.children ? flat(a.children) : [a]));
      const scripts = flat(assets).filter((a) => typeof a.name === 'string' && a.name.endsWith('.js'));
      require('fs').writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({
        errors: errors.map((e) => e.message.slice(0, 500)),
        startup: Object.values(entrypoints).flatMap((e) => e.assets.map((a) => a.name)),
        javascript: scripts.reduce((t, a) => t + a.size, 0),
        files: scripts.length,
        materialUi: Object.fromEntries(Object.entries(from).filter(([p]) => /material-ui/.test(p))),
        doubles: Object.entries(places).filter(([, where]) => where.size > 1).map(([p, where]) => `${p} (${[...where].map((w) => w || './').join(', ')})`),
      }, null, 2));
    });
  },
});
module.exports = config;
