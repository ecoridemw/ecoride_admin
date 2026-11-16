# Implementation plan: admin portal mobile overhaul

## Overview
Every page and shared component of the admin portal adapted to phone widths (360 to 639 px), using the left sidebar as the size guide, with no new UX components. Desktop (1024 px and wider) stays as it is. Epic: https://github.com/ecoridemw/ecoride_admin/issues/149. Tasks are tracked as GitHub issues on project 1; this file is the index.

## Architecture decisions
- **One phone scale, from the sidebar** (measured in `tasks/mobile-audit.md` section 1): page title and metric values 16/24; every other text role 12/16; section headings weight 500 with a divider; badges 11 px minimum; 16 px gutter; 44 px touch targets; header 56 px. It is defined once as CSS tokens and applied through the shared components, so pages inherit it instead of restyling.
- **Phone breakpoint is the existing `sm` (640 px).** All changes sit under it, so tablet and desktop layouts are untouched.
- **Record lists at phone width use the existing mobile card pattern** (`admin-mobile-data-card`, `ResponsiveDataSurface`), consolidated so every page behaves the same. No page shows a table wider than the screen on a phone.
- **Input text:** 12 px like the rest of the scale, except 16 px on iOS Safari, which zooms the page when a focused input is smaller than 16 px. Owner may override.
- **Foundation first, then disjoint page packages** in parallel worktrees (at most three at a time). Shared files have one owner each (audit conflict table); other packages only consume them.
- **Evidence:** the same render harness, dummy data and viewports before and after, collected in one clickable gallery.

## Task list
### Phase 1: Foundation
- [x] F0 https://github.com/ecoridemw/ecoride_admin/issues/150 (PR #159)

### Checkpoint: Foundation
- [x] Every route renders at 390 and 360 without a JavaScript error; desktop renders match the baseline; owner merges F0.

### Phase 2: Page packages, wave 1 (highest traffic)
- [x] C Driver registry and detail https://github.com/ecoridemw/ecoride_admin/issues/153 (PR #161)
- [x] E Riders, rides and bookings https://github.com/ecoridemw/ecoride_admin/issues/155 (PR #162)
- [x] F Finances, wallets and rewards https://github.com/ecoridemw/ecoride_admin/issues/156 (PR #160)

### Phase 3: Page packages, wave 2
- [x] B Dashboard, analytics, calendar and fleets https://github.com/ecoridemw/ecoride_admin/issues/152 (PR #168)
- [x] D Driver onboarding, approvals, sessions and relations https://github.com/ecoridemw/ecoride_admin/issues/154 (PR #169)
- [x] G Cases, disputes, messages and promotions https://github.com/ecoridemw/ecoride_admin/issues/157 (PR #170)

### Phase 4: Page packages, wave 3
- [x] A Access, settings and driver payments https://github.com/ecoridemw/ecoride_admin/issues/151 (PR #167)
- [x] H Corporate and marketing showcases https://github.com/ecoridemw/ecoride_admin/issues/158 (PR #171)

### Phase 5: Owner feedback, 16 Nov 2026 (after packages A, B, D, G, H merge)
- [ ] P1 Side-panel footer foundation: one sticky `PANEL_BOTTOM_STYLE` footer at every width; `MetricCard` notes hidden on phones; long selector labels truncate https://github.com/ecoridemw/ecoride_admin/issues/163
- [ ] P2 Adopt `PANEL_BOTTOM_STYLE` in every panel, dialog and drawer (two agents, disjoint file lists) https://github.com/ecoridemw/ecoride_admin/issues/164
- [x] R1 Request funnel presentation redo https://github.com/ecoridemw/ecoride_admin/issues/165 (PR #172, merged)

### Phase 6: Desktop standardisation
- [ ] DA Desktop audit of misused, redefined and non-standard UX at 1440 px, written to `tasks/desktop-audit.md` https://github.com/ecoridemw/ecoride_admin/issues/166
- [ ] Tasks from the audit, appended here as issues once the audit is reviewed

### Checkpoint: Phases 5 and 6
- [ ] Footers visible on long forms at 390, 360 and 1440 px in every panel
- [ ] Request funnel reviewed by the owner
- [ ] Desktop task list reviewed by the owner before implementation

### Checkpoint: Complete
- [ ] Full after-render of every route; before/after gallery published for owner review.
- [ ] No route scrolls sideways at 360 or 390 px; desktop renders unchanged.

## Risks and mitigations
| Risk | Impact | Mitigation |
| --- | --- | --- |
| Foundation changes ripple into desktop | High | All rules under the phone breakpoint; desktop renders at 1440 compared with the baseline in every PR |
| Packages edit the same shared file | Medium | One owner per shared file (audit conflict table); packages branch from the merged foundation |
| Page tours break when markup moves | Medium | Keep every `data-tour` attribute; `npm run qa:page-tours` in every PR |
| Renders use dummy data | Medium | Fixtures shaped by the TypeScript types, long names and amounts, empty states; owner QA on a real phone before release |
| Memory on the Mac with parallel renders | Low | Renders and type checks run one at a time under the shared lock |

## Decisions recorded
- 16 Nov 2026: footers sticky on desktop too, all through `PANEL_BOTTOM_STYLE` (owner).

## Open questions
- Input text on iOS: 16 px (assumed, avoids zoom on focus) or 12 px everywhere.
