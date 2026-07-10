# Project handoff — Research Platform

> Read this first. It's the fast-start briefing for anyone (human or AI) picking
> up this project. The full original spec is in `BUILD_MANUAL.md` (gitignored
> locally but authoritative). Persisted memory in the Claude Code memory dir also
> auto-loads key facts.

## What this is

A closed, **invite-only** web app where school students (likely minors)
collaborate on **research projects**. Structured workspace, not a chat app:
teams contain projects; projects contain a discussion thread, files, tasks,
milestones, and resource links. Access is controlled at the **project** level by
roles (lead / editor / commenter / viewer).

**Status: COMPLETE and DEPLOYED.** All 8 build phases done, every acceptance
test in `BUILD_MANUAL.md` §10 passed (tested with raw client requests as real
users, not just clicking the UI).

- Live: https://researchplatform-asddfg-s-projects1.vercel.app
- Repo: https://github.com/SkiedWater/researchplatform (branch `main`)
- Every push to `main` auto-deploys to Vercel.

## Non-negotiable principles (never violate these)

1. **The database is the guard.** Every access rule is enforced by Postgres RLS,
   not by hiding UI. Assume a malicious client. UI role checks are for UX only.
2. **Single door.** New accounts are created ONLY by an admin sending an invite
   (`auth.admin.inviteUserByEmail`). No public signup; login uses
   `signInWithOtp({ shouldCreateUser: false })`.
3. **No discovery.** No user directory, no people search, no DMs. You add someone
   to a team/project by typing their exact email; membership is the only link.
4. **Service-role key is server-only.** Lives in `SUPABASE_SERVICE_ROLE_KEY`,
   used only in `src/lib/supabase/admin.ts` (guarded by `import 'server-only'`).
   NEVER in a `NEXT_PUBLIC_*` var or client component.
5. **Minimal data.** Only display name + email (in Supabase Auth) + role. No
   real names, birthdates, phones, photos.
6. When a feature seems to need a weaker RLS policy, the feature design is wrong,
   not the policy.

## Tech stack + critical version notes

- **Next.js 16.2.9** (App Router, TypeScript, `src/` dir, `@/*` alias). This
  version has real breaking changes vs older Next — **read
  `node_modules/next/dist/docs/` before assuming any API.** Notably:
  **`middleware.ts` was renamed to `proxy.ts`** (function `proxy`, same
  `config.matcher`). Route protection lives in `src/proxy.ts`.
- **Supabase** (Postgres + Auth + Storage + Realtime), libs `@supabase/supabase-js`
  + `@supabase/ssr`.
- **Auth:** magic links only (passwordless). No password UI anywhere.
- **Email:** custom SMTP via **Brevo** (`smtp-relay.brevo.com:587`). See gotchas.
- **UI:** inline styles + a design system in `src/app/globals.css` (CSS vars,
  light/dark via `prefers-color-scheme`). Fonts: Inter (body) + Bricolage
  Grotesque (display). Accent = iris. Icons via `lucide-react`. Status pills
  have colored dots. No Tailwind.
- **Hosting:** Vercel (frontend) + Supabase cloud (backend).

## Project structure

```
src/
  proxy.ts                     # route protection + disabled-user block (was middleware)
  lib/supabase/{client,server,admin}.ts   # browser / server (cookie) / service-role clients
  lib/notify.ts                # server-only; creates notification rows (service role)
  components/FlagButton.tsx     # client flag control (any user can flag)
  app/
    layout.tsx  globals.css     # root layout + design tokens
    login/page.tsx              # magic-link login (public)
    auth/callback/route.ts      # PKCE (?code=) magic-link login
    auth/confirm/{page,actions} # admin-invite links (session in URL fragment → client-side)
    auth/signout/route.ts
    (app)/                      # ROUTE GROUP: everything behind the sidebar shell
      layout.tsx  SidebarNav.tsx
      page.tsx                  # dashboard (team cards)
      teams/[id]/page.tsx  teams/actions.ts
      projects/[id]/page.tsx    # project detail (discussion/files/links)
      projects/[id]/Discussion.tsx  FilesPanel.tsx  notify-actions.ts
      projects/[id]/timeline/{page,actions}   # tasks + milestones + activity feed
      projects/actions.ts       # project + project-member + resource-link actions
      notifications/{page,actions}
      admin/invites/{page,actions}
      admin/moderation/{page,actions}
```

## Personal projects convention

