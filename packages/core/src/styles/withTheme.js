import { withThemeCreator } from '../foundation/styles';
import defaultTheme from './defaultTheme';

const withTheme = withThemeCreator({
  defaultTheme,
});

export default withTheme;
