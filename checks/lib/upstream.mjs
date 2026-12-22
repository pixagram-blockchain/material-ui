// Material-UI's own documentation demos and regression fixtures, at the commit this fork comes from.
// They are only needed to run the gallery, so they are fetched instead of being kept in this repository.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { checks, root } from './bundle.mjs';

export function upstreamDemos() {
  const mui = JSON.parse(fs.readFileSync(path.join(root, 'UPSTREAM.json'), 'utf8'))['material-ui'];
  const dir = path.join(checks, '.upstream');
  const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: ['ignore', 'ignore', 'inherit'] });
  if (!fs.existsSync(path.join(dir, '.complete'))) {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    git('init', '-q');
    git('remote', 'add', 'origin', mui.repository);
    git('config', 'extensions.partialClone', 'origin');
    git('sparse-checkout', 'set', '--no-cone', '/docs/src/pages/', '/test/regressions/');
    git('fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', mui.commit);
    git('checkout', '-q', 'FETCH_HEAD');
    fs.writeFileSync(path.join(dir, '.complete'), mui.commit);
  }
  return dir;
}
