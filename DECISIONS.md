# Decisions log

One line per decision. Newest last.

- 2026-12-18: Login accounts need no extra table. A team is linked by `teams.user_id`; the organiser is an auth user with `app_metadata.role = 'organiser'` (app_metadata can only be set server side).
- 2026-12-18: Stage moves are forward only (draft, open, marking, published), all inside `change_sprint_stage`. Publishing is irreversible because it is what makes the published record permanent. Reason: simplest and safest; going back is not in the blueprint.
- 2026-12-18: Publishing flips every mark of the sprint in the same transaction as the stage change. A published sprint takes no new marks.
- 2026-12-18: The leaderboard counts published sprints only. A team with no mark for an item scores 0 on it, so all teams appear once any sprint is published.
- 2026-12-18: A sprint score never goes below 0 after a late penalty. The same clamp must be in `rules/scoring.ts`.
- 2026-12-18: The sprint score formula exists twice on purpose: in the `leaderboard` view and in `rules/scoring.ts`. Both are tested against the same examples (80 and 70 gives 76).
- 2026-12-18: Work the organiser reopened for a team keeps its old late flag. It is not judged against the original deadline again.
- 2026-12-18: Marks are overwritten while unpublished and frozen once published. No history table.
- 2026-12-18: Shared login: stale saves are refused by the database (the `updated_at` the page loaded must match). The data layer must always send it back.
- 2026-12-18: Ninth table `team_notes` for organiser-only notes. Blueprint and budget updated first.
- 2026-12-18: Links must be http(s) and typed answers are capped at 20,000 characters. A question accepts only the answer kind its type names.
- 2026-12-18: Accounts with no team see nothing, so a stray sign-up cannot read sprints or the leaderboard. Sign-ups are also switched off in Supabase (step 1).
- 2026-12-18: Migrations 0001 to 0003 were edited after review because they had never been applied anywhere. From the first real deployment on, applied migrations are never edited.
- 2026-12-18: Organisers may delete questions, video items and materials only while the sprint is a draft. Nothing else can be deleted.
- 2026-12-18: Storage buckets and their access rules wait for the steps that add file uploads.
- 2026-12-18: Next week's role-based access will touch: `is_organiser()` in 0002, the `organiser_*` policies in 0003 and 0004, and `change_sprint_stage`.
- 2026-12-18: UI standards added (phone first, then looks). New build step 2b: design plan and five mockups approved before any page is built.
- 2026-12-18: Build step 2b done. Next.js 15, React 19, Tailwind 4, TypeScript strict. Versions are pinned exactly in package.json.
- 2026-12-18: The five approved screens are real pages: /team, /team?question=N (answering is part of This sprint, so the page budget stays at 8), /team/results, /team/leaderboard, /organiser/marking.
- 2026-12-18: The look lives in one place, the `@theme` block in `app/globals.css`. Pages use token names only. The colours are provisional until Holst brand values arrive.
- 2026-12-18: Phone first with Tailwind breakpoints: the base styles are the phone layout and `md:` (768px) widens it. The menu folds into a button on a phone.
- 2026-12-18: Screens read from `data/sample-data.ts` (temporary sample content) through async functions. Buttons and fields are not connected yet: saving arrives in step 4, marking in step 5, publishing in step 6.
- 2026-12-18: The navigation lists only pages that exist. Record, Overview, Team detail and Sprint settings are added when built.
- 2026-12-18: Loading, empty and error states exist for every built page (loading.tsx and error.tsx per area, empty states in the pages).
- 2026-12-18: Build step 3 is done in two slices. 3a (done): `rules/sprint-checks.ts` with 11 passing tests, and the Sprint settings screen at /organiser/settings built on those rules. 3b (needs the Supabase project from step 1): the data layer that saves a sprint, its questions, video items and materials, and the Open button that calls `change_sprint_stage`.
- 2026-12-18: On the Sprint settings screen the Save and Open buttons are not connected until 3b. The page edits a sample draft in memory. Open is disabled until the rules report no problems.
- 2026-12-18: Tests run with Node's built-in test runner (`npm test`), so no extra library was added.
- 2026-12-18: The 100-point message wording in `rules/sprint-checks.ts` matches the database message on purpose.

- 2026-12-18: Build step 3b data layer done. `data/sprints.ts` saves, loads, lists and opens sprints. It validates with Zod and `rules/sprint-checks.ts` before the database is called, as the rules require.
- 2026-12-18: Migration 0005 adds `save_sprint_setup`, which saves a whole sprint (settings, questions, video items, materials) in one transaction. It runs as the caller, so the access rules still apply. Once a sprint has opened, items cannot be removed.
- 2026-12-18: The data layer is tested against a real PostgREST (the service Supabase uses) with `npm run test:database`: 9 tests pass, including that a team cannot save, cannot see a draft, and that an account with no team sees nothing even after a sprint opens.
- 2026-12-18: Dates typed in the form are treated as UTC+1 (West Africa Time) in `data/time.ts`. Confirmed by Toni below.
- 2026-12-18: The Sprint settings page is not yet connected to this data layer. It needs the signed-in person's session, which needs the sign-in page and the Supabase project.

