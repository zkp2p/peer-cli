import path from 'node:path';

// Staged-only pre-commit gate. lint-staged hides unstaged hunks while these run
// and re-adds files that eslint --fix rewrites. eslint.staged.config.mjs adds
// ESLint core formatting rules to the normal lint rules. Commands run in order,
// so the typecheck sees the fixed files.
const root = process.cwd();
const lintable = /^(src|tests|scripts)\/.+\.ts$/;
const typeInputs = /(\.ts|^tsconfig\.json|^package\.json)$/;

export default (stagedFiles) => {
  const files = stagedFiles.map((file) => path.relative(root, file).split(path.sep).join('/'));
  const lintFiles = files.filter((file) => lintable.test(file));
  const commands = [];
  if (lintFiles.length > 0) {
    commands.push(`eslint --config eslint.staged.config.mjs --fix --max-warnings 0 --no-warn-ignored ${lintFiles.map((file) => JSON.stringify(file)).join(' ')}`);
  }
  // Whole-project incremental typecheck; tsc never receives file arguments,
  // which would bypass tsconfig.json.
  if (files.some((file) => typeInputs.test(file))) {
    commands.push('tsc --noEmit --incremental --tsBuildInfoFile node_modules/.cache/peer-cli/precommit.tsbuildinfo');
  }
  return commands;
};
