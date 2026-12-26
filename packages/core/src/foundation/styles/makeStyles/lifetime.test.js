import { expect } from 'chai';
import React from 'react';
import ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';
import createMount from 'test/utils/createMount';
import consoleErrorMock from 'test/utils/consoleErrorMock';
import makeStyles from './makeStyles';
import styled from '../styled';
import StylesProvider from '../StylesProvider';
import { sheetsManager } from '../StylesProvider/StylesProvider';
import ThemeProvider from '../ThemeProvider';

// How long a style sheet is in the document. With JSS it was there while a component used it. Here a sheet that only
// speaks about its own class names stays for as long as its theme is provided, and every other sheet is there as it
// was with JSS.
describe('makeStyles: how long a style sheet lasts', () => {
  const mount = createMount({ strict: null });
  const elements = (meta) =>
    Array.from(document.head.querySelectorAll(`style[data-meta="${meta}"]`));

  function Shown(props) {
    const { children, show = true, theme } = props;
    return <ThemeProvider theme={theme}>{show ? children : <span />}</ThemeProvider>;
  }

  function styledWith(useStyles, seen = {}) {
    return function Styled(props) {
      seen.classes = useStyles(props);
      return <div className={seen.classes.root} />;
    };
  }

  describe('a sheet that only has rules for its own class names', () => {
    it('stays when its last component is gone, and goes with its theme', () => {
      let read = 0;
      const useStyles = makeStyles(
        () => {
          read += 1;
          return { root: { padding: 8 } };
        },
        { name: 'LifetimeStays' },
      );
      const Styled = styledWith(useStyles);
      const wrapper = mount(
        <Shown theme={{}}>
          <Styled />
        </Shown>,
      );
      const [element] = elements('LifetimeStays');
      expect(element.textContent).to.include('padding: 8px');

      wrapper.setProps({ show: false });
      expect(elements('LifetimeStays')).to.deep.equal([element]);

      wrapper.setProps({ show: true });
      expect(elements('LifetimeStays')).to.deep.equal([element]);
      expect(read).to.equal(1);

      wrapper.unmount();
      expect(elements('LifetimeStays')).to.have.length(0);
    });

    it('goes with its last component when no ThemeProvider says how long the theme is needed', () => {
      let read = 0;
      const seen = {};
      const useStyles = makeStyles(
        () => {
          read += 1;
          return { root: { padding: 8 } };
        },
        { name: 'LifetimeNoProvider' },
      );
      const Styled = styledWith(useStyles, seen);
      function App(props) {
        return <div>{props.show ? <Styled /> : null}</div>;
      }
      const wrapper = mount(<App show />);
      expect(elements('LifetimeNoProvider')).to.have.length(1);
      const { root } = seen.classes;

      wrapper.setProps({ show: false });
      expect(elements('LifetimeNoProvider')).to.have.length(0);

      // It comes back as it was, without the styles being read again.
      wrapper.setProps({ show: true });
      expect(elements('LifetimeNoProvider')).to.have.length(1);
      expect(seen.classes.root).to.equal(root);
      expect(read).to.equal(1);

      wrapper.unmount();
      expect(elements('LifetimeNoProvider')).to.have.length(0);
    });

    it('stays for a component that came to it from a theme with a provider', () => {
      const useStyles = makeStyles({ root: { padding: 8 } }, { name: 'LifetimeProviderLost' });
      const Styled = styledWith(useStyles);
      // A provider without a theme gives none: the components fall back on their own.
      function App(props) {
        return (
          <ThemeProvider theme={props.theme}>
            <div>{props.show ? <Styled /> : null}</div>
          </ThemeProvider>
        );
      }
      const wrapper = mount(<App show theme={{}} />);
      expect(elements('LifetimeProviderLost')).to.have.length(1);

      consoleErrorMock.spy();
      wrapper.setProps({ theme: null });
      consoleErrorMock.reset();
      expect(elements('LifetimeProviderLost')).to.have.length(1);

      // The component was not counted when it came, so nothing says that it has gone.
      wrapper.setProps({ show: false });
      expect(elements('LifetimeProviderLost')).to.have.length(1);
      wrapper.unmount();
    });

    it('is replaced when the theme is', () => {
      const useStyles = makeStyles((theme) => ({ root: { padding: theme.padding } }), {
        name: 'LifetimeTheme',
      });
      const Styled = styledWith(useStyles);
      const wrapper = mount(
        <Shown theme={{ padding: 1 }}>
          <Styled />
        </Shown>,
      );
      expect(elements('LifetimeTheme').map((element) => element.textContent.trim())).to.have.length(
        1,
      );
      expect(elements('LifetimeTheme')[0].textContent).to.include('padding: 1px');

      wrapper.setProps({ theme: { padding: 2 } });
      expect(elements('LifetimeTheme')).to.have.length(1);
      expect(elements('LifetimeTheme')[0].textContent).to.include('padding: 2px');
      wrapper.unmount();
    });

    // The styles of a Material-UI component have the same class names under every theme that is not nested.
    it('is replaced when the theme is, also where both have the same class names', () => {
      const seen = {};
      const useStyles = makeStyles((theme) => ({ root: { padding: theme.padding } }), {
        name: 'MuiLifetimeTheme',
      });
      const Styled = styledWith(useStyles, seen);
      const wrapper = mount(
        <Shown theme={{ padding: 1 }}>
          <Styled />
        </Shown>,
      );
      expect(seen.classes.root).to.equal('MuiLifetimeTheme-root');
      expect(elements('MuiLifetimeTheme')).to.have.length(1);

      wrapper.setProps({ theme: { padding: 2 } });
      expect(seen.classes.root).to.equal('MuiLifetimeTheme-root');
      expect(elements('MuiLifetimeTheme')).to.have.length(1);
      expect(elements('MuiLifetimeTheme')[0].textContent).to.include('padding: 2px');

      // The component came to this sheet without being counted: it stays for it.
      wrapper.setProps({ show: false });
      expect(elements('MuiLifetimeTheme')).to.have.length(1);
      wrapper.setProps({ show: true });
      expect(elements('MuiLifetimeTheme')).to.have.length(1);
      wrapper.unmount();
      expect(elements('MuiLifetimeTheme')).to.have.length(0);
    });

    it('does not stay next to a sheet that stays and has its class names', () => {
      const useStyles = makeStyles((theme) => ({ root: { padding: theme.padding } }), {
        name: 'MuiLifetimeSiblings',
      });
      const Styled = styledWith(useStyles);
      const one = { padding: 1 };
      const two = { padding: 2 };
      const paddings = () =>
        elements('MuiLifetimeSiblings').map((element) => element.textContent.match(/\d+px/)[0]);
      // Two providers, neither inside the other, and what they show takes turns.
      function App(props) {
        return (
          <div>
            <ThemeProvider theme={one}>{props.show === 1 ? <Styled /> : <span />}</ThemeProvider>
            <ThemeProvider theme={two}>{props.show === 2 ? <Styled /> : <span />}</ThemeProvider>
          </div>
        );
      }
      const wrapper = mount(<App show={1} />);
      expect(paddings()).to.deep.equal(['1px']);

      // The second comes behind the first, and so it is the one that counts.
      wrapper.setProps({ show: 2 });
      expect(paddings()).to.deep.equal(['1px', '2px']);

      // It leaves with its component: otherwise it would go on counting for the components of the first.
      wrapper.setProps({ show: 1 });
      expect(paddings()).to.deep.equal(['1px']);
      wrapper.setProps({ show: 2 });
      expect(paddings()).to.deep.equal(['1px', '2px']);
      wrapper.unmount();
      expect(paddings()).to.deep.equal([]);
    });

    it('stays as long as one of two providers gives its theme out', () => {
      const theme = {};
      const useStyles = makeStyles({ root: { padding: 8 } }, { name: 'LifetimeTwoProviders' });
      const Styled = styledWith(useStyles);
      function App(props) {
        return (
          <div>
            {props.first ? (
              <ThemeProvider theme={theme}>
                <Styled />
              </ThemeProvider>
            ) : null}
            {props.second ? (
              <ThemeProvider theme={theme}>
                <Styled />
              </ThemeProvider>
            ) : null}
          </div>
        );
      }
      const wrapper = mount(<App first second />);
      expect(elements('LifetimeTwoProviders')).to.have.length(1);
      wrapper.setProps({ first: false });
      expect(elements('LifetimeTwoProviders')).to.have.length(1);
      wrapper.setProps({ second: false });
      expect(elements('LifetimeTwoProviders')).to.have.length(0);
      wrapper.unmount();
    });

    // Two pages, each with a provider of its own for the theme of the application: one leaves as the other comes.
    it('stays when a provider with the same theme takes the place of the one that goes', async () => {
      const theme = {};
      let read = 0;
      const seen = {};
      const useStyles = makeStyles(
        () => {
          read += 1;
          return { root: { padding: 8 }, '@global': { '.lifetime-swap': { margin: 1 } } };
        },
        { name: 'LifetimeSwapWholePage' },
      );
      const useStaying = makeStyles({ root: { padding: 8 } }, { name: 'LifetimeSwap' });
      const Styled = styledWith(useStaying, seen);
      const WholePage = styledWith(useStyles);
      function App(props) {
        return (
          <ThemeProvider key={props.page} theme={theme}>
            <Styled />
            <WholePage />
          </ThemeProvider>
        );
      }
      const wrapper = mount(<App page="one" />);
      const [element] = elements('LifetimeSwap');
      const { root } = seen.classes;
      expect(elements('LifetimeSwapWholePage')).to.have.length(1);

      wrapper.setProps({ page: 'two' });
      expect(elements('LifetimeSwap')).to.deep.equal([element]);
      expect(seen.classes.root).to.equal(root);
      expect(elements('LifetimeSwapWholePage')).to.have.length(1);
      expect(read).to.equal(1);
      // Also a moment later: the provider that went looks again when the render is over.
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
      expect(elements('LifetimeSwap')).to.deep.equal([element]);
      expect(elements('LifetimeSwapWholePage')).to.have.length(1);

      wrapper.unmount();
      expect(elements('LifetimeSwap')).to.have.length(0);
      expect(elements('LifetimeSwapWholePage')).to.have.length(0);
    });

    it('goes with its provider when the one that was to take its place never arrives', async () => {
      const theme = {};
      const useStyles = makeStyles({ root: { padding: 8 } }, { name: 'LifetimeNeverArrives' });
      const Styled = styledWith(useStyles);
      function Throws() {
        throw new Error('Not today');
      }
      class Boundary extends React.Component {
        state = { failed: false };

        static getDerivedStateFromError() {
          return { failed: true };
        }

        render() {
          return this.state.failed ? <span /> : this.props.children;
        }
      }
      function App(props) {
        return (
          <Boundary>
            {props.page === 'one' ? (
              <ThemeProvider key="one" theme={theme}>
                <Styled />
              </ThemeProvider>
            ) : (
              <ThemeProvider key="two" theme={theme}>
                <Throws />
              </ThemeProvider>
            )}
          </Boundary>
        );
      }
      const wrapper = mount(<App page="one" />);
      expect(elements('LifetimeNeverArrives')).to.have.length(1);

      consoleErrorMock.spy();
      wrapper.setProps({ page: 'two' });
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
      consoleErrorMock.reset();
      expect(elements('LifetimeNeverArrives')).to.have.length(0);
      wrapper.unmount();
    });

    it('stays when a StylesProvider with the same sheets manager takes the place of the one that goes', async () => {
      const useStyles = makeStyles({ root: { padding: 8 } }, { name: 'LifetimeManagerSwap' });
      const Styled = styledWith(useStyles);
      const manager = new Map();
      function App(props) {
        return (
          <ThemeProvider theme={props.theme}>
            {props.page ? (
              <StylesProvider key={props.page} sheetsManager={manager}>
                <Styled />
              </StylesProvider>
            ) : (
              <span />
            )}
          </ThemeProvider>
        );
      }
      const wrapper = mount(<App page="one" theme={{}} />);
      const [element] = elements('LifetimeManagerSwap');

      wrapper.setProps({ page: 'two' });
      expect(elements('LifetimeManagerSwap')).to.deep.equal([element]);
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
      expect(elements('LifetimeManagerSwap')).to.deep.equal([element]);
      expect(manager.size).to.equal(1);

      wrapper.setProps({ page: null });
      expect(elements('LifetimeManagerSwap')).to.have.length(0);
      wrapper.unmount();
    });

    it('goes with the sheets manager of the StylesProvider that brought it', () => {
      const useStyles = makeStyles({ root: { padding: 8 } }, { name: 'LifetimeManager' });
      const Styled = styledWith(useStyles);
      const manager = new Map();
      function App(props) {
        return (
          <ThemeProvider theme={props.theme}>
            {props.show ? (
              <StylesProvider sheetsManager={manager}>
                <Styled />
              </StylesProvider>
            ) : (
              <span />
            )}
          </ThemeProvider>
        );
      }
      const wrapper = mount(<App show theme={{}} />);
      expect(elements('LifetimeManager')).to.have.length(1);
      expect(manager.size).to.equal(1);

      wrapper.setProps({ show: false });
      expect(elements('LifetimeManager')).to.have.length(0);
      wrapper.unmount();
    });
  });

  describe('a sheet with rules for the whole page', () => {
    it('is in the document while a component uses it, and its styles are read once', () => {
      let read = 0;
      const seen = {};
      const useStyles = makeStyles(
        () => {
          read += 1;
          return {
            '@global': { '.lifetime-global': { color: 'red' } },
            root: { padding: 8 },
          };
        },
        { name: 'LifetimeGlobal' },
      );
      const Styled = styledWith(useStyles, seen);
      const wrapper = mount(
        <Shown theme={{}}>
          <Styled />
          <Styled />
        </Shown>,
      );
      expect(elements('LifetimeGlobal')).to.have.length(1);
      const css = elements('LifetimeGlobal')[0].textContent;
      const { root } = seen.classes;
      expect(css).to.include('.lifetime-global {');

      wrapper.setProps({ show: false });
      expect(elements('LifetimeGlobal')).to.have.length(0);

      wrapper.setProps({ show: true });
      expect(elements('LifetimeGlobal')).to.have.length(1);
      expect(elements('LifetimeGlobal')[0].textContent).to.equal(css);
      expect(seen.classes.root).to.equal(root);
      expect(read).to.equal(1);

      wrapper.unmount();
      expect(elements('LifetimeGlobal')).to.have.length(0);
    });

    ['@font-face', '@global .lifetime-prefixed', '@import'].forEach((key) => {
      it(`counts ${key} as such a rule`, () => {
        const name = `LifetimePage${key.replace(/\W/g, '')}`;
        const value = key === '@import' ? 'url(about:blank)' : { fontFamily: 'Lifetime' };
        const useStyles = makeStyles({ [key]: value, root: { padding: 8 } }, { name });
        const Styled = styledWith(useStyles);
        const wrapper = mount(
          <Shown theme={{}}>
            <Styled />
          </Shown>,
        );
        expect(elements(name)).to.have.length(1);
        wrapper.setProps({ show: false });
        expect(elements(name)).to.have.length(0);
        wrapper.unmount();
      });
    });

    it('keeps rules under @global that are inside a rule of its own for a sheet that stays', () => {
      const useStyles = makeStyles(
        { root: { '@global': { span: { color: 'red' } } } },
        { name: 'LifetimeNestedGlobal' },
      );
      const Styled = styledWith(useStyles);
      const wrapper = mount(
        <Shown theme={{}}>
          <Styled />
        </Shown>,
      );
      wrapper.setProps({ show: false });
      expect(elements('LifetimeNestedGlobal')).to.have.length(1);
      wrapper.unmount();
    });
  });

  describe('styles that share their name', () => {
    it('are each in the document while a component uses them', () => {
      const useStyles1 = makeStyles({ root: { padding: 1 } }, { name: 'MuiLifetimeTwin' });
      const useStyles2 = makeStyles({ root: { margin: 2 } }, { name: 'MuiLifetimeTwin' });
      const First = styledWith(useStyles1);
      const Second = styledWith(useStyles2);
      function App(props) {
        return (
          <ThemeProvider theme={props.theme}>
            <div>
              {props.first ? <First /> : null}
              {props.second ? <Second /> : null}
            </div>
          </ThemeProvider>
        );
      }
      const css = () => elements('MuiLifetimeTwin').map((element) => element.textContent.trim());
      const wrapper = mount(<App theme={{}} first second />);
      expect(css()).to.deep.equal([
        '.MuiLifetimeTwin-root {\n  padding: 1px;\n}',
        '.MuiLifetimeTwin-root {\n  margin: 2px;\n}',
      ]);

      wrapper.setProps({ first: false });
      expect(css()).to.deep.equal(['.MuiLifetimeTwin-root {\n  margin: 2px;\n}']);

      wrapper.setProps({ first: true, second: false });
      expect(css()).to.deep.equal(['.MuiLifetimeTwin-root {\n  padding: 1px;\n}']);

      // In the order of the styles, whichever came back last.
      wrapper.setProps({ second: true });
      expect(css()).to.deep.equal([
        '.MuiLifetimeTwin-root {\n  padding: 1px;\n}',
        '.MuiLifetimeTwin-root {\n  margin: 2px;\n}',
      ]);
      wrapper.unmount();
      expect(css()).to.deep.equal([]);
    });
  });

  describe('a class name generator of the application', () => {
    it('makes every sheet leave with its last component, as its names may be those of another sheet', () => {
      const useStyles = makeStyles({ root: { padding: 8 } }, { name: 'LifetimeGenerator' });
      const Styled = styledWith(useStyles);
      function App(props) {
        return (
          <StylesProvider generateClassName={(rule) => `lifetime-${rule.key}`}>
            <ThemeProvider theme={props.theme}>{props.show ? <Styled /> : <span />}</ThemeProvider>
          </StylesProvider>
        );
      }
      const wrapper = mount(<App show theme={{}} />);
      expect(elements('LifetimeGenerator')[0].textContent).to.include('.lifetime-root {');
      wrapper.setProps({ show: false });
      expect(elements('LifetimeGenerator')).to.have.length(0);
      wrapper.unmount();
    });
  });

  describe('styles that depend on props', () => {
    it('give each component a sheet of its own, next to the one that stays', () => {
      const seen = {};
      const useStyles = makeStyles(
        { root: { margin: 1, padding: (props) => props.padding } },
        { name: 'LifetimeProps' },
      );
      const Styled = styledWith(useStyles, seen);
      function App(props) {
        return (
          <ThemeProvider theme={props.theme}>
            <div>
              {props.show ? <Styled padding={props.padding} /> : null}
              {props.show ? <Styled padding={3} /> : null}
            </div>
          </ThemeProvider>
        );
      }
      // What depends on props is given to the document rule by rule, so it is read from there.
      const styles = () =>
        elements('LifetimeProps').map((element) => {
          const { style } = element.sheet.cssRules[0];
          return style.margin || style.padding;
        });
      const wrapper = mount(<App show padding={2} theme={{}} />);
      expect(styles()).to.deep.equal(['1px', '2px', '3px']);

      wrapper.setProps({ padding: 4 });
      expect(styles()).to.deep.equal(['1px', '4px', '3px']);

      wrapper.setProps({ show: false });
      expect(styles()).to.deep.equal(['1px']);
      wrapper.unmount();
      expect(styles()).to.deep.equal([]);
    });

    it('share a class between the components of styled() that ask for the same', () => {
      const Styled = styled('div')((props) => ({ padding: props.padding }), {
        name: 'LifetimeShared',
      });
      function App(props) {
        return (
          <ThemeProvider theme={props.theme}>
            <div>
              <Styled id="one" padding={1} />
              <Styled id="two" padding={1} />
              <Styled id="three" padding={props.padding} />
            </div>
          </ThemeProvider>
        );
      }
      const wrapper = mount(<App padding={2} theme={{}} />);
      const className = (id) => wrapper.find(`div#${id}`).prop('className');

      const one = className('one');
      expect(className('two')).to.equal(one);
      expect(className('three')).not.to.equal(one);
      // One sheet for what does not depend on props, which is nothing here, and one for the classes.
      expect(elements('LifetimeShared')).to.have.length(2);
      expect(elements('LifetimeShared')[1].sheet.cssRules.length).to.equal(2);

      wrapper.setProps({ padding: 1 });
      expect(className('three')).to.equal(one);
      expect(elements('LifetimeShared')[1].sheet.cssRules.length).to.equal(2);
      wrapper.unmount();
      expect(elements('LifetimeShared')).to.have.length(0);
    });

    it('say so once when the props of a styled() component have given a great many styles', function test() {
      this.timeout(20000);
      const Styled = styled('div')((props) => ({ left: props.left }), { name: 'LifetimeDragged' });
      const wrapper = mount(
        <ThemeProvider theme={{}}>
          <Styled left={0} />
        </ThemeProvider>,
      );
      consoleErrorMock.spy();
      for (let left = 1; left < 2100; left += 1) {
        wrapper.setProps({ children: <Styled left={left} /> });
      }
      const messages = consoleErrorMock.messages();
      consoleErrorMock.reset();
      expect(messages).to.have.length(1);
      expect(messages[0]).to.include('(LifetimeDragged) gave 2000 different styles');
      // Every one of them is still a rule: nothing says that no element needs it any more.
      expect(elements('LifetimeDragged')[1].sheet.cssRules.length).to.equal(2100);
      wrapper.unmount();
      expect(elements('LifetimeDragged')).to.have.length(0);
    });
  });
  // Not how styles are meant to be declared, but it has always worked: with JSS a sheet went with its component.
  describe('styles declared while a component renders', () => {
    let container;

    beforeEach(() => {
      container = document.createElement('div');
    });

    afterEach(() => {
      act(() => {
        ReactDOM.unmountComponentAtNode(container);
      });
    });

    function show(element, theme) {
      act(() => {
        ReactDOM.render(
          theme ? <ThemeProvider theme={theme}>{element}</ThemeProvider> : element,
          container,
        );
      });
    }

    // Without a name: styles that are declared twice under one name are counted anyway (see above).
    it('leave one sheet, the last, when a hook is declared in a component', async () => {
      function Styled(props) {
        const useStyles = makeStyles(
          { root: { padding: props.padding } },
          { classNamePrefix: 'LifetimeHookInRender' },
        );
        return <div className={useStyles().root} />;
      }
      const theme = {};
      for (let padding = 1; padding <= 5; padding += 1) {
        show(<Styled padding={padding} />, theme);
      }
      // The sheets of the renders before go when the render that replaced them is over.
      await Promise.resolve();
      expect(elements('LifetimeHookInRender')).to.have.length(1);
      expect(elements('LifetimeHookInRender')[0].textContent).to.include('padding: 5px');
    });

    it('stop staying in the document when they have become too many', function test() {
      this.timeout(20000);
      // A new component at every render: the one before is taken away, and nothing remembers its sheet.
      function Parent(props) {
        const useStyles = makeStyles(
          { root: { padding: props.padding } },
          { classNamePrefix: 'LifetimeTooMany' },
        );
        const Styled = () => <div className={useStyles().root} />;
        return <Styled />;
      }
      const theme = {};
      consoleErrorMock.spy();
      for (let padding = 0; padding < 2100; padding += 1) {
        show(<Parent padding={padding} />, theme);
      }
      const messages = consoleErrorMock.messages();
      consoleErrorMock.reset();
      expect(messages).to.have.length(1);
      expect(messages[0]).to.include('2000 style sheets are being kept');
      // Those that stayed before the limit, less the few that the tests above have left, and the one in use.
      expect(elements('LifetimeTooMany').length).to.be.within(1990, 2001);

      act(() => {
        ReactDOM.unmountComponentAtNode(container);
      });
      expect(elements('LifetimeTooMany')).to.have.length(0);
    });

    it('are not kept without end outside the document either', function test() {
      this.timeout(20000);
      function Styled(props) {
        const useStyles = makeStyles(
          { root: { padding: props.padding } },
          { classNamePrefix: 'LifetimeWaiting' },
        );
        return <div className={useStyles().root} />;
      }
      const before = sheetsManager.size;
      // Without a ThemeProvider: each sheet leaves the document with the render that replaces it, and waits.
      for (let padding = 0; padding < 2100; padding += 1) {
        show(<Styled padding={padding} />);
      }
      expect(elements('LifetimeWaiting')).to.have.length(1);
      expect(sheetsManager.size - before).to.be.within(1, 2001);
    });
  });
});
