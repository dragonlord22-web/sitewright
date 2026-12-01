# Sitewright

An AI website builder: describe your business in plain language and it generates a real, multi-section page you can preview, edit, fill with your own pictures, and export as a single HTML file. Each person signs up and keeps their own projects.

---

## What's in the box

| Path | What it is |
| --- | --- |
| `client/` | React 19 + Vite SPA (landing, dashboard, builder, preview) |
| `server/` | Hono + tRPC API, the assistant service, and the `_core` platform shims |
| `shared/` | Domain logic shared by both sides — palettes, the draft generator, the instruction engine, the HTML exporter |
| `drizzle/` | Schema and ordered SQL migrations |
| `scripts/` | `build-server.mjs` (esbuild bundle of the API) |
| `Dockerfile` | Multi-stage production image |

The generator is a real engine in `shared/sitewright.ts` — it composes structure, copy and palettes from the brief and applies instructions. If you set `OPENAI_API_KEY`, the assistant also calls that model for richer copy; the UI shows which mode is live and never claims a model ran when it didn't.

---

## Prerequisites

- **Node.js 20.19+** (22 LTS recommended)
- **pnpm 11** — `corepack enable` will pick up the pinned version from `package.json`
- **PostgreSQL 14+** — any Postgres works (local, Docker, Neon, Supabase, RDS…)

---

## 1. Install

```bash
pnpm install
```

## 2. Configure

Copy the example file and fill it in:

```bash
cp .env.example .env
```

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | **yes** | `postgresql://user:pass@host:5432/dbname`. Add `?sslmode=require` for hosted Postgres. |
| `JWT_SECRET` | **yes** | Any long random string. `openssl rand -base64 32` |
| `AUTH_PROVIDER` | **yes** | Set to `local` (email and password accounts). `none` turns accounts off and the builder stops working. |
| `LEGACY_OWNER_EMAIL` | no | Sites made before accounts existed have no owner. The account with this email claims them on its next visit to the dashboard. |
| `APP_SLUG` | no | Used to namespace the session cookie. Defaults to `app`. |
| `PORT` | no | Production port. Defaults to `3000`. |
| `DB_DRIVER` | no | `tcp` (default, node-postgres pool) or `http` (Neon serverless HTTP). |
| `DB_POOL_MAX` | no | Max pool connections. Defaults to `5`. |
| `OPENAI_API_KEY` | no | Enables model-assisted copy. Without it the built-in engine runs. |
| `OPENAI_MODEL` | no | Defaults to `gpt-4o-mini`. |
| `APP_STORAGE_PRESIGN_URL` | no | Object-storage presign endpoint. **Leave unset** for a normal self-hosted install. |
| `APP_STORAGE_TOKEN` | no | Token for the above. **Leave unset** for a normal self-hosted install. |

### About image uploads

There are two upload paths, chosen automatically:

- **Inline (default when the two `APP_STORAGE_*` vars are unset).** The browser sends the image to the API, which stores it as a data URL on the asset row. No S3 bucket, no extra service, no filesystem to mount. Images are capped at **2 MB each** and are embedded in the exported HTML, so an exported page is fully self-contained.
- **Object storage (when `APP_STORAGE_PRESIGN_URL` and `APP_STORAGE_TOKEN` are both set).** The browser PUTs straight to a signed URL and the server indexes the result. This is the path the app uses when hosted on Teamily; you only need it if you have a compatible presign service.

If you expect large photos, the object-storage path is the better fit — otherwise inline is fine and needs nothing.

## 3. Create the database schema

```bash
pnpm db:migrate
```

This applies the ordered SQL in `drizzle/migrations/`. To regenerate migrations after changing `drizzle/schema.ts`:

```bash
pnpm db:generate
```

## 4. Run it

**Development** (Vite with HMR on `:3000`, API on `:3001`, proxied):

```bash
pnpm dev
```

Open <http://localhost:3000>.

**Production:**

```bash
pnpm build     # vite build -> dist/public ; esbuild -> dist/index.js
NODE_ENV=production pnpm start
```

`pnpm start` runs `node dist/index.js` — one process serving both the built SPA and the API on `PORT`.

---

## Deploying

### Docker

The included `Dockerfile` is a multi-stage build (build → prod-only deps → slim runtime, non-root):

```bash
docker build -t sitewright .
docker run -p 3000:3000 \
  -e DATABASE_URL='postgresql://…' \
  -e JWT_SECRET='…' \
  -e AUTH_PROVIDER=local \
  -e NODE_ENV=production \
  sitewright
```

### Any Node host

Render, Railway, Fly.io, a VPS — anything that runs Node 20+:

1. Build command: `pnpm install && pnpm build`
2. Start command: `node dist/index.js`
3. Set the env vars from the table above, with `NODE_ENV=production`
4. Run `pnpm db:migrate` once against the production database (as a release step or manually)

### Notes

- The app assumes it is served from the **root path** of its own origin. Mounting it under a sub-path (`example.com/sitewright/`) is not supported without changing `base` in `vite.config.ts`.
- `dist/public` must sit next to `dist/index.js` — the server resolves it relative to the working directory, so start the process from the project root.
- There is no custom-domain or hosting feature for the *generated* sites: you preview them in the app and export them as a single HTML file.

---

## Scripts

| Command | Does |
| --- | --- |
| `pnpm dev` | Vite + API with HMR |
| `pnpm build` | Build client and server for production |
| `pnpm start` | Run the production server |
| `pnpm test` | Vitest suite |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm db:generate` | Generate a migration from the schema |
| `pnpm db:migrate` | Apply pending migrations |

---

## Known limits

- Accounts are email and password only. There is no password reset or email verification yet.
- Published pages at `/s/<name>-<id>` are public. Everything else needs a login.
- One page per site. No drag-and-drop — sections reorder with up/down.
- No image editing beyond upload, caption, and remove.
- No email, no scheduled jobs, no payments.

### Vercel

1. Create a Postgres database (Neon works best). Run `pnpm db:migrate` once against it, using the direct (non-pooler) URL.
2. Push the repo to GitHub and import it in Vercel. `vercel.json` sets the build.
3. Add these environment variables in Vercel:
   - `DATABASE_URL` (Neon URL with `?sslmode=require`)
   - `DB_DRIVER` = `http`
   - `JWT_SECRET` (`openssl rand -base64 32`)
   - `AUTH_PROVIDER` = `local`
   - `OPENAI_API_KEY` (optional)
4. Deploy. `pnpm build:vercel` builds the SPA and bundles the API into one serverless function (`scripts/build-vercel.mjs`).

### Railway

1. Push the repo to GitHub.
2. In Railway: New Project, Deploy from GitHub repo. The Dockerfile is detected.
3. Add a PostgreSQL service to the project.
4. In the app service Variables add: `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`, `JWT_SECRET`, `AUTH_PROVIDER` = `local`, `NODE_ENV` = `production`.
5. In Settings, Networking, Generate Domain.

Tables are created on every start by `scripts/migrate.mjs`.
