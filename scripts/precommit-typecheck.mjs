// Pre-commit typecheck, run after lint-staged has restaged its fixes. It checks
// a private snapshot of the Git index, so staged deletions (which lint-staged
// never sees), unstaged edits and untracked files cannot mask a missing import.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// .json covers tsconfig.json, package.json and JSON modules imported by TypeScript.
const typeInputs = /\.([cm]?tsx?|json)$/;

const git = (...args) => {
  const result = spawnSync('git', args, { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`git ${args[0]} failed: ${result.stderr}`);
  return result.stdout;
};

const staged = git('diff', '--cached', '--name-only', '--no-renames', '-z').split('\0');
if (!staged.some((file) => typeInputs.test(file))) process.exit(0);

const root = git('rev-parse', '--show-toplevel').trim();
const snapshot = mkdtempSync(path.join(tmpdir(), 'peer-cli-index-'));
const cleanup = () => rmSync(snapshot, { recursive: true, force: true });
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    cleanup();
    process.exit(1);
  });
}

let status = 1;
try {
  // Honours GIT_INDEX_FILE, so `git commit <paths>` checks the index it commits.
  git('checkout-index', '--all', `--prefix=${snapshot}${path.sep}`);
  symlinkSync(path.join(root, 'node_modules'), path.join(snapshot, 'node_modules'), 'dir');
  // Whole project, never file arguments (which would bypass tsconfig.json). The
  // build info lives in the linked node_modules, so it stays warm across snapshots.
  const tsc = spawnSync(
    path.join(root, 'node_modules', '.bin', 'tsc'),
    ['--noEmit', '--incremental', '--tsBuildInfoFile', 'node_modules/.cache/peer-cli/precommit.tsbuildinfo'],
    { cwd: snapshot, stdio: 'inherit' },
  );
  status = tsc.status ?? 1;
} finally {
  cleanup();
}
if (status !== 0) console.error('Typecheck of the staged index failed.');
process.exit(status);
