// Where every @material-ui module lives in this repository.
import path from 'node:path';

const CORE_SRC = 'packages/core/src';
const FOUNDATION = { styles: 'foundation/styles', system: 'foundation/system', utils: 'foundation/utils', types: 'foundation/types' };

export function rename(spec, file) {
  if (spec === '@material-ui/icons/Sort') return 'test/fixtures/icons/Sort';
  const m = spec.match(/^@material-ui\/(core|lab|pickers|styles|system|utils|types)(\/.*)?$/);
  if (!m) return spec;
  const [, pkg, rest = ''] = m;
  if (pkg === 'utils' && rest === '/macros/MuiError.macro') {
    return path.posix.relative(path.posix.dirname(file), 'tools/macros/MuiError.macro');
  }
  if (FOUNDATION[pkg]) {
    const isTest = /\.test\.js$|\.spec\.tsx?$/.test(file);
    if (file.startsWith(`${CORE_SRC}/`) && !isTest) {
      let rel = path.posix.relative(path.posix.dirname(file), `${CORE_SRC}/${FOUNDATION[pkg]}${rest}`);
      if (!rel.startsWith('.')) rel = `./${rel}`;
      return rel;
    }
    return `@pixagram/material-ui-core/${FOUNDATION[pkg]}${rest}`;
  }
  return `@pixagram/material-ui-${pkg}${rest}`;
}

// Module specifiers only: import/export … from, import(), require(), declare module.
const SPECIFIER = /((?:from|import|require\(|import\(|declare module|jest\.mock\()\s*)(['"])(@material-ui\/[^'"]+)\2/g;

/** Renames the module specifiers of `code`, the content of `file` (path from the repository root). */
export function renameSpecifiers(code, file, onRename = () => {}) {
  return code.replace(SPECIFIER, (all, head, q, spec) => {
    const next = rename(spec, file);
    if (next !== spec) onRename(spec, next);
    return `${head}${q}${next}${q}`;
  });
}
