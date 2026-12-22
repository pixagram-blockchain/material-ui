import { createTheme } from '@pixagram/material-ui-core/styles';
import { expectType } from '@pixagram/material-ui-core/foundation/types';

{
  // properties of the variants can be "unset"
  const theme = createTheme({
    typography: {
      allVariants: {
        fontStyle: undefined,
      },
    },
  });

  const maybeFontStyle = theme.typography.body1.fontStyle;
  expectType<string | undefined, typeof maybeFontStyle>(maybeFontStyle);
}
