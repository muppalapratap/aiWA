# Deploying to Vercel

The app is Next.js 15 (App Router). The **only** thing that changes between local
and production is the database: locally it uses a SQLite **file** via libSQL; on
Vercel (serverless, read-only filesystem) you point the same libSQL driver at a
**Turso** database. No code changes are required — just environment variables.

> Why not the local file on Vercel? Serverless functions have an ephemeral,
> read-only filesystem, so a `.db` file can't be written or persisted. Turso is
> SQLite's serverless host and speaks the same libSQL protocol the app already uses.

## 1. Create a Turso database (free tier is fine)

```bash
# https://docs.turso.tech/quickstart
curl -sSfL https://get.tur.so/install.sh | bash
turso auth signup
turso db create jpneuro
turso db show jpneuro --url        # -> libsql://jpneuro-<org>.turso.io
turso db tokens create jpneuro     # -> the auth token
```

## 2. Push the schema + seed to Turso

From `web/`, with the Turso creds in your shell:

```bash
export DATABASE_URL="libsql://jpneuro-<org>.turso.io"
export DATABASE_AUTH_TOKEN="<token>"

npm run db:push     # creates tables on Turso (dialect auto-switches to turso)
npm run db:seed     # loads the dummy doctors/patients/appointments/users
```

## 3. Create the Vercel project

- Import the GitHub repo into Vercel.
- **Root Directory: `web`** (the Next app lives in the `web/` subfolder — set this in
  Project Settings → General → Root Directory).
- Framework preset: **Next.js** (auto-detected).

## 4. Environment variables (Vercel → Settings → Environment Variables)

| Key | Value |
|---|---|
| `DATABASE_URL` | `libsql://jpneuro-<org>.turso.io` |
| `DATABASE_AUTH_TOKEN` | your Turso token |
| `AUTH_SECRET` | a long random string — generate with `npx auth secret` |

(Leave the `CALCOM_*` vars empty — the cal.com integration is a placeholder.)

## 5. Deploy

Push to the default branch (or click **Deploy**). Vercel runs `next build` and
serves it. Log in with the seeded demo accounts (see `README.md`).

## Notes

- **Auth on Vercel:** `trustHost: true` is already set, and Auth.js reads the
  deployment host automatically. Just make sure `AUTH_SECRET` is set.
- **Re-seeding production:** re-run step 2 against the Turso URL. `db:seed` is
  idempotent (it clears the tables first).
- **`better-sqlite3`** is only a dev dependency used by `drizzle-kit` locally; the
  runtime uses `@libsql/client`, which works on Vercel without native builds.
- **Switching to Postgres instead of Turso** (optional): swap `drizzle-orm/libsql`
  for `drizzle-orm/neon-http` (or `vercel-postgres`), change `db/index.ts`, and set
  `dialect: "postgresql"` in `drizzle.config.ts`. Turso is the lowest-friction path.
```
