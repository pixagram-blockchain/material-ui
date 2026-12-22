import { formatMuiErrorMessage as _formatMuiErrorMessage } from '@pixagram/material-ui-core/foundation/utils';
throw new Error(process.env.NODE_ENV !== 'production' ? `exists` : _formatMuiErrorMessage(1));
throw new Error(
  process.env.NODE_ENV !== 'production' ? `will be created` : _formatMuiErrorMessage(2),
);
