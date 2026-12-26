import React from 'react';
import { announce } from './lifetime';

/**
 * Renders nothing, and says for how long a provider gives something out: a theme, or a sheets manager.
 *
 * `count` is provide() or provideManager() of ./lifetime. It is called when the provider is in the document and
 * answers with what to call when it is taken out. A class is told both in time: a provider that takes the place of
 * another one has counted itself in before anything else happens on the page, which an effect would do too late. And
 * unlike an effect of that kind, it may be rendered on a server.
 */
export default class Gives extends React.Component {
  componentDidMount() {
    this.start();
  }

  componentDidUpdate() {
    if (this.given !== this.props.what) {
      const stop = this.stop;
      this.start();
      if (stop) {
        stop();
      }
    }
  }

  componentWillUnmount() {
    if (this.stop) {
      this.stop();
    }
  }

  start() {
    const { count, what } = this.props;
    this.given = what;
    this.stop = count(what);
  }

  render() {
    const { what } = this.props;
    if (this.given !== what && what != null) {
      announce(what);
    }
    return null;
  }
}
