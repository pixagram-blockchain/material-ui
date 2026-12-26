// Style sheets that show each thing the compiler has to know about: [what it shows, the styles, props for the rules
// that depend on them, whether the sheet has rules for the whole page]. See tests.mjs.
export default [
  ['class names, camelCase and default units', { root: { paddingLeft: 8, lineHeight: 1.5, zIndex: 2, flexGrow: 1, opacity: 0.5, transitionDuration: 150, backgroundSize: 40, top: 0, WebkitTapHighlightColor: 'transparent', msOverflowStyle: 'none', '--custom-size': 4 }, label: { borderRadius: '50%', fontWeight: 500 } }],
  ['properties sorted, longer names last', { root: { borderTop: 1, border: 2, borderTopColor: 'red', margin: 0, marginTop: 4, color: 'blue' } }],
  ['values that are lists', { root: { margin: [1, 2, 3], transition: [['opacity', 200], ['transform', 300]], padding: [[4, 8], '!important'], fontFamily: ['Roboto', 'sans-serif'], boxShadow: [[0, 1, 2, 'black'], [0, 2, 4, 'gray']] } }],
  ['values that are not printed', { root: { color: null, margin: undefined, padding: false, top: 0, content: '""' }, empty: {} }],
  ['fallbacks', { root: { display: 'flex', fallbacks: { display: 'block' } }, more: { color: 'rgba(0,0,0,.5)', fallbacks: [{ color: 'black' }, { color: 'gray' }] } }],
  ['nested rules and references', { root: { color: 'red', '&:hover': { color: 'blue' }, '&$disabled': { opacity: 0.5 }, '& $label, & + $label': { margin: 0 }, '&:focus, &$focused': { '& > $label': { top: 1 } }, '.parent &': { left: 1 } }, disabled: {}, focused: {}, label: { '$root:hover &': { right: 2 } } }],
  ['@media, with rules named like those of the sheet', { root: { width: 10, '@media (min-width:600px)': { width: 20, '&:hover': { width: 30 } } }, '@media print': { root: { display: 'none' }, other: { color: 'black' } }, '@supports (display: grid)': { root: { display: 'grid' } } }],
  ['@media inside two rules', { a: { '@media (min-width:0px)': { top: 1 } }, b: { '@media (min-width:0px)': { top: 2 } } }],
  ['@keyframes, and the references to them', { '@keyframes spin': { from: { transform: 'rotate(0deg)' }, '50%': { opacity: 0.5 }, to: { transform: 'rotate(360deg)' } }, root: { animation: '$spin 1s linear infinite', animationName: '$spin' }, other: { animation: 'spin 1s, $spin 2s', animationName: 'fade' } }],
  ['@global', { '@global': { body: { margin: 0 }, '.a, .b': { color: 'red', '&:hover': { color: 'blue' } }, '@keyframes pulse': { '0%': { opacity: 1 }, '100%': { opacity: 0 } }, '@media print': { body: { margin: 1 } } }, '@global html': { fontSize: 16 }, root: { '@global': { span: { color: 'green' } }, '@global em': { color: 'gray' }, animationName: 'pulse' } }, undefined, true],
  ['@font-face and its relatives', { '@font-face': [{ fontFamily: 'A', src: 'url(a.woff)' }, { fontFamily: 'B', src: 'url(b.woff)' }], '@import': 'url(x.css)', '@charset': '"utf-8"', '@viewport': { zoom: 1 }, root: { fontFamily: 'A' } }, undefined, true],
  ['names that have to be escaped', { 'a b': { top: 1 }, 'c.d': { top: 2 }, 'e:f': { top: 3 } }],
  ['rules and values that depend on props', { root: { margin: 1, padding: (props) => props.padding, color: (props) => props.color, '&:hover': { top: (props) => props.padding } }, whole: (props) => ({ width: props.width, '&:focus': { height: props.width }, '@media print': { width: 0 } }), '@media (min-width:1px)': { root: { left: (props) => props.padding } }, fixed: { top: 0 } }, { padding: 4, color: null, width: 7 }],
  ['@global inside a rule, which stays inside that rule', { root: { color: 'red', '@global': { span: { color: 'green' }, '@media print': { em: { top: 0 } } }, '@global b': { color: 'blue' } } }],
  ['@global inside @media', { '@media print': { '@global': { body: { margin: 0 } } }, root: { top: 0 } }, undefined, true],
  ['@keyframes for the whole page', { '@global': { '@keyframes mui-auto-fill': {}, '@keyframes mui-auto-fill-cancel': {} }, root: { animationName: 'mui-auto-fill-cancel' } }, undefined, true],
];
