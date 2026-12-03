// `npm run check`: run lint, typecheck, coverage, tsup and the catalog drift
// check at once against the checked-in files. It writes no catalogs; a
// committed catalog that differs by a byte from `npm run build` output fails.
// Children start through this Node binary and npm's own CLI entry, which also
// works on Windows. Each script's output prints whole when it exits. The check
// fails if any script fails, and exits with the signal's status if cancelled.
import { spawn } from 'node:child_process';
import { constants } from 'node:os';

const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('Run this through `npm run check`.');

// On POSIX each script leads its own process group, so a signal to this
// process alone still reaches every tool and worker under npm. Windows has no
// process groups; Ctrl+C there already reaches every process on the console.
const groups = process.platform !== 'win32';
const children = new Set();
const signalScripts = (signal) => {
  for (const child of children) {
    if (!groups) child.kill(signal);
    else {
      try {
        process.kill(-child.pid, signal);
      } catch (error) {
        // The group already exited and its 'close' is still queued.
        if (error.code !== 'ESRCH') throw error;
      }
    }
  }
};
let cancelled;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.once(signal, () => {
    cancelled = signal;
    signalScripts(signal);
  });
}
// Ctrl+Z stops only the terminal's foreground group, which the scripts left:
// stop them with this process, and continue them when the shell resumes it.
if (groups) {
  process.on('SIGTSTP', () => {
    signalScripts('SIGSTOP');
    process.kill(process.pid, 'SIGSTOP');
  });
  process.on('SIGCONT', () => signalScripts('SIGCONT'));
}

const run = (script) =>
  new Promise((resolve) => {
    const started = Date.now();
    // --ignore-scripts skips pre/post hooks, so `build` is tsup alone.
    const child = spawn(process.execPath, [npmCli, 'run', '--ignore-scripts', script], {
      detached: groups,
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

const passed = (await Promise.all(['lint', 'typecheck', 'test:coverage', 'build', 'catalogs:check'].map(run))).every(Boolean);
// Set, never process.exit(): pending writes to a piped stdout must drain first.
process.exitCode = cancelled ? 128 + constants.signals[cancelled] : passed ? 0 : 1;
