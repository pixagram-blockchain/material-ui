// The marks React puts on what forwardRef() and memo() return.
const ForwardRef = Symbol.for('react.forward_ref');
const Memo = Symbol.for('react.memo');

/**
 * @param {function} Component
 * @param {string} fallback
 * @returns {string | undefined}
 */
function getFunctionComponentName(Component, fallback = '') {
  return Component.displayName || Component.name || fallback;
}

function getWrappedName(outerType, innerType, wrapperName) {
  const functionName = getFunctionComponentName(innerType);
  return (
    outerType.displayName || (functionName !== '' ? `${wrapperName}(${functionName})` : wrapperName)
  );
}

/**
 * cherry-pick from
 * https://github.com/facebook/react/blob/769b1f270e1251d9dbdce0fcbd9e92e502d059b8/packages/shared/getComponentName.js
 * originally forked from recompose/getDisplayName
 *
 * @param {React.ReactType} Component
 * @returns {string | undefined}
 */
export default function getDisplayName(Component) {
  if (Component == null) {
    return undefined;
  }

  if (typeof Component === 'string') {
    return Component;
  }

  if (typeof Component === 'function') {
    return getFunctionComponentName(Component, 'Component');
  }

  if (typeof Component === 'object') {
    switch (Component.$$typeof) {
      case ForwardRef:
        return getWrappedName(Component, Component.render, 'ForwardRef');
      case Memo:
        return getWrappedName(Component, Component.type, 'memo');
      default:
        return undefined;
    }
  }

  return undefined;
}
