# Jarvis

**Body. Wallet. Mind.**

Jarvis brings personal finances, health, nutrition, and routines into one workspace. First use starts with an empty workspace. Run Jarvis locally to save records in your browser, or connect Supabase for private access and sync across devices.

Example views with fictional data · [Desktop overview](docs/overview.png) · [Mobile overview](docs/overview-mobile.png)

<details>
<summary>Overview artwork</summary>

The banner image was generated with the built-in ImageGen tool and is stored at `public/images/overview-wave.jpg`.

> Use case: stylized-concept. Brand artwork for the right half of Jarvis, a sophisticated dark navy personal life dashboard banner. Create a panoramic abstract 3D macro photograph of finely spaced, layered liquid-silk ridges curling into one broad crest across the far right. Rich midnight navy shadows, electric cobalt and periwinkle specular threads, polished satin texture, atmospheric, high-end editorial fintech art direction, restrained luminosity. Negative space concentrated on the left half which should fade to near solid #101c35 navy. Cropping compatible with a shallow landscape strip, important art concentrated in the rightmost 45 percent. Edge to edge artwork, no borders. No text, logos, glyphs, elements of a user interface, people, planets or stars. Output a wide landscape image.

</details>

## Features

- Home with a customizable overview, live summaries, and quick actions.
- Transactions, spending charts, monthly and category budgets, daily limits, and savings goals with contribution history.
- Retrospective workout check-ins, nutrition tracking, and optional measurements and goals.
- Daily, weekly, and monthly routine views, flexible activities, reusable schedule templates, and calendar export.
- Account authentication, preferences, private storage, export and deletion, an installable app shell, queued offline edits, and optional background reminders.

## Run locally

Use Node.js 22.12 or later and npm.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. With Supabase unconfigured, the local workspace opens directly and saves records in that browser. You can set your display name in Settings or through `JARVIS_LOCAL_DISPLAY_NAME` in an ignored `.env.development.local` file. The local development and preview servers use this setting, and it stays outside the production build. Production PWA behavior is available through `npm run build` and `npm run preview`.

## Configure Supabase

Use the Supabase CLI, with Docker running for a local stack. From this repository, run `supabase start`, `supabase db reset` against the **local** stack, and `supabase status`. For a managed project, link with `supabase link --project-ref YOUR_PROJECT_REF`, review pending migrations, then apply them with `supabase db push`. Use PostgreSQL 15 or newer.

Copy `.env.example` to `.env.local` and populate these Vite build variables.

| Variable                        | Purpose                                                  |
| ------------------------------- | -------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | The local or managed Supabase project URL                |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | The browser-safe publishable key or local anon key       |
| `VITE_GOOGLE_AUTH_ENABLED`      | Set to `true` after configuring Google OAuth in Supabase |
| `VITE_VAPID_PUBLIC_KEY`         | Optional public Web Push application key                 |

### Provision the owner account

