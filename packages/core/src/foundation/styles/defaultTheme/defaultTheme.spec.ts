import { useTheme, makeStyles, styled } from '@pixagram/material-ui-core/foundation/styles';
import Grid from '@pixagram/material-ui-core/Grid';
import { expectType } from '@pixagram/material-ui-core/foundation/types';

declare module '@pixagram/material-ui-core/foundation/styles' {
  interface DefaultTheme {
    myProperty: string;
  }
}

{
  const value = useTheme().myProperty;
  expectType<string, typeof value>(value);
}

{
  makeStyles((theme) => {
    const value = theme.myProperty;
    expectType<string, typeof value>(value);

    return {
      root: {
        width: 1,
      },
    };
  });
}

{
  styled(Grid)(({ theme }) => {
    const value = theme.myProperty;
    expectType<string, typeof value>(value);

    return {
      width: 1,
    };
  });
}
