import { expect } from 'chai';
import compile, { getDynamicStyles } from './compile';

// Written by checks/styles/tests.mjs from checks/styles/fixtures.mjs: each text below is what JSS 10.10 gave for the
// same styles with the plugins Material-UI used, without the vendor prefixes, which depend on the browser.
// checks/styles.mjs compares many more sheets, in real browsers.
describe('the style compiler', () => {
  function names() {
    let n = 0;
    return (rule, sheet) => {
      n += 1;
      return `${sheet.options.classNamePrefix}-${rule.key}-${n}`;
    };
  }

  const sheetFor = (styles, options) =>
    compile(styles, { classNamePrefix: 'Test', link: false, generateId: names(), ...options });

  it('class names, camelCase and default units', () => {
    const styles = {
      root: {
        paddingLeft: 8,
        lineHeight: 1.5,
        zIndex: 2,
        flexGrow: 1,
        opacity: 0.5,
        transitionDuration: 150,
        backgroundSize: 40,
        top: 0,
        WebkitTapHighlightColor: 'transparent',
        msOverflowStyle: 'none',
        '--custom-size': 4,
      },
      label: {
        borderRadius: '50%',
        fontWeight: 500,
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      [
        '.Test-root-1 {',
        '  top: 0;',
        '  opacity: 0.5;',
        '  z-index: 2;',
        '  flex-grow: 1;',
        '  line-height: 1.5;',
        '  padding-left: 8px;',
        '  --custom-size: 4;',
        '  background-size: 40px;',
        '  -ms-overflow-style: none;',
        '  transition-duration: 150ms;',
        '  -webkit-tap-highlight-color: transparent;',
        '}',
        '.Test-label-2 {',
        '  font-weight: 500;',
        '  border-radius: 50%;',
        '}',
      ].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({ root: 'Test-root-1', label: 'Test-label-2' });
    expect(sheet.global).to.equal(false);
  });

  it('properties sorted, longer names last', () => {
    const styles = {
      root: {
        borderTop: 1,
        border: 2,
        borderTopColor: 'red',
        margin: 0,
        marginTop: 4,
        color: 'blue',
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      [
        '.Test-root-1 {',
        '  color: blue;',
        '  border: 2px;',
        '  margin: 0;',
        '  border-top: 1px;',
        '  margin-top: 4px;',
        '  border-top-color: red;',
        '}',
      ].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({ root: 'Test-root-1' });
    expect(sheet.global).to.equal(false);
  });

  it('values that are lists', () => {
    const styles = {
      root: {
        margin: [1, 2, 3],
        transition: [
          ['opacity', 200],
          ['transform', 300],
        ],
        padding: [[4, 8], '!important'],
        fontFamily: ['Roboto', 'sans-serif'],
        boxShadow: [
          [0, 1, 2, 'black'],
          [0, 2, 4, 'gray'],
        ],
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      [
        '.Test-root-1 {',
        '  margin: 1px, 2px, 3px;',
        '  padding: 4px 8px !important;',
        '  box-shadow: 0 1px 2px black, 0 2px 4px gray;',
        '  transition: opacity 200, transform 300;',
        '  font-family: Roboto, sans-serif;',
        '}',
      ].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({ root: 'Test-root-1' });
    expect(sheet.global).to.equal(false);
  });

  it('values that are not printed', () => {
    const styles = {
      root: {
        color: null,
        margin: undefined,
        padding: false,
        top: 0,
        content: '""',
      },
      empty: {},
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      ['.Test-root-1 {', '  top: 0;', '  content: "";', '  padding: false;', '}'].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({ root: 'Test-root-1', empty: 'Test-empty-2' });
    expect(sheet.global).to.equal(false);
  });

  it('fallbacks', () => {
    const styles = {
      root: {
        display: 'flex',
        fallbacks: {
          display: 'block',
        },
      },
      more: {
        color: 'rgba(0,0,0,.5)',
        fallbacks: [
          {
            color: 'black',
          },
          {
            color: 'gray',
          },
        ],
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      [
        '.Test-root-1 {',
        '  display: block;',
        '  display: flex;',
        '}',
        '.Test-more-2 {',
        '  color: black;',
        '  color: gray;',
        '  color: rgba(0,0,0,.5);',
        '}',
      ].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({ root: 'Test-root-1', more: 'Test-more-2' });
    expect(sheet.global).to.equal(false);
  });

  it('nested rules and references', () => {
    const styles = {
      root: {
        color: 'red',
        '&:hover': {
          color: 'blue',
        },
        '&$disabled': {
          opacity: 0.5,
        },
        '& $label, & + $label': {
          margin: 0,
        },
        '&:focus, &$focused': {
          '& > $label': {
            top: 1,
          },
        },
        '.parent &': {
          left: 1,
        },
      },
      disabled: {},
      focused: {},
      label: {
        '$root:hover &': {
          right: 2,
        },
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      [
        '.Test-root-1 {',
        '  color: red;',
        '}',
        '.Test-root-1:hover {',
        '  color: blue;',
        '}',
        '.Test-root-1.Test-disabled-2 {',
        '  opacity: 0.5;',
        '}',
        '.Test-root-1 .Test-label-4, .Test-root-1 + .Test-label-4 {',
        '  margin: 0;',
        '}',
        '.parent .Test-root-1 {',
        '  left: 1px;',
        '}',
        '.Test-root-1:focus > .Test-label-4, .Test-root-1.Test-focused-3 > .Test-label-4 {',
        '  top: 1px;',
        '}',
        '.Test-root-1:hover .Test-label-4 {',
        '  right: 2px;',
        '}',
      ].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({
      root: 'Test-root-1',
      disabled: 'Test-disabled-2',
      focused: 'Test-focused-3',
      label: 'Test-label-4',
    });
    expect(sheet.global).to.equal(false);
  });

  it('@media, with rules named like those of the sheet', () => {
    const styles = {
      root: {
        width: 10,
        '@media (min-width:600px)': {
          width: 20,
          '&:hover': {
            width: 30,
          },
        },
      },
      '@media print': {
        root: {
          display: 'none',
        },
        other: {
          color: 'black',
        },
      },
      '@supports (display: grid)': {
        root: {
          display: 'grid',
        },
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      [
        '.Test-root-1 {',
        '  width: 10px;',
        '}',
        '@media (min-width:600px) {',
        '  .Test-root-1 {',
        '    width: 20px;',
        '  }',
        '  .Test-root-1:hover {',
        '    width: 30px;',
        '  }',
        '}',
        '@media print {',
        '  .Test-root-1 {',
        '    display: none;',
        '  }',
        '  .Test-other-2 {',
        '    color: black;',
        '  }',
        '}',
        '@supports (display: grid) {',
        '  .Test-root-1 {',
        '    display: grid;',
        '  }',
        '}',
      ].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({ root: 'Test-root-1', other: 'Test-other-2' });
    expect(sheet.global).to.equal(false);
  });

  it('@media inside two rules', () => {
    const styles = {
      a: {
        '@media (min-width:0px)': {
          top: 1,
        },
      },
      b: {
        '@media (min-width:0px)': {
          top: 2,
        },
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      [
        '@media (min-width:0px) {',
        '  .Test-a-1 {',
        '    top: 1px;',
        '  }',
        '}',
        '@media (min-width:0px) {',
        '  .Test-b-2 {',
        '    top: 2px;',
        '  }',
        '}',
      ].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({ a: 'Test-a-1', b: 'Test-b-2' });
    expect(sheet.global).to.equal(false);
  });

  it('@keyframes, and the references to them', () => {
    const styles = {
      '@keyframes spin': {
        from: {
          transform: 'rotate(0deg)',
        },
        '50%': {
          opacity: 0.5,
        },
        to: {
          transform: 'rotate(360deg)',
        },
      },
      root: {
        animation: '$spin 1s linear infinite',
        animationName: '$spin',
      },
      other: {
        animation: 'spin 1s, $spin 2s',
        animationName: 'fade',
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      [
        '@keyframes Test-keyframes-spin-1 {',
        '  from {',
        '    transform: rotate(0deg);',
        '  }',
        '  50% {',
        '    opacity: 0.5;',
        '  }',
        '  to {',
        '    transform: rotate(360deg);',
        '  }',
        '}',
        '.Test-root-2 {',
        '  animation: Test-keyframes-spin-1 1s linear infinite;',
        '  animation-name: Test-keyframes-spin-1;',
        '}',
        '.Test-other-3 {',
        '  animation: spin 1s, Test-keyframes-spin-1 2s;',
        '  animation-name: fade;',
        '}',
      ].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({ root: 'Test-root-2', other: 'Test-other-3' });
    expect(sheet.global).to.equal(false);
    expect(sheet.keyframes).to.deep.equal({ spin: 'Test-keyframes-spin-1' });
  });

  it('@global', () => {
    const styles = {
      '@global': {
        body: {
          margin: 0,
        },
        '.a, .b': {
          color: 'red',
          '&:hover': {
            color: 'blue',
          },
        },
        '@keyframes pulse': {
          '0%': {
            opacity: 1,
          },
          '100%': {
            opacity: 0,
          },
        },
        '@media print': {
          body: {
            margin: 1,
          },
        },
      },
      '@global html': {
        fontSize: 16,
      },
      root: {
        '@global': {
          span: {
            color: 'green',
          },
        },
        '@global em': {
          color: 'gray',
        },
        animationName: 'pulse',
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      [
        'body {',
        '  margin: 0;',
        '}',
        '.a, .b {',
        '  color: red;',
        '}',
        '.a:hover, .b:hover {',
        '  color: blue;',
        '}',
        '@keyframes pulse {',
        '  0% {',
        '    opacity: 1;',
        '  }',
        '  100% {',
        '    opacity: 0;',
        '  }',
        '}',
        '@media print {',
        '  body {',
        '    margin: 1px;',
        '  }',
        '}',
        'html {',
        '  font-size: 16px;',
        '}',
        '.Test-root-1 {',
        '  animation-name: pulse;',
        '}',
        '.Test-root-1 span {',
        '  color: green;',
        '}',
        '.Test-root-1 em {',
        '  color: gray;',
        '}',
      ].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({ root: 'Test-root-1' });
    expect(sheet.global).to.equal(true);
    expect(sheet.keyframes).to.deep.equal({ pulse: 'pulse' });
  });

  it('@font-face and its relatives', () => {
    const styles = {
      '@font-face': [
        {
          fontFamily: 'A',
          src: 'url(a.woff)',
        },
        {
          fontFamily: 'B',
          src: 'url(b.woff)',
        },
      ],
      '@import': 'url(x.css)',
      '@charset': '"utf-8"',
      '@viewport': {
        zoom: 1,
      },
      root: {
        fontFamily: 'A',
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      [
        '@font-face {',
        '  font-family: A;',
        '  src: url(a.woff);',
        '}',
        '@font-face {',
        '  font-family: B;',
        '  src: url(b.woff);',
        '}',
        '@import url(x.css);',
        '@charset "utf-8";',
        '@viewport {',
        '  zoom: 1;',
        '}',
        '.Test-root-1 {',
        '  font-family: A;',
        '}',
      ].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({ root: 'Test-root-1' });
    expect(sheet.global).to.equal(true);
  });

  it('names that have to be escaped', () => {
    const styles = {
      'a b': {
        top: 1,
      },
      'c.d': {
        top: 2,
      },
      'e:f': {
        top: 3,
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      [
        '.Test-a\\ b-1 {',
        '  top: 1px;',
        '}',
        '.Test-c\\.d-2 {',
        '  top: 2px;',
        '}',
        '.Test-e\\:f-3 {',
        '  top: 3px;',
        '}',
      ].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({
      'a b': 'Test-a b-1',
      'c.d': 'Test-c.d-2',
      'e:f': 'Test-e:f-3',
    });
    expect(sheet.global).to.equal(false);
  });

  it('rules and values that depend on props', () => {
    const styles = {
      root: {
        margin: 1,
        padding: (props) => props.padding,
        color: (props) => props.color,
        '&:hover': {
          top: (props) => props.padding,
        },
      },
      whole: (props) => ({
        width: props.width,
        '&:focus': { height: props.width },
        '@media print': { width: 0 },
      }),
      '@media (min-width:1px)': {
        root: {
          left: (props) => props.padding,
        },
      },
      fixed: {
        top: 0,
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      ['.Test-root-1 {', '  margin: 1px;', '}', '.Test-fixed-3 {', '  top: 0;', '}'].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({
      root: 'Test-root-1',
      whole: 'Test-whole-2',
      fixed: 'Test-fixed-3',
    });
    expect(sheet.global).to.equal(false);

    const dynamic = sheetFor(getDynamicStyles(styles), { link: true }).update({
      padding: 4,
      color: null,
      width: 7,
    });
    expect(dynamic.toString()).to.equal(
      [
        '.Test-root-1 {',
        '  padding: 4px;',
        '}',
        '.Test-root-1:hover {',
        '  top: 4px;',
        '}',
        '.Test-whole-2 {',
        '  width: 7px;',
        '}',
        '.Test-whole-2:focus {',
        '  height: 7px;',
        '}',
        '@media print {',
        '  .Test-whole-2 {',
        '    width: 0;',
        '  }',
        '}',
        '@media (min-width:1px) {',
        '  .Test-root-1 {',
        '    left: 4px;',
        '  }',
        '}',
      ].join('\n'),
    );
    expect(dynamic.classes).to.deep.equal({ root: 'Test-root-1', whole: 'Test-whole-2' });
  });

  it('@global inside a rule, which stays inside that rule', () => {
    const styles = {
      root: {
        color: 'red',
        '@global': {
          span: {
            color: 'green',
          },
          '@media print': {
            em: {
              top: 0,
            },
          },
        },
        '@global b': {
          color: 'blue',
        },
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      [
        '.Test-root-1 {',
        '  color: red;',
        '}',
        '.Test-root-1 span {',
        '  color: green;',
        '}',
        'root {',
        '  .Test-em-2 {',
        '    top: 0;',
        '  }',
        '}',
        '.Test-root-1 b {',
        '  color: blue;',
        '}',
      ].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({ root: 'Test-root-1', em: 'Test-em-2' });
    expect(sheet.global).to.equal(false);
  });

  it('@global inside @media', () => {
    const styles = {
      '@media print': {
        '@global': {
          body: {
            margin: 0,
          },
        },
      },
      root: {
        top: 0,
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      [
        '@media print {',
        '  body {',
        '    margin: 0;',
        '  }',
        '}',
        '.Test-root-1 {',
        '  top: 0;',
        '}',
      ].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({ root: 'Test-root-1' });
    expect(sheet.global).to.equal(true);
  });

  it('@keyframes for the whole page', () => {
    const styles = {
      '@global': {
        '@keyframes mui-auto-fill': {},
        '@keyframes mui-auto-fill-cancel': {},
      },
      root: {
        animationName: 'mui-auto-fill-cancel',
      },
    };
    const sheet = sheetFor(styles);
    expect(sheet.toString()).to.equal(
      [
        '@keyframes mui-auto-fill {}',
        '@keyframes mui-auto-fill-cancel {}',
        '.Test-root-1 {',
        '  animation-name: mui-auto-fill-cancel;',
        '}',
      ].join('\n'),
    );
    expect(sheet.classes).to.deep.equal({ root: 'Test-root-1' });
    expect(sheet.global).to.equal(true);
    expect(sheet.keyframes).to.deep.equal({
      'mui-auto-fill': 'mui-auto-fill',
      'mui-auto-fill-cancel': 'mui-auto-fill-cancel',
    });
  });
});
