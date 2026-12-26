// A page rendered to a string the way a server does it, where there is no document: see ../server.mjs.
import React from 'react';
import { renderToString } from 'preact-render-to-string';
import { ServerStyleSheets, ThemeProvider, createTheme, makeStyles, withStyles, styled } from '@material-ui/core/styles';
import Box from '@material-ui/core/Box';
import Button from '@material-ui/core/Button';
import Checkbox from '@material-ui/core/Checkbox';
import Chip from '@material-ui/core/Chip';
import CssBaseline from '@material-ui/core/CssBaseline';
import Grid from '@material-ui/core/Grid';
import LinearProgress from '@material-ui/core/LinearProgress';
import List from '@material-ui/core/List';
import ListItem from '@material-ui/core/ListItem';
import ListItemText from '@material-ui/core/ListItemText';
import Paper from '@material-ui/core/Paper';
import Slider from '@material-ui/core/Slider';
import Tab from '@material-ui/core/Tab';
import Tabs from '@material-ui/core/Tabs';
import TextField from '@material-ui/core/TextField';
import Typography from '@material-ui/core/Typography';

// Every kind of style there is: of the theme, of props, for the whole page, keyframes, media queries, nested rules,
// a property that browsers prefix, and the same name as a component of the library.
const useStyles = makeStyles((theme) => ({
  root: { padding: theme.spacing(2), display: 'flex', transition: 'opacity 1s', userSelect: 'none', '&:hover': { color: 'red' } },
  title: (props) => ({ color: props.color, fontSize: props.size }),
  '@keyframes spin': { from: { transform: 'rotate(0deg)' }, to: { transform: 'rotate(360deg)' } },
  spinning: { animation: '$spin 1s linear infinite' },
  '@media (min-width: 600px)': { root: { padding: theme.spacing(4) } },
}), { name: 'ServerPage' });
const useGlobal = makeStyles({ '@global': { '.server-page-note': { opacity: 0.5 } }, note: { margin: 4 } });
const Fancy = withStyles({ root: { border: 0, borderRadius: 3, height: 48, padding: '0 30px' }, label: { textTransform: 'capitalize' } })(Button);
const Rainbow = withStyles({ root: { backgroundImage: 'linear-gradient(red, blue)' } }, { name: 'MuiButton' })(Button);
const Colored = styled('div')((props) => ({ background: props.bg, margin: props.m, '&:hover': { opacity: 0.5 } }));
const Plain = styled('span')({ fontWeight: 700 });

function Thing({ color, size, children }) {
  const classes = useStyles({ color, size });
  const global = useGlobal();
  return <div className={classes.root}><h1 className={`${classes.title} ${classes.spinning}`}>{children}</h1><i className={`server-page-note ${global.note}`} /></div>;
}

function Page({ n, nested }) {
  return (
    <div>
      <CssBaseline />
      <Thing color="red" size={12}>one</Thing>
      <Thing color="blue" size={n}>two</Thing>
      <Fancy>fancy</Fancy>
      <Rainbow>rainbow</Rainbow>
      <Button variant="contained" color="primary">button</Button>
      <Colored bg="#fff" m={1}>a</Colored>
      <Colored bg="#fff" m={1}>b</Colored>
      <Colored bg="#000" m={n}>c</Colored>
      <Plain>plain</Plain>
      <Box display="flex" alignItems="center" mt={2} p={n % 4}>box</Box>
      <Box display="flex" alignItems="center" mt={2}>another</Box>
      <Box display="flex" alignItems="center" mt={2}>and the same again</Box>
      <Typography variant="h4" gutterBottom>typography</Typography>
      <Paper elevation={3}><TextField label="name" variant="outlined" defaultValue="x" /></Paper>
      <Checkbox defaultChecked />
      <Slider defaultValue={30} />
      <Tabs value={0}><Tab label="a" /><Tab label="b" /></Tabs>
      <List><ListItem button><ListItemText primary="item" secondary="more" /></ListItem></List>
      <Grid container spacing={2}><Grid item xs={6}>a</Grid><Grid item xs={6}>b</Grid></Grid>
      <Chip label="chip" onDelete={() => {}} />
      <LinearProgress />
      {nested ? (
        <ThemeProvider theme={(outer) => ({ ...outer, palette: { ...outer.palette, primary: { ...outer.palette.primary, main: '#0a0' } } })}>
          <Button color="primary">nested</Button>
        </ThemeProvider>
      ) : null}
    </div>
  );
}

const theme = createTheme();

export const ways = {
  'one theme for every request': (n) => ({ sheets: new ServerStyleSheets(), page: <ThemeProvider theme={theme}><Page n={n} nested /></ThemeProvider> }),
  'a theme for each request': (n) => ({ sheets: new ServerStyleSheets(), page: <ThemeProvider theme={createTheme()}><Page n={n} nested /></ThemeProvider> }),
  'no ThemeProvider': (n) => ({ sheets: new ServerStyleSheets(), page: <Page n={n} /> }),
  'no ServerStyleSheets': (n) => ({ sheets: null, page: <ThemeProvider theme={theme}><Page n={n} nested /></ThemeProvider> }),
};

function request(way, n) {
  const { sheets, page } = ways[way](n);
  const html = renderToString(sheets ? sheets.collect(page) : page);
  return { html, css: sheets ? sheets.toString() : '' };
}

/** Answers `requests` requests in each way (or in those of `only`), and says what the first and the last of them gave. */
export function run(requests, only) {
  const said = [];
  const { error, warn } = console;
  console.error = (...args) => said.push(args.map(String).join(' '));
  console.warn = console.error;
  const result = { document: typeof document, window: typeof window, ways: {} };
  try {
    for (const way of only || Object.keys(ways)) {
      const first = request(way, 3);
      const start = performance.now();
      let last = first;
      let steady = true;
      for (let i = 1; i < requests; i += 1) {
        last = request(way, 3);
        steady = steady && last.css === first.css;
      }
      const each = (performance.now() - start) / Math.max(1, requests - 1);
      // Other props: other styles for what depends on them.
      result.ways[way] = { first, last, steady, each, other: request(way, 7) };
    }
  } finally {
    console.error = error;
    console.warn = warn;
  }
  result.said = said;
  return result;
}
