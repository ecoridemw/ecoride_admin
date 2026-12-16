# AGENTS.md

## CRITICAL: NON-NEGOTIABLE WORKFLOW RULES

> **ALWAYS READ `ANTIGRAVITY_INSTRUCTIONS.md` BEFORE STARTING ANY WORK.**
>
> 1. **NEVER USE `git checkout`, `git restore`, `git reset`, OR ANY DESTRUCTIVE GIT COMMANDS TO FIX ERRORS.**
>    The developer works with active uncommitted changes across multiple files. Running `git checkout` or `git restore` destroys in-progress work. If an agent-introduced edit needs adjustment, edit the file directly with file editing tools—never touch git.
> 2. **DO NOT JUDGE OR REFACTOR THE DEVELOPER'S CODE BASED ON TESTS OR LINTERS.**
>    Do not second-guess, modify, or roll back working user code simply because a test, linter, or type-checker flagged something on in-progress code. Focus exclusively on the exact task requested.
> 3. **STRICT EDIT BOUNDARIES:**
>    Confine edits only to the specific file and block requested. Do not touch shared components or primitives unless explicitly directed.
> 4. **REUSE EXISTING DATA OBJECTS & ENDPOINTS — NO DUPLICATION OR HALLUCINATED CONTRACTS:**
>    Always inspect and use existing data objects, queries, and backend endpoints before proposing or introducing new backend contracts or frontend state. If the required domain data (such as wallet balances, audit records, or entity states) already exists in a dedicated API endpoint or query (e.g. `getAdminWalletAudit`), query or consume that existing data source directly. Never hallucinate, duplicate, or append redundant fields onto unrelated DTOs or backend responses when the data is already available elsewhere in the architecture.

## Our project voice

Write in the first person plural. Use “we”, “us” and “our” for our work and decisions. Never refer to us as “the owner” or “the product owner”. Apply this voice in chat, progress updates, plans, issues, commits, pull requests, reviews, comments, documentation and release notes.

Keep direct quotes, code identifiers and technical role names accurate. Only say we approved, completed or verified something when that is true.

## Purpose and precedence

These instructions apply to every coding agent working in `ecoride_admin`, the privileged Ecoride Vite/React/TypeScript administration portal.

Do not begin implementation immediately.

First inspect at least two comparable files or features already present in the repository. Use them as the primary reference for file structure, naming, TypeScript syntax, dependency boundaries, component composition, styling, testing, query/state handling, and errors.

Repository conventions take precedence over generic React conventions unless they introduce a correctness, security, or maintainability problem. When deviating from an existing pattern, explain the reason.

## Admin release versioning

- Admin versions follow the Ecoride API scheme: `<major>.<minor>.<build>` with one, two and three digits, zero-padded. Validate with `^[0-9]\.[0-9]{2}\.[0-9]{3}$`. No prefixes and no prerelease or build suffixes.
- Migration point: the last four-digit release is `1.0.4.7`; the next build, which would have been `1.0.4.8`, is `1.04.008`. The old `<breaking>.<major>.<minor>.<build>` scheme (`^[0-9]\.[0-9]\.[0-9]\.[0-9]$`) ends there. Do not create new four-component versions.
- The first version under this scheme is `1.04.008`. Increment the build for every build attempt: `1.04.008` → `1.04.009`. The build runs from `000` to `099` and rolls over into the minor at 100: `1.04.099` → `1.05.000`. A major bump resets both: `1.99.099` → `2.00.000`. Do not wrap `9.99.099`; request a new versioning policy at that limit.
- Historical versions and tags such as `1.0.0.54` and `1.0.4.7` remain unchanged. Do not rename old notes or tags, or reinterpret their digits.
- This is the admin product release scheme, not npm's three-component package version in `package.json`.

### Build numbering under issue-and-PR development

These rules apply when work runs through issues and pull requests (the issue-and-pr-based-development principles).

