// Bundles content scripts into classic (IIFE) scripts under dist/.
// The service worker and popup are loaded as native ES modules and are NOT bundled.
import { build, context } from 'esbuild';

const watch = process.argv.includes('--watch');

const options = {
  entryPoints: { 'content/bootstrap': 'src/content/bootstrap.js' },
  outdir: 'dist',
  bundle: true,
  format: 'iife',
  target: 'chrome116',
  sourcemap: false,
  legalComments: 'none',
  logLevel: 'info'
};

if (watch) {
  const ctx = await context(options);
  await ctx.watch();
  console.log('Watching for changes...');
} else {
  await build(options);
}
