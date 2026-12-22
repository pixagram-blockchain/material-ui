// What React keeps on components, and what every function has. Anything else is the component's own.
const RESERVED = /^(\$\$typeof|arguments|arity|callee|caller|childContextTypes|compare|contextTypes?|defaultProps|displayName|get(DefaultProps|DerivedStateFrom(Error|Props))|length|mixins|name|propTypes|prototype|render|type)$/;

/**
 * Copies a component's own statics (`muiName`, for one) to the component that wraps it, as the package
 * hoist-non-react-statics did.
 */
export default function hoistStatics(target, source) {
  if (typeof source === 'string') return target;
  const parent = Object.getPrototypeOf(source);
  // Classes inherit statics.
  if (parent && parent !== Object.prototype && parent !== Function.prototype)
    hoistStatics(target, parent);
  Reflect.ownKeys(source).forEach((key) => {
    if (typeof key === 'symbol' || !RESERVED.test(key))
      Object.defineProperty(target, key, Object.getOwnPropertyDescriptor(source, key));
  });
  return target;
}