- 2026-12-18: Sign-in page added (the ninth page), with the blueprint and budget updated first. Email and password. Invitation links go to `/auth/confirm`, which signs the person in and sends them to "Set your password".
- 2026-12-18: Middleware sends signed-out visitors to /sign-in, sends teams away from /organiser, and sends the organiser to /organiser/marking. The database still decides what each person can read or change.
- 2026-12-18: Sprint dates are West Africa Time (UTC+1). Confirmed by Toni.
- 2026-12-18: Holst colours, font and logo are not waiting on anyone. The current look stays.
- 2026-12-18: The Sprint settings page is connected: it lists sprints, creates new ones, saves, and opens a draft ("Save and open to teams" saves first, then opens).
- 2026-12-18: NOT TESTED against a real Supabase project: signing in, invitation links, setting a password, signing out, and the settings page buttons. The saving code beneath them is tested (npm run test:database). The first test on a real project must walk through: invite a team, set a password, sign in, sign out, then as the organiser create, save and open a sprint.
- 2026-12-19: Audit of the whole project. Found and fixed three database holes: weights or questions of a published sprint could be edited (a published score changed from 88.00 to 86.25), the 100-point total could be broken after a sprint opened, and an item's points could be cut below a mark already given. All three are now refused by the database and covered by tests.
- 2026-12-19: Audit also fixed: an input border colour below the 3 to 1 contrast needed (now 3.75 to 1), two unused imports, in-app links that reloaded the page, a Supabase type imported outside `data/`, and an unvalidated sprint id.
- 2026-12-19: The opening and scoring dates are labels only. Opening a sprint is manual and only the due date is enforced (blueprint rule 11).

## Open questions for Toni
None right now.
- 2026-12-19: Second audit. Upgraded Next.js 15.5.4 to 15.5.31 and React to 19.1.10: the old version had a critical remote-code-execution flaw in the protocol Server Actions use. Tailwind upgraded to 4.3.5, which removed the vulnerable `tar` package.
- 2026-12-19: Three `npm audit` findings remain and are accepted: PostCSS needs attacker-controlled CSS (the app builds only its own stylesheet) and `sharp` needs untrusted images through the Next.js image optimizer (the app shows no photos and the optimizer is switched off in `next.config.ts`). The offered fix is a jump to Next.js 16, a major change, planned for later.
- 2026-12-19: Blank sprint number, weights or late penalty now give a plain message instead of "Invalid input: expected number, received NaN".
- 2026-12-19: The leaderboard ranks on the total as shown (2 decimals), so two teams showing the same total always share a rank.
- 2026-12-19: Every page has its own title, and the team and organiser pages have a skip link. Added a friendly 404 and a top-level error page. The middleware keeps refreshed sign-in cookies when it redirects.
- 2026-12-19: Tests were themselves tested: 25 rules were broken on purpose one at a time and the suite caught all 25 (it first missed answer-type checks, so link and file questions now have tests). Three read rules were also broken to confirm the API attack tests fail.
- 2026-12-19: FOR STEP 5 (marking): a bulk insert into `marks` with different columns in different rows makes PostgREST send an explicit null for the missing ones, which broke `feedback`. Always send every column, or use the client's `defaultToNull: false` option.
- 2026-12-19: FOR STEP 4 (sending): two teammates can both start a submission at the same moment. The unique (team, sprint) rule makes the second one fail, so the data layer must save with an upsert and treat that as normal.
- 2026-12-19: Not checked by tests or by eye: the Sprint settings page's HTML (it needs a live database), and the phone and desktop layouts in a real browser.
- 2026-12-19: First real-browser render (headless Chrome, phone and desktop). Checked: no sideways scrolling on any page at 360, 390, 768 and 1280px; every tap target at least 44px; screen readers name each field by its label. Fixed what the screenshots showed: question titles not aligned, the question chips wrapping onto two rows and looking identical on a phone (now one row with a check on answered and a dot on in-progress), feedback rows with no sign they open, form inputs only 32px tall (the whole box is now the tap target), a 17px-tall breadcrumb link, and cramped rows.
- 2026-12-19: FOR STEP 5: on a phone the Marking page hides the team list, so the organiser can only move with "Save and next team". Add a "Jump to a team" picker on phones.
- 2026-12-19: Still not rendered: the real Sprint settings page and sign-in session flow (they need a live Supabase). The settings form itself was rendered with sample content and reacts correctly (fixing Q4 to 30 points made both halves 100 and enabled the Open button).
