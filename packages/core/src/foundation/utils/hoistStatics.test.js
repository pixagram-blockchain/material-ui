import * as React from 'react';
import { expect } from 'chai';
import original from 'hoist-non-react-statics';
import hoistStatics from './hoistStatics';

const own = (component) =>
  Reflect.ownKeys(component)
    .map(String)
    .filter(
      (key) =>
        ![
          'length',
          'name',
          'prototype',
          'arguments',
          'caller',
          'constructor',
          'apply',
          'bind',
          'call',
          'toString',
          'Symbol(Symbol.hasInstance)',
        ].includes(key),
    )
    .sort();

describe('hoistStatics', () => {
  class Parent extends React.Component {
    render() {
      return null;
    }
  }
  Parent.fromParent = 1;
  class Child extends Parent {}
  Child.muiName = 'Child';
  Child.defaultProps = { a: 1 };
  Child.getDerivedStateFromProps = () => null;
  Child[Symbol.for('mine')] = 2;
  const Plain = () => null;
  Plain.muiName = 'Plain';
  Plain.propTypes = {};
  Plain.contextTypes = {};
  Plain.fetchData = () => {};
  const Forwarded = React.forwardRef(() => null);
  Forwarded.muiName = 'Forwarded';
  Forwarded.displayName = 'Named';
  const Memo = React.memo(Plain);
  Memo.muiName = 'Memo';

  Object.entries({ Child, Plain, Forwarded, Memo }).forEach(([name, source]) => {
    it(`copies what hoist-non-react-statics copies from ${name}`, () => {
      const [ours, theirs] = [hoistStatics, original].map((hoist) =>
        hoist(
          React.forwardRef(() => null),
          source,
        ),
      );
      expect(own(ours)).to.deep.equal(own(theirs));
      expect(ours.muiName).to.equal(source.muiName);
    });
  });

  it('keeps getters', () => {
    const source = () => null;
    let read = 0;
    Object.defineProperty(source, 'lazy', {
      configurable: true,
      enumerable: true,
      get: () => {
        read += 1;
        return read;
      },
    });
    const target = hoistStatics(() => null, source);
    expect(read).to.equal(0);
    expect(target.lazy).to.equal(1);
  });

  it('leaves the target alone when an element is wrapped', () => {
    const target = () => null;
    expect(own(hoistStatics(target, 'div'))).to.deep.equal([]);
  });
});