- **One build per pull request:** every pull request merged into `main` is one build. Pull requests into other branches don't count, for example "Merge main into corporate". Documentation-only and comments-only pull requests count.
- **The next version** is the last versioned build plus the number of pull requests merged into `main` since it.
  - Example: `1.04.015` plus 54 merged pull requests is `1.04.069`.
  - The rollover rule above still applies: build `099` rolls into the next minor.
- **Notes:**
  - Each merged pull request has its own `.commits/<version>.md` mini note. Write it in the pull request when you can.
  - When bumping a batch, give each merged pull request without a note the next free numbers, in merge order (`mergedAt`).
  - Never renumber, rename or delete an existing note, even if its number doesn't follow merge order.
- **The bump:** do it in one pull request when asked. Update every version reference in the bump commit: `ADMIN_APP_VERSION` in `src/utils/app-release.ts`, `version` in `package.json`, both root `version` fields in `package-lock.json`, and the README version badge and its link. The note range and any tag we request form the record. A pull request that only bumps the version, adds notes or changes versioning documentation is not itself a build.
- **To find the count:** list merge commits with `git log --merges --first-parent <last-version-commit>..origin/main`. Cross-check them against `gh pr list --state merged`, keeping only pull requests whose base is `main`.

### Commit notes

- Every build attempt gets a note at `.commits/<version>.md`, written with the `create-commit-notes-markdown` skill. The API repository's `.commits/` notes are the reference for structure.
- Builds do not have to be committed one by one. Several build attempts may land together in one commit once the work succeeds, so a final commit may jump from a low build number to a higher one. Keep the note for each build in that range.
- Major and minor versions (`2.00.000`, `1.05.000`) get full notes: source baseline, version progression, changes, compatibility, validation actually run, rollout.
- Build versions (`1.04.009`) get mini notes: date and status, baseline and scope, changes, acceptance evidence, rollout. Keep each section to a few lines and link issues, pull requests and CI runs instead of restating them.
- Tags only for build versions. Create a GitHub Release only for a major or minor version.
- Creating notes does not authorize changing runtime or package version metadata, committing, tagging, pushing, or publishing. Perform those actions only when explicitly requested.

## Discover the repository before editing

Before making changes:

1. Read `README.md`, this file, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `system-config-readme.md`, deployment documentation, and relevant private documentation.
2. Locate and read design sources, especially `private/docs/ideas/design_system.md`, `design_system_v2.md`, theme/CSS/Tailwind files, shared component primitives, typography, spacing, palette, icon, and layout conventions. Search for `design.md`/`design_system.md` additions.
3. Inspect at least two comparable pages, components, hooks, contexts, query helpers, API methods, or types.
4. Identify routing, authentication context, SignalR context, React Query/server-state, local-state, naming, validation, error, and access-control patterns.
5. Search for reusable components, API methods, types, hooks, formatters, access utilities, selectors, and layout primitives before creating new ones. Check whether domain data needed for a feature already exists in an established API client, query, or data model (e.g. wallet audits, user profiles, trip summaries) rather than duplicating data or expanding existing backend contracts unnecessarily.
6. Inspect function and method syntax, filenames, interfaces/types and implementations, component structure, styling, separation of concerns, and architectural patterns.
7. Do not introduce a new architecture, router, state/query library, component system, styling system, or HTTP client when an established equivalent exists.

The intended dependency direction is:

`pages/components -> hooks, contexts and React Query/application state -> api/utilities -> backend`

Presentation components must not directly implement persistence, privileged infrastructure logic, or authorization policy. Keep API access centralized in the established API layer and reuse access-control utilities.

## Scope control

Keep changes limited to the requested task.

Do not:

- Refactor unrelated code, reformat entire files, or rename public exports/routes/contracts without approval.
- Upgrade dependencies or runtime/framework constraints unless required.
- Replace React Query, Axios, React Router, MUI/Emotion, Tailwind, or the established CSS approach without justification.
- Change backend schemas, deployment infrastructure, authentication, role definitions, payment flows, or administrative authorization unless explicitly required.
- Touch private design assets, historical materials, generated output, `.env` files, or unrelated configuration.
- Modify audit-sensitive behaviour as an incidental cleanup.

