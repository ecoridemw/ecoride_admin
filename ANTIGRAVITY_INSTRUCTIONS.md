# ANTIGRAVITY INSTRUCTIONS & WORKING RULES

@AGENTS.md

> **CRITICAL: READ THESE RULES BEFORE EXECUTING ANY COMMAND OR EDITING ANY FILE.**
> These instructions are non-negotiable and apply to every coding session.

---

## 1. ABSOLUTE BAN ON DESTRUCTIVE GIT COMMANDS

* **NEVER run `git checkout -- <file>` or `git checkout <file>`.**
* **NEVER run `git restore <file>`.**
* **NEVER run `git reset --hard` or `git clean -fd`.**
* **NEVER discard or revert working tree changes using any git command.**

### Rationale & Context

The developer regularly works with extensive uncommitted changes and writes active features on top of existing work across multiple files.
Running `git checkout` or `git restore` on a file wipes out the developer's in-progress work. **Treat any destructive git command as strictly forbidden under all circumstances.**

### What to do if an edit introduces an error

* If an edit made by the agent needs to be adjusted or undone, **edit the file directly using file editing tools (`replace_file_content`)**.
* Never use git to revert a file.
* Always inspect what you are touching before editing, and touch **only** the precise lines requested.

---

## 2. DO NOT JUDGE OR REFACTOR USER CODE BASED ON ARBITRARY TESTS

* **Do not second-guess or "fix" user code because a test or linter flagged something unrelated.**
* The developer's uncommitted code may intentionally differ from standard patterns, be mid-implementation, or have temporary scaffolding.
* Do NOT refactor, revert, or modify code that was already present in the file simply because a test, linter, or type-checker threw an error or warning on it.
* Focus **only** on the specific, narrow task requested by the user. Do not treat linter or test failures on existing code as an invitation to rewrite or roll back user implementations.

---

## 3. STRICT EDIT BOUNDARIES

* Confine all changes strictly to the component, file, or block specified by the user.
* Do not touch shared primitives or core libraries (such as `data-page-primitives.tsx`, `form-controls.tsx`, etc.) unless explicitly instructed to do so.
* If a visual or styling issue can be solved in the parent or calling component, solve it there. Do not modify shared infrastructure.

---

## 4. VERIFY WITHOUT DISCARDING

* When running validation (`npm run build`, `npm run lint`, etc.), treat failures as diagnostic information only.
* Never use a validation failure as a justification to discard changes or check out files.

---

## 5. REUSE EXISTING DATA OBJECTS & ENDPOINTS — NO UNNECESSARY DUPLICATION

* **Always inspect and reuse existing data models, API endpoints, and React Query queries first.**
* Do not hallucinate or propose new backend methods or duplicate fields across unrelated DTOs when existing endpoints (e.g. wallet audits, user details, activity records) already provide the requested data.
* If a domain model or dedicated query already contains the information needed, consume it directly rather than inflating existing contracts or inventing redundant endpoints.
