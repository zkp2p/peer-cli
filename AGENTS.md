# AGENTS.md

## Scope
These instructions apply to the `peer-cli` repo.

## Working Rules
- Treat `src/commands/registry.ts`, `src/mcp/cash.ts`, and `src/output/errors.ts` as runtime sources of truth. The files under `agents/` are their generated agent contracts.
- `src/mcp/cash.ts` runs every Peer Cash tool on `@zkp2p/sdk` `peer.sell`, including Relay source routing. `peer_cash_prepare_access_policy` is kept for existing agents and answers that no access policy is needed (the merchant group it configured was retired in SDK 0.15).
- Do not hand-edit generated catalog files. Rebuild after changing command metadata.
- Prefer dry-run previews for write paths. Use the single `--yes` execution flag only when immediate broadcast is intended.
- Keep `peer mcp --profile read-only` as the default. The `cash` profile may prepare unsigned transactions but must never accept signer material, sign, or broadcast. Use `full` only for the complete operator surface.
- Keep `package.json`, `mcp.json`, `plugin.json`, `server.json`, and packaged skill versions aligned for a release.
- Do not log or print private keys, API keys, tokens, cookies, or other credential values. Persistent runtime files stay owner-only.
- Keep tests hermetic unless a test is explicitly marked E2E.
- `agents.peer.xyz` source lives in `zkp2p-clients/clients/agents`; this repo owns the executable runtime and generated contracts it documents.

## Gates
- The `Required` CI check must be green before merge; a failed or cancelled CI job blocks merge. Trust CI over local state for what is on a branch.
- The pre-commit hook (husky + lint-staged, installed by `npm ci`) runs `eslint --fix` with zero warnings on staged files, using `eslint.staged.config.mjs` (lint rules plus ESLint core formatting rules), restages fixes, then, when TypeScript inputs are staged (deletions included), runs an incremental `tsc --noEmit` against a temporary snapshot of the index (`scripts/precommit-typecheck.mjs`; regression: `scripts/precommit-regression.sh`). Never bypass it with `--no-verify`.
- An untracked file can still satisfy a local import, but `Required` checks a clean checkout, so commit or remove every file your imports need.
- Prefer lint and type checks over tests. Add unit tests only for real logic, not for assertions that a mock was called.

## Validation
- Run `npm run check`.
- Run `npm run test:e2e` when you change networked flows or checkout behavior.
- Validate `skills/peer-cash` with the installed skill validator after skill edits.