## React, state, and implementation rules

- Preserve the existing React Router application structure.
- Use React Query for remote/server state where comparable features do. Do not duplicate the same server state across contexts and local stores.
- Use existing auth and SignalR contexts for identity and real-time updates; clean up listeners/subscriptions when components unmount. Live Chat is the one approved exception for real-time transport; see "Live Chat".
- Do not use `useEffect` for values derivable during rendering. Clean up timers, observers, event listeners, and subscriptions.
- Use stable domain keys for list rendering.
- Follow existing form, input formatting, validation, loading, empty, and error-state conventions.
- Keep components focused and reuse shared data-page primitives, responsive surfaces, status pills, selectors, layout, and action-menu components.
- Reuse existing data objects and query hooks whenever possible. If an existing React Query key or API endpoint already provides the necessary domain information, consume it directly rather than asking to extend an unrelated response model or duplicating state across components.
- UI code must not call storage/database facilities directly. API calls belong in the established API/query boundary.
- Do not create an interface for every component or service. Add abstractions when they support a real dependency boundary, testing, multiple implementations, or an established pattern.

## TypeScript rules

Keep the repository's strictness settings intact.

- Avoid `any`, unsafe assertions, unchecked nullable values, unjustified non-null assertions, and duplicated API response types.
- Reuse central types from `src/types.ts` and comparable feature types.
- Prefer typed DTOs, discriminated unions, runtime validation for untrusted payloads, and explicit return types for exported non-component functions.
- Do not suppress TypeScript or ESLint errors without a narrow documented reason.
- Treat API data, route/search params, browser storage, and configuration as untrusted until validated.

## Privileged operations and security

Administrative actions are privileged. UI restrictions are not a replacement for server-side authorization.

- Confirm destructive or irreversible actions using the established confirmation pattern.
- Preserve auditability for role grants, driver approval/deactivation, pricing/config changes, payments/disbursements, fleet/corporate actions, and data exports.
- Never trust browser-supplied user IDs, roles, prices, statuses, permission scopes, or payment state.
- Do not expose privileged configuration, secrets, internal tokens, or unrestricted API credentials in the Vite browser bundle.
- Never hard-code or commit credentials, `.env` secrets, access/refresh tokens, OTPs, or production endpoints that should be configured.
- Do not bypass authorization checks, weaken TLS, or broaden admin routes/roles incidentally.
- Avoid insecure client storage for sensitive tokens; follow the established auth mechanism.
- Never log passwords, tokens, OTPs, API keys, payment details, exact trip histories, or unnecessary personally identifiable information.

Use the existing logging/error-reporting approach. Do not leave `console.log`, temporary debug controls, mock permissions, or test credentials in production code. Do not swallow errors or leave empty catches. Convert failures into established stable UI states without exposing stack traces, database messages, or provider internals.

## Design system and accessibility

Before UI work, inspect `private/docs/ideas/design_system.md`, `design_system_v2.md`, `src/index.css`, component CSS, Tailwind configuration, MUI/Emotion usage, shared layouts/components, and icon conventions. Follow the styling approach used by comparable code; do not introduce a third parallel component/styling idiom.

Use existing tokens/components for colour, typography, spacing, radius, elevation, breakpoints, icons, and states. Do not add arbitrary values or variants when an established token/component applies.

Preserve:

- Semantic HTML, headings, landmarks, table semantics, and appropriate buttons/links.
- Keyboard navigation, visible focus, dialog focus trapping/restoration, and escape behaviour.
- Screen-reader labels, form labels, validation messages, and live-region feedback where needed.
- Colour contrast, status indicators that do not rely only on colour, reduced motion, and touch targets.
- Responsive desktop/tablet behaviour and existing responsive data surfaces.

