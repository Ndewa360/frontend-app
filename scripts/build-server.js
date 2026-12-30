/**
 * Compile le rendu serveur (SSR) en limitant la mémoire.
 *
 * Avec les réglages par défaut, cette étape dépassait la mémoire de Vercel
 * (« exited with 137 »). Un seul processus de travail : pic mesuré à 2,9 Go au
 * lieu de 4,8 Go, pour un résultat identique et environ 30 % de temps en plus.
 *
 * Usage : npm run build:server
 */
const { spawnSync } = require('child_process');

const { status } = spawnSync(process.execPath, [
  '--max-old-space-size=4096',
  require.resolve('@angular/cli/bin/ng.js'),
  'run', 'app:server:production', ...process.argv.slice(2),
], {
  stdio: 'inherit',
  // NODE_OPTIONS vidé : un réglage du projet Vercel ne doit pas relever la limite.
  env: { ...process.env, NODE_OPTIONS: '', NG_BUILD_MAX_WORKERS: '1', NG_BUILD_PARALLEL_TS: '0' },
});
process.exit(status ?? 1);
