import { expect } from 'chai';
import { spy, stub } from 'sinon';
import Positioner from './Positioner';

// Positions need a browser: checks/positions.mjs compares them with popper.js.
describe('Positioner', () => {
  let anchor;
  let popper;
  let scroller;
  let instance;
  const place = (options) => {
    instance = new Positioner(anchor, popper, options);
    return instance;
  };
  const tick = () => Promise.resolve().then(() => {});

  beforeEach(() => {
    scroller = document.createElement('div');
    scroller.style.overflowY = 'auto';
    anchor = scroller.appendChild(document.createElement('button'));
    popper = document.createElement('div');
    document.body.append(scroller, popper);
  });

  afterEach(() => {
    instance.destroy();
    scroller.remove();
    popper.remove();
  });

  it('is ready to be measured at once and placed a moment later', async () => {
    const onCreate = spy();
    place({ placement: 'top-end', onCreate });
    expect(popper.style.position).to.equal('absolute');
    expect(popper.getAttribute('x-placement')).to.equal('top-end');
    expect(onCreate.callCount).to.equal(0);
    await tick();
    expect(onCreate.callCount).to.equal(1);
    expect(onCreate.args[0][0].placement).to.be.a('string');
    expect(popper.style.transform).to.match(/^translate3d\(/);
    expect(popper.style.top).to.equal('0px');
  });

  it('updates once per tick, however often it is asked to', async () => {
    const onUpdate = spy();
    place({ onUpdate });
    await tick();
    instance.update();
    instance.update();
    instance.update();
    await tick();
    expect(onUpdate.callCount).to.equal(1);
    instance.update();
    await tick();
    expect(onUpdate.callCount).to.equal(2);
  });

  it('follows the window and everything that scrolls around the anchor, until it is destroyed', () => {
    const added = [window, scroller].map((target) =>
      stub(target, 'addEventListener').callThrough(),
    );
    const removed = [window, scroller].map((target) =>
      stub(target, 'removeEventListener').callThrough(),
    );
    const calls = (stubs) => stubs.map((s) => s.args.map(([type]) => type).sort());
    try {
      place();
      expect(calls(added)).to.deep.equal([['resize', 'scroll'], ['scroll']]);
      expect(added[1].args[0][2]).to.deep.equal({ passive: true });
      instance.destroy();
      expect(calls(removed)).to.deep.equal([['resize', 'scroll'], ['scroll']]);
    } finally {
      [...added, ...removed].forEach((s) => s.restore());
    }
  });

  it('can do without listeners', () => {
    const added = stub(window, 'addEventListener').callThrough();
    try {
      place({ eventsEnabled: false });
      expect(added.callCount).to.equal(0);
      instance.enableEventListeners();
      instance.enableEventListeners();
      expect(added.callCount).to.equal(2);
    } finally {
      added.restore();
    }
  });

  it('leaves nothing behind', async () => {
    const onUpdate = spy();
    popper.style.color = 'red';
    place({ onUpdate });
    await tick();
    instance.update();
    instance.destroy();
    await tick();
    expect(onUpdate.callCount).to.equal(0);
    expect(popper.getAttribute('style')).to.equal('color: red;');
    expect(popper.hasAttribute('x-placement')).to.equal(false);
    expect(document.body.contains(popper)).to.equal(true);
  });

  it('removes the popper if it is told to', () => {
    place({ removeOnDestroy: true });
    instance.destroy();
    expect(document.body.contains(popper)).to.equal(false);
  });

  it('runs modifiers in order, including those it does not know', async () => {
    const order = [];
    const mine = (name) => (data, options) => {
      order.push([
        name,
        options.mark,
        Boolean(data.offsets.reference),
        Boolean(data.styles.transform),
      ]);
      data.styles.zIndex = 3;
      return data;
    };
    place({
      modifiers: {
        late: { enabled: true, order: 875, mark: 'b', fn: mine('late') },
        early: { enabled: true, order: 150, mark: 'a', fn: mine('early') },
        off: { enabled: false, order: 1, fn: mine('off') },
        arrow: { enabled: false },
      },
    });
    await tick();
    expect(order).to.deep.equal([
      ['early', 'a', true, false],
      ['late', 'b', true, true],
    ]);
    expect(popper.style.zIndex).to.equal('3');
  });

  it('takes a point instead of an element', async () => {
    const box = { left: 10, top: 10, right: 10, bottom: 10, width: 0, height: 0 };
    anchor = { clientWidth: 0, clientHeight: 0, getBoundingClientRect: () => box };
    const onCreate = spy();
    place({ onCreate });
    await tick();
    expect(onCreate.args[0][0].offsets.reference.left).to.equal(10);
  });
});
