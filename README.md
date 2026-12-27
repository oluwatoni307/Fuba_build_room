# Build Room Dashboard

Done so far: steps 2 and 2b, 3 (sprint rules, tested data layer, Sprint settings connected), and sign-in with route protection. The other screens still show sample data from `data/sample-data.ts`.

Run the app: `npm install`, then `npm run dev`, then open http://localhost:3000
Run the rule tests: `npm test`
Run the data layer tests against a local PostgREST: `npm run test:database` (needs PostgreSQL and the PostgREST program)
Production check: `npm run build` (this also type-checks in strict mode).
Run the database guard tests (needs PostgreSQL installed locally): `sh tests/run.sh`

The screens show sample content from `data/sample-data.ts`. Real data replaces it step by step.
To use the database on Supabase: put the migration files in `supabase/migrations/` and run `supabase db push`.
`tests/auth_stub.sql` is only a stand-in for local testing. Do not run it on Supabase.

Tests: 11 rule tests, 18 data layer and API attack tests, 69 database guard checks. Run `npm audit` before every release.
Not tested against a real Supabase project yet: signing in, invitation links, setting a password, signing out, and the Sprint settings buttons. See `DECISIONS.md`.

## Setting up Supabase (build step 1)
1. Create a project. In Authentication settings, switch **sign-ups off** (invitations only).
2. Put the project URL and the anon (public) key in `.env.local` (see `.env.example`). Never use the service key here.
3. In Authentication, Email templates, set the **Invite user** link to:
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite`
4. Run the migrations in `supabase/migrations/` (`supabase db push`).
5. Make the organiser: sign them in once through an invitation, then run in the SQL editor:
   `update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"organiser"}' where email = 'toni@example.com';`
6. For each team: invite the team's email, then link it:
   `insert into teams (name, user_id) select 'Team Atlas', id from auth.users where email = 'atlas@example.com';`
