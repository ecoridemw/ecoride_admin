# Handoff: message drafts and admin Live Chat goal

Written 25-11-2026 at about 09:30 UTC by the Claude orchestrator, for **Antigravity Gemini Neon 4 (orchestrator)**, which takes over from here. The owner is on standby for questions.

## 0. Before anything: load the same setup
Read and follow these skills from `~/.claude/skills/<name>/SKILL.md`, in this order:
1. `chief-of-staff`: you are the DRI. Do all work through subagents, keep your own context lean, and talk to agents through context pointers (files, issues, commits).
2. `issue-and-pr-based-development`: one issue, one branch, one PR with `Closes #N`. Use stacks (`gh stack`) for dependent layers, keep board statuses current, and post a closing evidence comment.
3. `planning-and-task-breakdown`: the plan lives in `tasks/admin-messaging-chat/plan.md`; update it in place.
4. `caveman`: terse voice in chat. Plain prose for anything persisted: issues, PRs, commits, docs.
5. Reviewer: `~/.claude/plugins/**/cavecrew-reviewer*` (the "terse reviewer"). Output is one line per finding, `path:line: severity: problem. fix.`, ending with `VERDICT <PR>: MERGE|BLOCK`. Read-only.
6. `create-commit-notes-markdown` and `version-bump`: for the version bump at the end of the window.

**Subagents:** **Gemini Hydrogen 4 High** for everything: implementers, reviewers, fixers and investigators (owner instruction). Never Fable. Up to 6 in parallel, each in its own git worktree. Every brief points at `tasks/admin-messaging-chat/briefs/common.md` and the issue, and tells the agent to use the caveman voice. Implementers run with full shell access (the owner approved `--yolo`-style permissions, in dedicated worktrees only). The orchestrator always reviews the diff and reruns the gates itself.

## 1. Rules (mandatory; full text in the files)
- Workspace `/Users/kabwe/Development/ecoride_project/AGENTS.md` and each repo's `AGENTS.md`.
  - No destructive git (`checkout --`, `restore`, `reset --hard`, `clean`).
  - Never touch someone else's uncommitted work.
  - No AI footers and no `Co-Authored-By` trailers in commits, PRs or comments.
- Admin: never run `npm run lint`. Gates are `npm test -- <files>` and `npm run build`.
- Worker: `npm test` and `npx tsc --noEmit` in `workers/live-chat`.
- API: `dotnet test --filter "FullyQualifiedName~<Class>"`, filtered by class name, never by file name. Run under the shared lock `/tmp/ecoride-tests.lock` (snippet in `briefs/common.md`). Never run two dotnet test runs at once.
- Browser checks: `npm run dev -- --port 3030 --strictPort`, then a `scripts/*.mjs` Puppeteer script with `ECORIDE_QA_URL=http://127.0.0.1:3030`. These scripts intercept the API. Don't use `visual-qa.mjs`, which needs a real login.
- UI follows `ecoride_admin/AGENTS.md` "Core product layout rules": no rounded cards, shared components, `PageHeader`, `DD-MM-YYYY`.
- Owner memory files (read them): `/Users/kabwe/.claude/projects/-Users-kabwe-Development-ecoride-project/memory/MEMORY.md`, especially:
  - `agentic-merge-window.md`
  - `post-reviews-on-prs.md`
  - `subagent-model-opus.md`. Its model line is now superseded by Hydrogen 4 High.
  - `api-version-bumps.md`
  - `ecoride-test-partial-classes.md`
  - `bundle-user-edits-in-commits.md`

## 2. Merge authority and gate (owner-granted, 25-11-2026 only)
- **Until 14:00 UTC** you may merge goal PRs yourself, with merge commits only:
  - single-layer PRs: `gh pr merge <n> --merge`;
  - real stacks: `gh stack merge <stack#> --yes --merge`.
- **Gate, all three required:**
  1. An independent reviewer returns `VERDICT: MERGE`. Fix-worthy risks are fixed first on the owning branch, never in a higher layer.
  2. **The review is posted as a PR comment** from the owner's gh account. It lists every finding with its outcome (fixed in <sha>, filed as #N, accepted) and the checks that ran. Post a follow-up comment when fixes land.
  3. Targeted tests and build pass on the commit being merged. **Owner rule ("skip reruns"): don't rerun an agent's tests if it reported the exact command and results on that commit and the rebase was clean.** Rerun only when the rebase changed something or the evidence is vague. Say so in the PR comment.
- After merging:
  - post a closing evidence comment on the issue;
  - run `python3 tracker/board.py Done <KEY>`;
  - append a row to `tracker/merged.md`;
  - remove the worktree and delete the local branch.
- **At 14:00 UTC:** stop merging feature PRs, then:
  1. Fast-forward both local `main` checkouts. In the admin main checkout, `tasks/admin-messaging-chat/` is an untracked working copy that is now also in git. Move it to a scratch dir, fast-forward, then copy the newer tracker files back and commit them in the bump PR.
  2. Bump versions at one build per PR merged into `main` since the last version. Follow each repo's `AGENTS.md`. Admin starts from **1.04.087**; for example, 6 PRs gives 1.04.093. Write one `.commits/<version>.md` mini note per PR, in merge order, with `create-commit-notes-markdown`. Use one bump PR per repo.
  3. **The owner authorized merging the two bump PRs yourself.** Then fast-forward the local mains again.
  4. Report to the owner.
- Owner merges again after that.