1. Turn off new user sign-ups and anonymous sign-ins in Supabase Auth. In **Authentication → Users**, create your account as the project administrator and copy its user ID. [Supabase Auth settings](https://supabase.com/docs/guides/auth/general-configuration) · [Managing Auth users](https://supabase.com/docs/guides/auth/users)
2. Open the project’s SQL editor and register that account as the only Jarvis owner. Run this once after applying the migrations. Set your display name in the app when you sign in.

   ```sql
   insert into jarvis_private.workspace_owner (user_id)
   values ('YOUR_AUTH_USER_UUID'::uuid);
   ```

3. Set the Supabase Auth site URL to the production origin, add the exact `/auth` redirect URL for each allowed origin, and configure SMTP for password recovery. If enabling Google, configure the provider and link it to the existing owner account. Run the build again after changing Vite variables.

Only the designated owner can read or change Jarvis records through the app. The client starts empty, and the schema contains no seeded personal records. To move records from this browser to your owner account, export a backup before connecting Supabase and import it after signing in.

The SQL migrations create relational tables, ownership policies, revision-checked mutations, notification delivery tables, and a Realtime workspace version signal. Supabase sends the authenticated user only their workspace updates. The browser uses the publishable key, and database functions validate the authenticated owner and foreign keys.

## Configure Web Push

1. Generate a VAPID key pair using the Web Push tooling, such as `npx web-push generate-vapid-keys`. Keep the private key in Supabase Edge Function secrets.
2. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` (such as `mailto:operations@example.com`) in Supabase Function secrets. Also set `JARVIS_SCHEDULER_TOKEN` to a randomly generated value of at least 32 bytes. Supabase supplies the function with its URL and service-role key.
3. Deploy `deliver-reminders` with the Supabase CLI. This function checks the private scheduler token in the `x-jarvis-scheduler` header.
4. In Supabase Vault, create `jarvis_project_url` with the project URL and `jarvis_scheduler_token` with the same scheduler token. Run `supabase/configure-reminders.sql` in the Supabase SQL editor to register the minute-by-minute job and delivery cleanup.
5. Build with the VAPID public key. On a supported device, open **Settings → Reminders**, enable the reminder kinds and global preferences, then register the device. Create a test reminder for a near-future minute and verify delivery.

The scheduler claims each occurrence per device with a short lease and reuses the same push topic and notification tag on retries. Quiet hours use the account time zone. Reminder types can be scheduled manually, and routine activities can send reminders before a scheduled block. Push delivery depends on browser support. On iPhone, open the installed Home Screen app and grant permission there. Notifications show a generic message to protect lock-screen privacy. Calendar export works independently of Web Push.

## Offline, backups, and data

The service worker precaches the application shell and bundled assets. It does not cache API responses. The app keeps a queue of unsynced edits scoped to the current account and retries delivery when reconnected while the app is open. Review failed revisions in Settings. Export local edits before discarding them when a server revision conflicts. Signing out clears pending edits for the account on that browser, and account switches clear account-specific query data.

Use **Settings → Data and privacy** to download a versioned JSON copy or import a compatible backup. Import adds missing records and recognizes repeated imports by stable identifiers. Version 1 and unversioned backups with the same table and row fields are supported. Older custom formats need a field mapping. Use a private location for exported files.

Install Jarvis from Safari’s **Add to Home Screen** on iPhone or from the browser’s install menu on supported Android and desktop browsers. When Jarvis detects a new build, select **Reload to update**.

## Project and testing

The React and TypeScript SPA uses Vite, Tailwind CSS, customized shadcn-style Radix primitives, Lucide, Framer Motion, Recharts, React Router, TanStack Query, React Hook Form, Zod, and date-fns. The `src/features` modules own product interfaces, `src/services` handles persistence and validation, and `supabase` contains the PostgreSQL schema and Edge Function. Route components load on demand.

```sh
npm run lint
npm run typecheck
npm run test
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

Vitest runs domain and queue tests and applies migrations to an embedded PostgreSQL instance with fixture Auth roles to check data isolation, mutation receipts, and reminder claims. Playwright checks the empty first-use workspace and inserts fictional fixtures for CRUD, PWA, and layout checks from 320px to 1440px. WebKit uses an emulated device profile. For automated checks against a staging Supabase project, build with its public Vite configuration, then set `JARVIS_E2E_AUTH=true`, `JARVIS_E2E_EMAIL`, and `JARVIS_E2E_PASSWORD` for a verified, dedicated staging account when running Playwright. For release verification, connect a staging Supabase project and check owner sign-in, denial of access to a second authenticated account, password recovery, optional Google sign-in, cross-device synchronization, account deletion, and push delivery.

## GitHub and Cloudflare

Use a GitHub repository named `jarvis-app` with `main` as the production branch. Pull requests and pushes to `main` run Quality. The Cloudflare workflow is manually dispatched and gated by Quality, the `main` branch, and the `JARVIS_PRODUCTION_ENABLED` repository variable. Configure a protected GitHub `production` environment before authorizing deployments.

Set `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY` using GitHub Actions Secrets. Configure optional Google and VAPID public settings as Actions variables. Cloudflare Workers Static Assets serves `dist/` with SPA routing. Attach a custom domain in Cloudflare when needed and update the Supabase redirect allowlist. Roll back with the Cloudflare dashboard or `npx wrangler rollback VERSION_ID`; migrations are separate and should remain compatible with the previous release.

## Release limits and roadmap

- Live Supabase Auth, SMTP, Google OAuth, push delivery, and Cloudflare require deployment configuration and release verification.
- When a workspace syncs, recurring transactions materialize the due dates from the past year. After an occurrence posts, edit or delete it from transaction history. Currency preferences do not convert historical values.
- Offline mode preserves pending edits. Synced account history is available offline during the current session and reloads from Supabase after reconnecting.
- Expansion areas include larger-workspace pagination by feature, per-device notification management, and more detailed health and finance reporting.
- Review data retention, account deletion, backups, and notice obligations with the production operator. Jarvis includes export and deletion controls and makes no GDPR or LGPD compliance claim.
