import path from 'node:path';

// Staged-only pre-commit lint. lint-staged hides unstaged hunks while this runs
// and re-adds files that eslint --fix rewrites. eslint.staged.config.mjs adds
// ESLint core formatting rules to the normal lint rules. The hook then runs
// scripts/precommit-typecheck.mjs against the index, which also covers
// deletions. Not --hide-unstaged: lint-staged 17.6.3 then deletes the untracked
// copy kept by `git rm --cached`.
const root = process.cwd();
const lintable = /^((src|tests|scripts)\/.+\.ts|(tsup|vitest)\.config\.ts)$/;

export default (stagedFiles) => {
  const files = stagedFiles.map((file) => path.relative(root, file).split(path.sep).join('/'));
  const lintFiles = files.filter((file) => lintable.test(file));
  if (lintFiles.length === 0) return [];
  return [`eslint --config eslint.staged.config.mjs --fix --max-warnings 0 --no-warn-ignored ${lintFiles.map((file) => JSON.stringify(file)).join(' ')}`];
};