## 3. Pointers (source of truth)
| What | Where |
|---|---|
| Plan and task index | `tasks/admin-messaging-chat/plan.md` |
| Owner decisions | `tasks/admin-messaging-chat/decisions.md` |
| Research | `tasks/admin-messaging-chat/research/*.md` (`sidebar-counters.md` is the newest) |
| Agent brief | `tasks/admin-messaging-chat/briefs/common.md` |
| Board helper | `tasks/admin-messaging-chat/tracker/board.py "<Status>" KEY…`, with keys in `tracker/state.json` |
| Merged ledger | `tasks/admin-messaging-chat/tracker/merged.md` |
| Stack rebase bases | `tasks/admin-messaging-chat/tracker/rebase-notes.md` |
| Board | GitHub project 1, owner `ecoridemw` (Status, Size) |

Paths are relative to `/Users/kabwe/Development/ecoride_project/ecoride_admin/`, the main checkout. The latest copies of these files are there, untracked.

## 4. State at handoff
**Merged (22):** (+ ecoride #308, #310, admin #328, #332)
- ecoride #296, #297, #299, #301, #304, #305
- ecoride_admin #313, #315, #317, #318, #319, #320, #321, #322, #324, #325, #326, #327

All their issues are closed with evidence; see `merged.md`.

**In flight.** Each line gives the PR or issue, then the worktree under `/Users/kabwe/Development/ecoride_project/`, then the state:
- ~~admin #328~~ **MERGED** 8a34424; follow-up admin#330 (drop push on session expiry, P3). Old entry: (C7, browser push, closes #312). Worktree `ecoride_admin-livechat-browserpush`. Review verdict **BLOCK**, and the review is posted on the PR. The fixer was working on:
  - (1) logout unsubscribes push;
  - (2) the re-sync compares VAPID keys;
  - (3) an `InlineNotice` for unsupported or denied, per the acceptance criteria;
  - (4) `sw.js` prefers a `/live-chat` tab, otherwise `openWindow`.
  
  Check `git log origin/main..HEAD` in the worktree. If those fixes are missing or incomplete, brief a new fixer from the PR review comment. Then rerun the gates, post a follow-up comment and merge.
- ~~ecoride #305~~ **MERGED** 6b7fd8d; follow-up ecoride#309 (consumer-login race, P3). Old entry: (closes #302, owner decision (a): deactivation revokes all sessions). Worktree `ecoride-deactivate-sessions`. Review verdict MERGE, posted. A fixer was adding:
  - (1) an `ExecuteDelete` of the user's sessions after `SaveChanges` and before commit, which closes the login race;
  - (2) a Postgres/Testcontainers test, skipped honestly if Docker is down.
  
  Verify, rerun `DeactivationRevokesSessionsHttpTests` and `AdminDriverRegistrationContractHttpTests` under the lock, comment, merge.
- ~~ecoride #306~~ **MERGED** via #310 (4d14616); perf follow-up ecoride#311. Old entry: PR **ecoride#310** was open (`ecoride-message-counters`, 22/22 plus 1 Postgres). A reviewer was running; post its review, fix if needed, merge.
- ~~ecoride #307~~ **MERGED** via ecoride#308 (46c293a). Response `{ exhausted: int, providers: string[] }`, AdminTier.
- ~~admin #329~~ **MERGED** via #332 (47fbe3b). Old entry: an implementer was running in `ecoride_admin-sidebar-counters` (branch `bugfix/251126sidebarcounters`), built against the #310 contract. ecoride#310 is merged, so #329 can merge after its review.

**Owner decisions made today, beyond `decisions.md`:**
- Delete applies to every draft kind, with its own button and scoping.
- Live Chat is for admin and super_admin only.
- Compose stays on Marketing Messages only.
- Bump PRs are merged by the orchestrator.
- Marketing badge shows the sent-campaigns total.
- External Balances badge shows exhausted rows: Resend `remaining==0`, Africa's Talking `amount<=0`, never Google Maps.
- #302 uses option (a).

## 5. After the code (owner present)
- **End-to-end checkpoint:** `wrangler dev` with local D1, `VITE_LIVE_CHAT_URL` pointing at it, and two admin sessions. Check live messages, push in a background tab, and the screenshots against the owner's reference images.
- **P1 provisioning** (board draft item). The owner runs `npx wrangler login`. Then, **after approval of each step**:
  1. create the D1 database and put its id in `workers/live-chat/wrangler.jsonc`;
  2. apply migrations 0001 and 0002 with `--remote`;
  3. set the Worker secrets: `LIVE_CHAT_JWT_SECRET` (equal to the API's `LIVE_CHAT_TOKEN_SIGNING_KEY`, generated with `openssl rand -base64 32`, never the API's `Jwt:Secret`), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (from `node workers/live-chat/scripts/generate-vapid-keys.mjs`), `VAPID_SUBJECT` (`mailto:` or `https://`) and `ALLOWED_ORIGIN`;
  4. deploy;
  5. set `VITE_LIVE_CHAT_URL` in Vercel, and `LIVE_CHAT_TOKEN_SIGNING_KEY` in the API.
  
  The runbook is `workers/live-chat/README.md`.
- Open P3 follow-ups (no PRs yet): admin #314 (page tours), #330 (drop push on session expiry), #331 (test-message-selectors expects Drafts); ecoride #309 (consumer-login race), #311 (inbox indexes and shell-summary cost). All goal PRs are merged; nothing feature-side is open.

## 6. Process notes learned today
- Reviewers found real defects in about 80% of PRs. Never skip the review.
- Gemini-authored PRs needed the most fixes. Review them skeptically.
- After a lower stack layer merges with extra fix commits, rebase the upper layer with `git rebase --onto origin/main <old-lower-tip>`. The old tips are in `rebase-notes.md`.
- A one-layer `gh stack` isn't a stack on GitHub; use `gh pr merge`. "Base branch was modified" means retry after about 10 s.
- Admin Vercel checks fail because of the Hobby plan, not the code. The API has no CI.