The schema requires every project to live in a team (`projects.team_id NOT
NULL`) — do not weaken this. "Personal" projects instead live in a lazily
created single-member team named exactly **`Personal workspace`** (created by
`createProjectAnywhere` in `src/app/(app)/projects/actions.ts`). The UI hides
this team everywhere (sidebar, home, create-page picker, project breadcrumb) by
matching that name; `createTeam` rejects the name so users can't collide with
it. All creation flows through `/create` (Project or Team tabs); the sidebar
also lists the user's projects directly.

## Data model & Supabase specifics

- Full canonical SQL (tables, helper functions, triggers, RLS policies, storage
  policies) is in `BUILD_MANUAL.md` §4. It's already applied to the live Supabase
  project. **Schema changes are manual** — run SQL in the Supabase dashboard;
  nothing in this repo migrates the DB.
- Key helper functions (SECURITY DEFINER, avoid RLS recursion): `is_admin()`,
  `is_team_member/owner()`, `project_role()`, `can_view/comment/edit_project()`,
  `is_project_lead()`.
- Triggers auto-create: profile on new auth user; team owner on new team; project
  lead on new project.
- **Notifications have NO insert policy** by design → only server code with the
  service role creates them (`src/lib/notify.ts`).
- **Flags:** any signed-in user inserts (reporter_id = auth.uid()); only admin
  reads/updates.
- **Storage:** private bucket `project-files`. Path convention is load-bearing:
  `{project_id}/{uuid}-{filename}` — storage RLS parses the first segment as the
  project id. Never change this format.
- Realtime respects RLS (subscribers only get rows they can SELECT); channels are
  scoped by `project_id` for efficiency. Already enabled on the project.

## Local dev

1. `.env.local` (gitignored) must hold the 3 vars — already present on the build
   machine. From Supabase → Settings → API:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY`.
2. `npm install` then `npm run dev` → http://localhost:3000.
3. `npx tsc --noEmit` to type-check.

## Deploy

- Push to `main` → Vercel auto-builds & deploys.
- **Gotcha:** `NEXT_PUBLIC_*` env vars are inlined at BUILD time (even in server
  code). If you change env vars in Vercel, you MUST trigger a **redeploy** (they
  don't take effect on the running build).
- Vercel **Deployment Protection** must stay OFF (Settings → Deployment
  Protection), or the whole site sits behind Vercel's SSO and students can't
  reach it.
- After any domain change, update Supabase → Authentication → URL Configuration:
  Site URL + redirect URLs must include `<domain>/auth/callback` and
  `<domain>/auth/confirm`.

## Gotchas already discovered (don't re-learn these the hard way)

- **Brevo blocks SMTP from unauthorized IPs by default.** Supabase connects from
  dynamic IPs → must disable the IP restriction in Brevo, or every auth email
  fails with a Supabase `500 unexpected_failure`. (Resend was tried first and
  dropped: its sandbox only delivers to your own signup email.)
- Supabase's JS client swallows SMTP errors into `"{}"`. To see the real cause,
  `POST {SUPABASE_URL}/auth/v1/invite` (or `/otp`) directly and read the body.
- **Two auth entry points on purpose:** `/auth/callback` (server route, PKCE
  `?code=`) for magic-link login; `/auth/confirm` (client page) for admin invites,
  because invite emails redirect with the session in a URL *fragment*
  (`#access_token=…`) that a server route can never read.
- `project_members` has TWO FKs to `profiles` (`user_id`, `added_by`) → embedded
  selects must disambiguate: `profiles!project_members_user_id_fkey(display_name)`.
- `INSERT ... .select()` needs a SELECT policy for the RETURNING clause; on
  tables where the caller can insert but not read (e.g. flags), do a plain insert
  with no `.select()`.
- Generating an id client/server-side before insert (teams, projects) instead of
  `INSERT ... RETURNING`, because the SELECT policy depends on a membership row a
  trigger creates *after* the insert.
- This folder also contains unrelated sibling projects (`simulation/`,
  `spanish-mastery/`) — they're gitignored and NOT part of this app.

## Test accounts (live data)

- Admin: `ashpronubito@gmail.com`
- Students: `hydwala@gmail.com`, `ishjeetib@gmail.com`, and others invited since.
- Sample data: team "Robotics Club" → project "Line-follower robot" (with a
  comment, a file, a link, a milestone, tasks).
- To make someone admin (one-time, manual): in Supabase SQL editor,
  `update profiles set role='admin' where id='<user-id>';`

## Out of scope (building these is a failure, not a bonus)

User search / directory, DMs, student self-signup, public profiles / social
feeds / reactions, external (Google Drive) file integration, Gantt charts with
task dependencies, passwords in any form.
