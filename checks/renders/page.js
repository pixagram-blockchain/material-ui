// What the feed, the menus and the dialogs of pixagram.com are made of, and a counter for rendered components.
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { options } from 'preact';
import { createTheme, ThemeProvider } from '@material-ui/core/styles';
import withStyles from '@material-ui/core/styles/withStyles';
import { createSvgIcon } from '@material-ui/core/utils';
import {
  Avatar, Box, Button, ButtonBase, Card, CardContent, CardHeader, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  Fade, FormControlLabel, IconButton, List, ListItem, ListItemIcon, ListItemText, Slider, Tab, Tabs, TextField, Tooltip, Typography,
} from '@material-ui/core';

let rendered = null;
// Preact calls options._render (__r once minified) before every component render.
const hook = '__r' in options ? '__r' : '_render';
const previous = options[hook];
options[hook] = (vnode) => { if (rendered && typeof vnode.type === 'function') rendered.push(vnode.type.displayName || vnode.type.name || '?'); if (previous) previous(vnode); };

const noop = () => {};
const theme = createTheme();
const Icon = createSvgIcon(<path d="M4 4h16v16H4z" />, 'Square'); // like every icon of @material-ui/icons

const Post = withStyles({ title: { fontWeight: 'bold' }, action: { color: '#aaa', '&:hover': { color: '#fff' } } })(({ classes, i, n }) => (
  <Card elevation={0}>
    <CardHeader avatar={<Avatar src="data:," alt="a" />} title={<Typography variant="body2" className={classes.title}>{`Author ${i}`}</Typography>} subheader={`sub ${n}`} />
    <CardContent>
      <Typography variant="h6" component="h2" className={classes.title}>{`Title ${i}`}</Typography>
      <Typography variant="body2" color="textSecondary" component="p">Description</Typography>
      <Chip size="small" label="pixelart" onClick={noop} />
      <Chip size="small" label="art" onClick={noop} />
    </CardContent>
    <div>
      {['Like', 'Share', 'More'].map((t) => <Tooltip key={t} title={t}><IconButton size="small" className={classes.action} onClick={noop}><Icon /></IconButton></Tooltip>)}
      <Button variant="contained" color="primary" size="small" startIcon={<Icon />} onClick={noop}>{`Vote ${n}`}</Button>
    </div>
  </Card>
));

const cases = {
  Typography: (n, i) => <Typography key={i} variant="body2">{`text ${n}`}</Typography>,
  Icon: (n, i) => <Icon key={i} className={`n${n}`} />,
  ButtonBase: (n, i) => <ButtonBase key={i} onClick={noop}>{`b${n}`}</ButtonBase>,
  Button: (n, i) => <Button key={i} variant="contained" color="primary" onClick={noop}>{`b${n}`}</Button>,
  'IconButton with an icon': (n, i) => <IconButton key={i} size="small" onClick={noop} className={`n${n}`}><Icon /></IconButton>,
  'the same in a Tooltip': (n, i) => <Tooltip key={i} title="Close"><IconButton size="small" onClick={noop} className={`n${n}`}><Icon /></IconButton></Tooltip>,
  Fade: (n, i) => <Fade key={i} in timeout={300}><img alt={`x${n}`} /></Fade>,
  Box: (n, i) => <Box key={i} display="flex" alignItems="center" mt={1}>{`x${n}`}</Box>,
  ListItem: (n, i) => <ListItem key={i} button onClick={noop}><ListItemIcon><Icon /></ListItemIcon><ListItemText primary={`primary ${n}`} secondary="secondary" /></ListItem>,
  TextField: (n, i) => <TextField key={i} variant="filled" label="Label" value={`v${n}`} onChange={noop} fullWidth />,
  Checkbox: (n, i) => <FormControlLabel key={i} label={`c${n}`} control={<Checkbox checked onChange={noop} color="primary" />} />,
  Slider: (n, i) => <Slider key={i} min={0} max={100} value={40 + n} onChange={noop} />,
  'Tabs, three of them': (n, i) => <Tabs key={i} value={n % 2} onChange={noop} variant="fullWidth"><Tab label="One" /><Tab label="Two" /><Tab label="Three" /></Tabs>,
  'Post in the feed': (n, i) => <Post key={i} i={i} n={n} />,
  'Dialog with a form': (n, i) => (
    <Dialog key={i} open transitionDuration={0}>
      <DialogTitle>Send</DialogTitle>
      <DialogContent>
        <TextField variant="filled" label="To" value={`v${n}`} onChange={noop} />
        <TextField variant="outlined" label="Memo" value="" onChange={noop} />
        <FormControlLabel label="Encrypt" control={<Checkbox checked onChange={noop} />} />
      </DialogContent>
      <DialogActions><Button onClick={noop}>Cancel</Button><Button color="primary" onClick={noop}>Send</Button></DialogActions>
    </Dialog>
  ),
};

const EACH = 10;
const host = document.createElement('div');
document.body.appendChild(host);
const show = (items) => ReactDOM.render(<ThemeProvider theme={theme}>{React.createElement(List, null, ...items)}</ThemeProvider>, host);

window.renders = {
  names: Object.keys(cases),
  each: (name) => (name.startsWith('Dialog') ? 1 : EACH),
  show(name, n) { rendered = []; show(Array.from({ length: window.renders.each(name) }, (_, i) => cases[name](n, i))); },
  count() {
    const list = rendered;
    rendered = null;
    const by = {};
    list.forEach((x) => { by[x] = (by[x] || 0) + 1; });
    return { total: list.length, by };
  },
  clear() { ReactDOM.unmountComponentAtNode(host); },
};
// The provider and the list around the cases.
window.renders.around = (() => { rendered = []; show([null, null]); const n = rendered.length; rendered = null; ReactDOM.unmountComponentAtNode(host); return n; })();
