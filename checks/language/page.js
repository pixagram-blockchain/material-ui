// pixagram.com translates Material-UI's own words by rewriting theme.props in place (src/js/theme/locale.js), so that no
// style sheet has to be built again. That only works if theme.props is read at every render.
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { createTheme, ThemeProvider } from '@material-ui/core/styles';
import Button from '@material-ui/core/Button';
import TextField from '@material-ui/core/TextField';
import Alert from '@material-ui/lab/Alert';
import Autocomplete from '@material-ui/lab/Autocomplete';

const WORDS = {
  en: { clear: 'Clear', close: 'Close', open: 'Open', loading: 'Loading…', none: 'No options' },
  fr: { clear: 'Effacer', close: 'Fermer', open: 'Ouvrir', loading: 'Chargement…', none: 'Aucune option' },
};
const theme = createTheme({ props: { MuiButton: { size: 'small' } } });
function speak(language) {
  const w = WORDS[language];
  theme.props.MuiAutocomplete = { ...(theme.props.MuiAutocomplete || {}), clearText: w.clear, closeText: w.close, openText: w.open, loadingText: w.loading, noOptionsText: w.none };
  theme.props.MuiAlert = { ...(theme.props.MuiAlert || {}), closeText: w.close };
  theme.props.MuiButton.size = language === 'fr' ? 'large' : 'small';
}

const field = (params) => <TextField {...params} />;
const noop = () => {};
const Page = ({ late }) => (
  <ThemeProvider theme={theme}>
    <Alert onClose={noop}>text</Alert>
    <Autocomplete options={['a', 'b']} value="a" renderInput={field} />
    <Autocomplete options={[]} open openOnFocus renderInput={field} />
    <Autocomplete options={[]} open loading renderInput={field} />
    <Button>button</Button>
    {late && <Alert onClose={noop}>shown after the change</Alert>}
  </ThemeProvider>
);

const host = document.createElement('div');
document.body.appendChild(host);
window.language = {
  show(language, late) { speak(language); ReactDOM.render(<Page late={late} />, host); },
  words: () => [...document.querySelectorAll('[title],[aria-label],.MuiAutocomplete-noOptions,.MuiAutocomplete-loading,.MuiButton-root')].map((e) => e.title || e.getAttribute('aria-label') || (e.className.match(/MuiButton-size\w+/) || [e.textContent])[0]),
  sheets: () => document.querySelectorAll('style').length,
};
