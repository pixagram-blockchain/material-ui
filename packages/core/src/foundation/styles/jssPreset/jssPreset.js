// The styles are compiled by ../engine, which does what the plugins of this preset did: rules and values that
// depend on props, @global, nested rules, camelCase, default units, vendor prefixes, sorted properties.
// The function stays so that `create(jssPreset())` still gives a JSS instance, for whoever uses JSS next to this.
export default function jssPreset() {
  return {
    plugins: [],
  };
}
