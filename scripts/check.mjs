// `npm run check`: generate the agent catalogs, then run lint, typecheck,
// coverage and build at once. The catalogs come first because typecheck and
// tests import them and tsup bundles them; `--ignore-scripts` stops the build
// from regenerating them while the others read. Each script's output is printed
// whole when it exits, and the check fails if any of them fails.
import { spawn, spawnSync } from 'node:child_process';

if (spawnSync('npm', ['run', 'prebuild'], { stdio: 'inherit' }).status !== 0) process.exit(1);

const run = (script) =>
  new Promise((resolve) => {
    const started = Date.now();
    const child = spawn('npm', ['run', '--ignore-scripts', script], { stdio: ['ignore', 'pipe', 'pipe'] });
    const output = [];
    child.stdout.on('data', (chunk) => output.push(chunk));
    child.stderr.on('data', (chunk) => output.push(chunk));
    child.on('close', (code, signal) => {
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      process.stdout.write(`\n=== ${script}: ${code === 0 ? 'passed' : `failed (${signal ?? code})`} in ${seconds}s\n`);
      process.stdout.write(Buffer.concat(output));
      resolve(code === 0);
    });
  });

const results = await Promise.all(['lint', 'typecheck', 'test:coverage', 'build'].map(run));
process.exit(results.every(Boolean) ? 0 : 1);
