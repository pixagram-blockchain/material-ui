// Babel plugin: takes everything out of the published modules that only serves React's propTypes.
//
// Preact only checks propTypes with preact/debug, which pixagram.com does not load, and the TypeScript declarations say
// the same things. What goes: every `X.propTypes = …` and `static propTypes = …`, the imports that nothing else uses, and
// the helpers in foundation/utils and foundation/system that make prop types (HELPERS; the build leaves out their files).
const HELPERS = [
  'chainPropTypes',
  'elementAcceptingRef',
  'elementTypeAcceptingRef',
  'exactProp',
  'HTMLElementType',
  'refType',
  'responsivePropType',
];

const isPropTypes = (node) => {
  if (node.type !== 'MemberExpression') return false;
  const { property, computed } = node;
  // X.propTypes, and X['propTypes' + ''], which hides from the usual plugins
  return (!computed && property.name === 'propTypes') || (property.type === 'BinaryExpression' && property.left.value === 'propTypes');
};
const isHelperFile = (source) => HELPERS.includes(source.replace(/^.*\//, '').replace(/\.js$/, ''));

module.exports = () => ({
  visitor: {
    // First, so that no other plugin finds names it has to keep.
    Program: {
      enter(program) {
        const removed = [];
        const used = new Set(Object.values(program.scope.bindings).filter((b) => b.referenced).map((b) => b.identifier.name));
        program.traverse({
          ExpressionStatement(statement) {
            const { expression } = statement.node;
            if (expression.type === 'AssignmentExpression' && isPropTypes(expression.left)) removed.push(statement);
          },
          ClassProperty(property) {
            if (property.node.static && property.node.key.name === 'propTypes') removed.push(property);
          },
          ExportNamedDeclaration(statement) {
            if (statement.node.source && isHelperFile(statement.node.source.value)) removed.push(statement);
          },
        });
        removed.forEach((statement) => {
          const block = statement.parentPath;
          // `if (process.env.NODE_ENV !== 'production') { X.propTypes = … }` leaves nothing behind either.
          const guard = block.isBlockStatement() && block.node.body.length === 1 && block.parentPath.isIfStatement() && !block.parentPath.node.alternate;
          (guard ? block.parentPath : statement).remove();
        });
        if (removed.length === 0) return;
        program.scope.crawl();
        // Imports that lost their last use. `React` never had one that shows here: JSX is not compiled yet.
        const isUnused = (name) => used.has(name) && !program.scope.getBinding(name).referenced;
        program.get('body').forEach((statement) => {
          if (!statement.isImportDeclaration() || statement.node.specifiers.length === 0) return;
          statement.get('specifiers').forEach((s) => {
            if (isUnused(s.node.local.name)) s.remove();
          });
          if (statement.node.specifiers.length === 0) statement.remove();
        });
      },
      exit(program) {
        program.get('body').forEach((statement) => {
          const source = statement.node.source && statement.node.source.value;
          if (source && (source === 'prop-types' || isHelperFile(source))) throw statement.buildCodeFrameError('something still uses prop-types');
        });
      },
    },
  },
});
module.exports.HELPERS = HELPERS;