### Core product layout rules — mandatory

Our rules override any generic UI habit. Audit new or changed UI against them before handoff.

1. **No rounded cards.**
   - Never draw rounded or boxed cards or panels to group content: no `rounded-*` combined with `border`/`bg-*` around sections, list items, step items, notices or metric groups.
   - Separate content with dividers, as on the Dashboard: `border-t`, `border-b` or `border-r` with `border-border`, or `divide-y divide-border`.
   - `BorderedPageSection` (`src/components/bordered-page-section.tsx`) is the standard bordered section: a full-bleed block with divider borders, the page gutter as padding, an optional heading row (title plus right slot) and optional dividers between cells. Use it instead of hand-writing `border-t border-border -mx-gutter px-gutter ...`; use `DataCard` for filters and tables and `MetricsGrid`/`MetricCard` for metric tiles.
   - Rounding is allowed only on controls: buttons, inputs, selects, pills/badges, segmented controls, menus and `AdminSidePanel`.
   - Inline notices are plain text in the semantic colour, with `role="alert"` or `role="status"` as appropriate, not tinted boxes.
2. **Tab navigation fits its content.** `ScrollableTabNav` is never full width. Always wrap it exactly like comparable pages:

   ```tsx
   <div className={PAGE_TAB_WRAPPER}>
     <ScrollableTabNav className={PAGE_TAB_NAV} items={tabs} activeValue={view} onChange={setView} />
   </div>
   ```

3. **Lists of the same kind of object use a standard table.**
   - Records such as cases, disputes, payouts, audit events or timeline entries are shown with `TableSurface` + `StandardTable` + `StandardTableHead`/`StandardHeadCell`, with one row per object and one column per attribute.
   - Never present them as stacked cards, cards inside cards, or free-form divided blocks.
   - **Phones (below the `sm` breakpoint, 640 px):** the same records render through `ResponsiveDataSurface`'s mobile rows (`admin-mobile-data-card`, divided rows on the gutter, no rounded boxes). Never show a table wider than the screen on a phone. Desktop keeps the standard table.
   - Rows that open a detail page are focusable and open on click or Enter.
4. **No back links or eyebrows above the page header.**
   - Do not place a back link, breadcrumb, "← Parent" link or eyebrow text above `PageHeader`. The global header already has a back button.
   - `PageHeader` carries the title, an optional subtitle and an optional `right` slot only.

Use the `impeccable` skill to produce design notes and to audit a design against these rules whenever compliance is uncertain.

### Portal & Form Input Standardisation

All detail entry portals and modal dialogs across all platform sections (including Corporate Admin portals) must use `AdminSidePanel`, opening from the right. This supersedes the earlier centered-modal standard for the approved wallet and app-experience work:

- **Modal surface**: reuse `src/components/admin-side-panel.tsx` for backdrop, responsive width, scroll locking, focus trapping/restoration, and nested Escape handling. Preserve the owning form's pending/dirty-close guards.
- **Anchored controls**: menus, calendars, tooltips, and map popovers remain anchored controls. Portals inside a panel must remain in its DOM subtree so keyboard focus stays accessible.
- **Form Inputs, Textareas, Selects**: Use central CSS primitives (`.input`, `.input-promotion`, `.input-corporate`) or `SelectorMenu` with `useDropdownMenu()`. Avoid ad-hoc unstyled elements.
- **Labels**: `block text-xs text-foreground mb-1` (the `FORM_LABEL_CLASS` of the shared fields in `form-controls.tsx`: `block text-xs text-foreground`, with `mb-1` on the label or its row)
- **Action Buttons**: Use standard button primitives (`.btn-primary`, `.btn-secondary`, `.btn-green`, `.btn-danger`).

### Date Formatting Standard (`DD-MM-YYYY`)

