# Common brief: every implementation agent on this goal

Your task brief is the GitHub issue you were given. Read it with `gh issue view <n> -R ecoridemw/<repo>`. Context:
- The plan, decisions and research are in `/Users/kabwe/Development/ecoride_project/ecoride_admin/tasks/admin-messaging-chat/`: `plan.md`, `decisions.md` and `research/*.md`.
- Rules: the workspace `/Users/kabwe/Development/ecoride_project/AGENTS.md`, plus the AGENTS.md of the repository you edit. Admin agents also read `ANTIGRAVITY_INSTRUCTIONS.md`.

## Worktree and git
- Work only in the worktree and branch you were given. Never touch the main checkouts at `/Users/kabwe/Development/ecoride_project/ecoride` and `/ecoride_admin`.
- Destructive git commands are banned: `checkout --`, `restore`, `reset --hard`, `clean`. Commit locally only. Never push, open PRs, edit issues or labels, or change the board.
- Commit messages are concise and imperative. End each message with `Refs #<issue>` (cross-repo: `Refs ecoridemw/<repo>#<n>`). No AI or tool footers and no Co-Authored-By trailers.

## Validation: targeted only
- Admin: `npm run build`. Never run `npm run lint` or ESLint. Once C0 lands, run `npm test -- <file>` for the files you touched.
- Worker: `npm test` and `npx tsc --noEmit` inside `workers/live-chat/`.
- API (.NET 10): `dotnet test --filter "FullyQualifiedName~<TestClass>"`. Filter by class name, not file name; see `/Users/kabwe/.claude/projects/-Users-kabwe-Development-ecoride-project/memory/ecoride-test-partial-classes.md`. Read `ecoride/services/api.Tests/README.md` first. Heavy runs go under the shared lock:
  `lock=/tmp/ecoride-tests.lock; until mkdir "$lock" 2>/dev/null; do sleep 15; done; trap 'rm -rf "$lock"' EXIT; echo $$ > "$lock/pid"`
- A timeout under contention is not a failure. Rerun it alone before you report it.

## UI work
- Follow `ecoride_admin/AGENTS.md`, "Core product layout rules": no rounded cards, dividers instead, `PageHeader` and shared primitives, and DD-MM-YYYY dates.
- Reuse the components named in `research/auth-deploy-ui.md`. Read two comparable pages before you write UI.
- For screenshots, use `scripts/visual-qa.mjs` against `npm run dev` (port 3030).

## Report: reply with exactly this, terse
```
ISSUE: <repo>#<n>   BRANCH: <branch>   COMMITS: <sha range>
DONE: <acceptance criteria met, one line each>
NOT DONE / DEVIATIONS: <or none>
VALIDATION: <command> -> <pass/fail, counts>   (list reruns/flakes)
FOLLOW-UPS: <defects found elsewhere, cross-repo impact, or none>
```
