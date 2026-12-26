import * as React from 'react';
import { GenerateId } from '../createGenerateClassName';

export interface StylesOptions {
  disableGeneration?: boolean;
  generateClassName?: GenerateId;
  injectFirst?: boolean;
  /**
   * Where the style sheets go: `jss.options.insertionPoint`, a node, or the text of a comment in `<head>`.
   * A JSS instance fits; nothing else of it is used, as the styles are no longer compiled by JSS.
   */
  jss?: { options?: { insertionPoint?: string | Node } } | object;
  // TODO need info @oliviertassinari
  sheetsCache?: {};
  // TODO need info @oliviertassinari
  sheetsManager?: {};
  // TODO need info @oliviertassinari
  sheetsRegistry?: {};
}

export const StylesContext: React.Context<StylesOptions>;

export interface StylesProviderProps extends StylesOptions {
  children: React.ReactNode;
}

declare const StylesProvider: React.ComponentType<StylesProviderProps>;

export default StylesProvider;
