#!/usr/bin/env bash
# Pre-commit hook regression. Runs the installed hook in a disposable clone of
# a committed ref (default HEAD), so it is safe from a dirty checkout: the
# caller's index, worktree and stash are never touched. Needs `npm ci` first.
# Usage: scripts/precommit-regression.sh [ref]
set -euo pipefail

src=$(git rev-parse --show-toplevel)
ref=$(git rev-parse --verify "${1:-HEAD}^{commit}")
[ -x "$src/node_modules/.bin/tsc" ] || { echo "Run npm ci first." >&2; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT

git -c init.defaultBranch=main clone --quiet --no-checkout -- "$src" "$tmp/repo"
cd "$tmp/repo"
git checkout --quiet --detach "$ref"
ln -s "$src/node_modules" node_modules
echo /node_modules >>.git/info/exclude # .gitignore's node_modules/ skips symlinks
node_modules/.bin/husky >/dev/null
export PATH="$PWD/node_modules/.bin:$PATH"

commit() { git -c user.name=regression -c user.email=regression@example.invalid -c commit.gpgsign=false commit --quiet -m "$1"; }
state() { { git rev-parse HEAD; git ls-files --stage; git diff --binary; git status --porcelain=v1 -uall; git stash list; git ls-files -z --others --exclude-standard | xargs -0 -r sha1sum --; } | sha1sum; }
fail() { cat "$tmp/out" >&2 || true; echo "FAIL: $1" >&2; exit 1; }
tools_import="^import { registerCommandTools } from '.*tools\.js';$"
tools_stub="const registerCommandTools = (..._args: unknown[]): void => undefined;"

# Commit must succeed; prints the hook's wall time in milliseconds.
accept() {
  local start=$(date +%s%N)
  commit "$1" >"$tmp/out" 2>&1 || fail "$1 was rejected"
  echo "ok: $1 committed in $(( ($(date +%s%N) - start) / 1000000 )) ms"
}

# Commit must fail with $2 and leave HEAD, index, worktree and stash unchanged.
reject() {
  local before=$(state)
  ! commit "$1" >"$tmp/out" 2>&1 || fail "$1 was committed"
  grep -q -- "$2" "$tmp/out" || fail "$1 was rejected without '$2'"
  [ "$(state)" = "$before" ] || fail "$1 changed HEAD, index, worktree or stash"
  echo "ok: $1 rejected: $(grep -m1 -- "$2" "$tmp/out")"
}

worktree_typechecks() { tsc --noEmit >"$tmp/out" 2>&1 || fail "worktree should typecheck: $1"; }
reset() { git reset --quiet --hard && git clean --quiet -fd; }
snapshots() { find "${TMPDIR:-/tmp}" -maxdepth 1 -name 'peer-cli-index-*' | wc -l; }
snapshots_before=$(snapshots)

# Normal source commit (twice: cold then warm); an unstaged edit elsewhere survives.
for run in cold warm; do
  printf '// %s\n' "$run" >>src/index.ts
  git add src/index.ts
  echo '// unstaged' >>src/cli.ts
  accept "source edit ($run)"
  grep -q '^// unstaged$' src/cli.ts || fail 'unstaged edit was lost'
  reset
done

# Root config probes: staged formatting is fixed and restaged, lint errors block.
for file in tsup.config.ts vitest.config.ts; do
  sed -i 's/^export default/export   default/' "$file" && echo '// probe' >>"$file"
  git add "$file"
  accept "$file formatting fix"
  git show "HEAD:$file" | grep -q '^export default' || fail "$file formatting was not restaged"
  echo 'const unused = 1;' >>"$file"
  git add "$file"
  reject "$file lint error" "'unused' is assigned a value but never used"
  reset
done

# A double quote and a space reach eslint intact: the staged formatting fix lands
# in the commit, an unstaged edit to the same file stays out of it, lint blocks.
quoted='src/quote "q" x.ts'
printf 'export   const quoted = 1;\n' >"$quoted"
git add -- "$quoted"
echo '// unstaged' >>"$quoted"
accept 'quoted filename formatting fix'
[ "$(git show "HEAD:$quoted")" = 'export const quoted = 1;' ] || fail 'quoted filename formatting was not committed'
grep -q '^// unstaged$' "$quoted" || fail 'unstaged edit to quoted filename was lost'
git checkout --quiet -- "$quoted"
echo 'const unused = 1;' >>"$quoted"
git add -- "$quoted"
reject 'quoted filename lint error' "'unused' is assigned a value but never used"
reset

# Only the deletion is staged; unstaged importer edits mask it in the worktree.
git rm --quiet src/mcp/tools.ts
sed -i "s|$tools_import|$tools_stub|" src/mcp/server.ts tests/mcp.test.ts
worktree_typechecks 'masked deletion'
reject 'masked deletion of src/mcp/tools.ts' "Cannot find module './tools.js'"
reset

# Only the deletion is staged; the untracked copy satisfies the import locally.
git rm --quiet --cached src/mcp/tools.ts
worktree_typechecks 'untracked copy'
reject 'index-only deletion of src/mcp/tools.ts' "Cannot find module './tools.js'"
# Same with staged and unstaged edits, so lint-staged stashes; nothing is lost.
echo '// staged' >>src/index.ts
git add src/index.ts
echo '// unstaged' >>src/index.ts
echo '// unstaged' >>src/cli.ts
reject 'mixed commit with index-only deletion' "Cannot find module './tools.js'"
reset

# A module that is only ever imported with `import type`.
git rm --quiet src/output/types.ts
reject 'deletion of type-only import src/output/types.ts' "Cannot find module './types.js'"
reset

# Only an imported JSON module is deleted.
git rm --quiet agents/runtime-manifest.json
reject 'deletion of imported agents/runtime-manifest.json' "Cannot find module '../agents/runtime-manifest.json'"
reset

# Awkward filenames and multiple deletions.
odd="src/odd name \$(x) 'q'.ts"
echo 'export const odd = 1;' >"$odd"
git add -- "$odd"
accept 'add awkward filename'
git rm --quiet -- "$odd" src/mcp/tools.ts
reject 'multiple deletions including src/mcp/tools.ts' "Cannot find module './tools.js'"
reset
git rm --quiet -- "$odd" scripts/generate-catalogs.ts
accept 'multiple unimported deletions'
[ "$(snapshots)" = "$snapshots_before" ] || fail 'index snapshot left behind'

# CI runs `npm run typecheck` on a clean checkout, which sees the same breakage.
for file in src/mcp/tools.ts src/output/types.ts agents/runtime-manifest.json; do
  git rm --quiet "$file"
  npm run --silent typecheck >"$tmp/out" 2>&1 && fail "CI typecheck passed without $file"
  echo "ok: CI typecheck fails without $file: $(grep -m1 'TS2307' "$tmp/out")"
  reset
done
echo 'PASS'
