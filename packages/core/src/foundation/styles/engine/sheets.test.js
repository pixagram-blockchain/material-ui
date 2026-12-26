import { expect } from 'chai';
import { attach, createOpenSheet, createSheet, detach, rewrite, SheetsRegistry } from './sheets';

describe('style sheets in the document', () => {
  const made = [];

  function sheet(index, options) {
    const created = createSheet(
      { root: { top: index } },
      {
        index,
        meta: `SheetsTest${index}`,
        classNamePrefix: 'SheetsTest',
        link: false,
        generateId: (rule) => `sheets-test-${rule.key}-${index}`,
        ...options,
      },
    );
    made.push(created);
    return created;
  }

  const order = () =>
    Array.from(document.head.querySelectorAll('style[data-meta^="SheetsTest"]')).map((element) =>
      element.getAttribute('data-meta'),
    );

  afterEach(() => {
    made.splice(0).forEach(detach);
  });

  it('puts a sheet where its index says, whenever it comes', () => {
    [30, 10, 40, 20].forEach((index) => attach(sheet(index)));
    expect(order()).to.deep.equal(['SheetsTest10', 'SheetsTest20', 'SheetsTest30', 'SheetsTest40']);
  });

  it('puts a sheet behind those of the same index', () => {
    const first = attach(sheet(10, { meta: 'SheetsTestFirst' }));
    attach(sheet(10, { meta: 'SheetsTestSecond' }));
    attach(sheet(5));
    expect(order()).to.deep.equal(['SheetsTest5', 'SheetsTestFirst', 'SheetsTestSecond']);

    detach(first);
    expect(order()).to.deep.equal(['SheetsTest5', 'SheetsTestSecond']);
    attach(first);
    expect(order()).to.deep.equal(['SheetsTest5', 'SheetsTestSecond', 'SheetsTestFirst']);
  });

  it('writes the rules, and says what the sheet is for', () => {
    const { element } = attach(sheet(10, { media: 'print' }));
    expect(element.textContent).to.equal('\n.sheets-test-root-10 {\n  top: 10px;\n}\n');
    expect(element.getAttribute('data-jss')).to.equal('');
    expect(element.getAttribute('media')).to.equal('print');
    expect(element.parentNode).to.equal(document.head);
  });

  it('starts behind an insertion point that is a node', () => {
    const point = document.createComment('here');
    document.head.insertBefore(point, document.head.firstChild);
    const jss = { options: { insertionPoint: point } };
    const second = attach(sheet(20, { jss }));
    const first = attach(sheet(10, { jss }));
    expect(point.nextSibling).to.equal(first.element);
    expect(first.element.nextSibling).to.equal(second.element);
    document.head.removeChild(point);
  });

  it('starts behind an insertion point that is the text of a comment', () => {
    const point = document.createComment(' sheets-test-point ');
    document.head.insertBefore(point, document.head.firstChild);
    const { element } = attach(
      sheet(10, { jss: { options: { insertionPoint: 'sheets-test-point' } } }),
    );
    expect(point.nextSibling).to.equal(element);
    document.head.removeChild(point);
  });

  it('keeps the sheets of two insertion points apart', () => {
    const point = document.createComment('here');
    document.head.insertBefore(point, document.head.firstChild);
    const pointed = attach(sheet(20, { jss: { options: { insertionPoint: point } } }));
    const plain = attach(sheet(10));
    const plainLater = attach(sheet(30));
    expect(point.nextSibling).to.equal(pointed.element);
    expect(plain.element.nextSibling).to.equal(plainLater.element);
    expect(document.head.lastChild).to.equal(plainLater.element);
    document.head.removeChild(point);
  });

  it('takes the rules of an open sheet one by one, and leaves out what the browser does not read', () => {
    const open = createOpenSheet({ index: 10, meta: 'SheetsTestOpen' });
    made.push(open);
    attach(open);
    open.insert(['.sheets-test-a { top: 1px; }', '}', '.sheets-test-c { top: 3px; }']);
    const rules = Array.from(open.element.sheet.cssRules).map((rule) => rule.selectorText);
    expect(rules).to.deep.equal(['.sheets-test-a', '.sheets-test-c']);

    // Out of the document and back: the rules are given to it again.
    detach(open);
    attach(open);
    expect(Array.from(open.element.sheet.cssRules).map((rule) => rule.selectorText)).to.deep.equal(
      rules,
    );
  });

  it('writes a sheet that depends on props again only when its rules have changed', () => {
    const styles = { root: { top: (props) => props.top } };
    const dynamic = createSheet(styles, {
      index: 10,
      meta: 'SheetsTestDynamic',
      link: true,
      generateId: (rule) => `sheets-test-${rule.key}`,
    });
    made.push(dynamic);
    dynamic.update({ top: 1 });
    attach(dynamic);
    const css = dynamic.element.sheet;
    const rule = css.cssRules[0];
    expect(rule.selectorText).to.equal('.sheets-test-root');
    expect(rule.style.top).to.equal('1px');

    rewrite(dynamic);
    expect(css.cssRules[0]).to.equal(rule);

    dynamic.update({ top: 2 });
    rewrite(dynamic);
    expect(css.cssRules).to.have.length(1);
    expect(css.cssRules[0].style.top).to.equal('2px');
  });

  describe('SheetsRegistry', () => {
    it('prints its sheets by index', () => {
      const registry = new SheetsRegistry();
      [30, 10, 20].forEach((index) => registry.add(sheet(index)));
      expect(registry.toString()).to.equal(
        [10, 20, 30]
          .map((index) => `.sheets-test-root-${index} {\n  top: ${index}px;\n}`)
          .join('\n'),
      );
      expect(registry.index).to.equal(30);
    });

    it('takes a sheet once, and takes out only what it holds', () => {
      const registry = new SheetsRegistry();
      const one = sheet(10);
      registry.add(one);
      registry.add(one);
      expect(registry.registry).to.have.length(1);
      registry.remove(sheet(20));
      expect(registry.registry).to.have.length(1);
      registry.remove(one);
      expect(registry.registry).to.have.length(0);
    });

    it('can print only the sheets that are in the document', () => {
      const registry = new SheetsRegistry();
      const one = sheet(10);
      const two = sheet(20);
      registry.add(one);
      registry.add(two);
      attach(two);
      expect(registry.toString({ attached: true })).to.equal(
        '.sheets-test-root-20 {\n  top: 20px;\n}',
      );
      expect(registry.toString({ attached: false })).to.equal(
        '.sheets-test-root-10 {\n  top: 10px;\n}',
      );
    });
  });
});
