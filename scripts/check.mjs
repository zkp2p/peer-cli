// `npm run check`: run lint, typecheck, coverage and tsup at once against the
// checked-in files, then regenerate the agent catalogs as `npm run build` does.
// Tests read the committed catalogs, so a stale one fails before generation can
// rewrite it; src never imports them, so tsup does not depend on that order.
// Children start through this Node binary and npm's own CLI entry, which also
// works on Windows. Each script's output prints whole when it exits. The check
// fails if any script fails, and exits with the signal's status if cancelled.
import { spawn } from 'node:child_process';
import { constants } from 'node:os';

const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('Run this through `npm run check`.');

const children = new Set();
let cancelled;
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    cancelled = signal;
    for (const child of children) child.kill(signal);
  });
}

const run = (script) =>
  new Promise((resolve) => {
    const started = Date.now();
    // --ignore-scripts skips pre/post hooks, so `build` is tsup alone.
    const child = spawn(process.execPath, [npmCli, 'run', '--ignore-scripts', script], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.add(child);
    const output = [];
    child.stdout.on('data', (chunk) => output.push(chunk));
    child.stderr.on('data', (chunk) => output.push(chunk));
    child.on('close', (code, signal) => {
      children.delete(child);
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      process.stdout.write(`\n=== ${script}: ${code === 0 ? 'passed' : `failed (${signal ?? code})`} in ${seconds}s\n`);
      process.stdout.write(Buffer.concat(output));
      resolve(code === 0);
    });
  });

const passed = (await Promise.all(['lint', 'typecheck', 'test:coverage', 'build'].map(run))).every(Boolean);
const generated = passed && !cancelled && (await run('prebuild'));
// Set, never process.exit(): pending writes to a piped stdout must drain first.
process.exitCode = cancelled ? 128 + constants.signals[cancelled] : generated ? 0 : 1;