Every single page and portal in the application displaying formatted dates must strictly output the date part in `DD-MM-YYYY` format (e.g. `14-07-2026, 15:30:00` or `14-07-2026`). Use `formatDate` from `src/utils/formatters.ts` or `formatAdminDate` consistently across all table cells, metadata panels, audit timelines, and form pickers.

## APIs and cross-repository coordination

This portal is interconnected with the sibling `ecoride` .NET backend, `ecoride_rider`, `ecoride_driver`, and `ecoride_website`.

Treat API routes, request/response DTOs, auth headers, roles, enums, driver/user models, trip states, pricing, payments, notifications, location payloads, pagination, errors, and date/time formats as compatibility boundaries.

Before changing or extending a contract:

1. Exhaustively verify whether the data is already served by existing endpoints or data models (e.g. dedicated audit, wallet, profile, or activity queries). Do not duplicate data or create redundant methods if an existing endpoint already exposes it.
2. Search all sibling repositories for producers and consumers.
3. Determine backward compatibility and mixed-deployment impact.
4. Update affected clients, models, tests, and documentation within scope.
5. Do not silently rename/remove fields or alter casing, nullability, role/enum values, pagination, or errors.
6. Document companion changes outside this repository.

## Configuration, generated files, and dependencies

Inspect environment examples and configuration docs rather than assuming values. When adding a setting, update the correct example/config documentation, explain purpose and required/optional status, and provide only a safe local default. Vite-exposed environment values are public.

`package-lock.json` selects npm. Use npm and do not create Yarn or pnpm lockfiles. Do not delete/regenerate the lockfile unless an authorized dependency change requires it. Prefer `npm ci` for clean reproducible installs and `npm install` for intentional dependency changes.

Do not manually edit `dist/`, coverage, generated API clients/models, or files marked `Generated Code`/`Do not modify`. Change the source definition and run the configured generator.

Before adding a dependency:

1. Confirm equivalent functionality is not already present.
2. Prefer maintained, widely used, licence-compatible packages.
3. Avoid large dependencies for trivial functionality.
4. Verify compatibility with the current React, Vite, and TypeScript versions.
5. Update tests and documentation where needed.

## Live Chat

Admin-to-admin Live Chat is served by a Cloudflare Worker in `workers/live-chat/`, not by the Ecoride API. Read `workers/live-chat/README.md` before working on it.

- **Separate package.** `workers/live-chat/` has its own `package.json`, lockfile, `tsconfig.json` and wrangler config, and is deployed separately. Run its commands from inside that directory. Do not add its dependencies to the root `package.json`, and do not import Worker-only code into `src/`. The admin app may import `workers/live-chat/src/contract.ts`, which has no imports of its own.
- **Storage is Cloudflare D1.** Nothing about chat is stored in the Ecoride database. Schema changes are new numbered files in `workers/live-chat/migrations/`; never edit an applied migration.
- **SignalR exception (we approved this on 25-11-2026).** Live Chat realtime uses a WebSocket to the Worker's `AdminHub` Durable Object. This is the only approved exception to "use the existing SignalR context for real-time updates". It covers Live Chat only: every other realtime feature still uses the SignalR context. The usual rules still apply to the chat socket: keep it behind a hook, and close it and remove its listeners on unmount.
- **Auth.** The API mints a 15-minute chat token signed with its own key (`LiveChat:TokenSigningKey`); the Worker verifies it with `LIVE_CHAT_JWT_SECRET`. Never share `Jwt:Secret` with the Worker, and never send the admin access token to it.
- **Contract.** `workers/live-chat/src/contract.ts` is the wire contract and a compatibility boundary. Change the types and their parsers together, with tests.
- **Secrets.** `wrangler.jsonc` holds no secret values. Local values go in the git-ignored `workers/live-chat/.dev.vars`; `.dev.vars.example` lists names only.
- **No remote Cloudflare commands without our explicit approval of each step:** `wrangler login`, `d1 create`, anything with `--remote`, `secret put`, `deploy`. Local commands (`wrangler dev`, `d1 migrations apply --local`, tests) need no login.
- **Dependencies are pinned to exact versions** published at least 14 days earlier (check `npm view <pkg> time`). `@cloudflare/vitest-plugin` pins its own `wrangler` version: upgrade the two together.

