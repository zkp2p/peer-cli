// Staged-only pre-commit lint. lint-staged hides unstaged hunks while this runs
// and re-adds files that eslint --fix rewrites. eslint.staged.config.mjs adds
// ESLint core formatting rules to the normal lint rules. The hook then runs
// scripts/precommit-typecheck.mjs against the index, which also covers
// deletions. Not --hide-unstaged: lint-staged 17.6.3 then deletes the untracked
// copy kept by `git rm --cached`.
// A static command: lint-staged appends each staged path as its own argument, so
// quotes and spaces in filenames are never parsed as part of the command.
export default {
  '{{src,tests,scripts}/**/*,{tsup,vitest}.config}.ts':
    'eslint --config eslint.staged.config.mjs --fix --max-warnings 0 --no-warn-ignored',
};
