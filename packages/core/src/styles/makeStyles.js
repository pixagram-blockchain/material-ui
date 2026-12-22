import { makeStyles as makeStylesWithoutDefault } from '../foundation/styles';
import defaultTheme from './defaultTheme';

function makeStyles(stylesOrCreator, options = {}) {
  return makeStylesWithoutDefault(stylesOrCreator, {
    defaultTheme,
    ...options,
  });
}

export default makeStyles;