Worker validation, run inside `workers/live-chat/`:

```bash
npm ci
npm test            # vitest inside workerd, D1 migrations applied
npx tsc --noEmit
```

## Testing and validation

**Do not run `npm run lint` in `ecoride_admin`.** The developer has explicitly disabled agent-run lint checks for this repository. Do not substitute direct ESLint invocation or `npm run lint:fix`. Lint is not an agent completion requirement.

Add or update tests when behaviour changes. Prefer unit tests for access rules, validation, formatters, and business transformations; component tests for UI/permission/loading/error behaviour; integration tests for API/query/context boundaries; and end-to-end tests for critical admin journeys.

Cover success, validation failure, backend failure, permission boundaries, destructive confirmations, important state transitions, audit-sensitive behaviour, and regressions. Never weaken/delete valid tests to fit an incorrect implementation.

Inspect `package.json`, lockfiles, config, and CI before choosing commands. Do not invent scripts.

The currently configured completion checks are:

```bash
npm install
npm run build
npm test -- <test file>
```

For a clean unchanged lockfile, `npm ci` may replace `npm install`. `npm run build` currently runs `tsc && vite build`, so it is the configured type-check and production build. The repository has no standalone `typecheck` script; run `npm run typecheck` only after it exists.

`npm test` runs vitest (`vitest.config.ts`) over `src/**/*.test.ts`:

- It covers pure logic only: formatters, parsers, serializers, access rules and other functions with no rendering. It runs in the `node` environment. There is no browser or DOM environment, so do not add component tests, `jsdom`/`happy-dom`, or tests that need `window`, `document` or browser storage without our approval.
- Put a test beside the file it covers, as `<name>.test.ts`. Import `describe`, `it` and `expect` from `vitest`.
- Run only the files you touched: `npm test -- src/utils/formatters.test.ts`.
- `tsc` type-checks test files as part of `npm run build`, so they must compile under the same strict settings.
- Tests for the Live Chat Worker do not run here. They live in `workers/live-chat/` and run with that package's own `npm test`; see "Live Chat".

A task is complete only when:

- Requested behaviour is implemented without weakening authorization/audit boundaries.
- Existing architecture, design, type-safety, and accessibility conventions are preserved.
- Relevant tests are added/updated where infrastructure exists or is in scope.
- Type-check, tests, and build pass as applicable; agents must not run lint.
- No unrelated files, generated output, secrets, privileged config, or debug code are included.
- API, configuration, deployment, or cross-repository impacts are documented.
- The final response summarizes files/behaviour, validation run, and any commands not run with reasons.

Before completion, review `git diff` and `git status`. Use concise, imperative commit messages if explicitly asked to commit. Do not create commits, push branches, or open pull requests unless explicitly instructed.

## Plans and task documents (mandatory)

- Plans live in the shared plans repository `ecoridemw/ecoride_dev_plans`, checked out at `../tasks/` (workspace root, beside this repository).
- Give each feature its own kebab-case folder, for example `../tasks/card-ride-payments/`. Keep every document for that feature inside it: `plan.md` (planning output, decisions and issue index), research notes, renders, agent briefs, and any issue-population script with its state file.
- Planning skills that default to `tasks/plan.md` or `tasks/todo.md` write `../tasks/<feature>/plan.md` instead. Issue `Implementation plan` artifacts are synced from that file.
- Do not add new flat plan files at the plans repository root, and do not put plans in this repository's own `tasks/` or `docs/` folders. Before writing into an existing feature folder, check that its `plan.md` has no unchecked tasks for different work.
- Plan documents are committed in the plans repository, never inside an application repository's pull requests.
