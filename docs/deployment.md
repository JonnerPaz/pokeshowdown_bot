# Deployment

This guide covers:

1. **Render (Free Web Service, no credit card) + Supabase** (`render.yaml`) — Recommended for $0 hosting.
2. **Fly.io + Supabase** (`fly.toml`) — Always-on single machine (~$3.20/mo, requires payment method).
3. **Self-hosted Docker Compose** (`compose.yaml`, including optional `cloudflared`).

**Do not commit real hostnames, tokens, or database URLs.**

## Deploying to Render (Free) + Supabase

Render's Free Web Service requires **no credit card**, provides 512 MB RAM, 750
free instance hours/month, and automatic HTTPS (`https://<service>.onrender.com`)
for both Telegram webhooks and the Battle Arena Mini App.

### 1. Create the Supabase database

1. Create a Supabase project in `us-east-1` (matches Render's `virginia` region).
2. Open **Connect → Session Pooler** (port `5432`) and copy the URI:

   ```text
   postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
   ```

   - **Why Session Pooler (port `5432`)?** It supports both IPv4 and IPv6,
     allows prepared statements used by `@prisma/adapter-pg`, and runs SQL
     migrations cleanly.
   - Keep `DB_POOL_MAX="5"` (set by default in `render.yaml`).
   - If Node reports `SELF_SIGNED_CERT_IN_CHAIN`, add `DATABASE_SSL_NO_VERIFY="true"`
     in Render's Environment tab.

### 2. Deploy the Blueprint on Render

1. Push this repository to GitHub.
2. In the Render dashboard, click **New → Blueprint** and select your repo.
   Render reads `render.yaml` automatically (`plan: free`, `runtime: docker`,
   `healthCheckPath: /health`, `BOT_MODE: webhook`, and auto-generates `WEBHOOK_SECRET`).
3. Fill in the prompted environment variables:
   - `API_KEY`: your Telegram bot token from `@BotFather`.
   - `DATABASE_URL`: your Supabase Session Pooler URI.
   - `WEBAPP_URL`: `https://<your-service>.onrender.com` (no trailing slash).
   - `WEBHOOK_URL`: `https://<your-service>.onrender.com/webhook`.
   - `GENERATE_ALLOWED_USERNAME`: your Telegram username (without `@`).
   - Optional donation variables: `DONATE_PAYPAL_URL`, `DONATE_BINANCE_PAY_ID`,
     `DONATE_BINANCE_URL`, `DONATE_KOFI_URL`.
4. Click **Apply**. The container runs `/app/docker-entrypoint.sh`, which waits
   for Supabase, applies SQL migrations (`node scripts/migrate-sql.mjs`), and
   starts the bot.

> [!NOTE]
> If you don't know your exact `*.onrender.com` URL before the first deploy,
> leave `WEBAPP_URL` and `WEBHOOK_URL` blank (or set `BOT_MODE="polling"`) for
> the first build, copy the assigned Render URL once deployed, then set
> `WEBAPP_URL`, `WEBHOOK_URL`, and `BOT_MODE="webhook"` and trigger a redeploy.

### 3. Keep the free instance awake 24/7

Render Free spins down web services after **15 minutes** without inbound HTTP
traffic. Because a single service uses ~744 h/month (within Render's 750 free
hours/month), configure a free external HTTP ping (no credit card) on
[cron-job.org](https://cron-job.org) or [UptimeRobot](https://uptimerobot.com):

- **URL:** `https://<your-service>.onrender.com/health`
- **Method:** `GET`
- **Interval:** every **10 minutes**

---

## Deploying to Fly.io + Supabase

This architecture runs the bot + Battle Arena Mini App on a single always-on
Fly.io machine (`fly.toml`) backed by Supabase PostgreSQL, with automatic HTTPS
and zero need for `cloudflared` or a local database container.

### 1. Create the Supabase database

1. Create a Supabase project in the same region you plan to use on Fly.io
   (for example, Supabase `us-east-1` ↔ Fly.io `iad`).
2. Open **Connect → Session Pooler** and copy the URI:

   ```text
   postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
   ```

   - **Why Session Pooler (port `5432`)?** On Supabase Free Tier, direct
     connections are IPv6-only, while the Session Pooler supports both IPv4 and
     IPv6, allows prepared statements used by `@prisma/adapter-pg`, and runs SQL
     migrations cleanly.
   - URL-encode special characters in the password if any.
   - Keep `DB_POOL_MAX="5"` (the default) so the app stays well within the free
     tier connection cap.
   - If Node reports `SELF_SIGNED_CERT_IN_CHAIN` against your pooler, set
     `DATABASE_SSL_NO_VERIFY="true"`.

### 2. Provision and deploy on Fly.io

1. Install `flyctl` and sign in (`fly auth login`).
2. Update `app` and `primary_region` in `fly.toml`, then create the app:

   ```bash
   fly apps create <your-app-name>
   ```

3. Set secrets (webhook mode, recommended on Fly.io):

   ```bash
   fly secrets set \
     API_KEY="<your_telegram_bot_token>" \
     DATABASE_URL="postgresql://postgres.<ref>:<pass>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require" \
     WEBAPP_URL="https://<your-app-name>.fly.dev" \
     WEBHOOK_URL="https://<your-app-name>.fly.dev/webhook" \
     WEBHOOK_SECRET="$(openssl rand -hex 32)" \
     GENERATE_ALLOWED_USERNAME="<your_telegram_username>"
   ```

   Optional donation secrets: `DONATE_PAYPAL_URL`, `DONATE_BINANCE_PAY_ID`,
   `DONATE_BINANCE_URL`, `DONATE_KOFI_URL` (`DONATE_STARS_ENABLED` defaults to
   `true`).

   > If you prefer **polling mode** on Fly.io, omit `WEBHOOK_URL` and
   > `WEBHOOK_SECRET` and set `BOT_MODE = "polling"` in `fly.toml`.

4. Deploy and ensure strictly **1 always-on machine**:

   ```bash
   fly deploy
   fly scale count 1
   ```

   `fly.toml` runs `node scripts/migrate-sql.mjs` as `release_command` before
   replacing the running machine, uses `strategy = "immediate"` to prevent two
   instances from colliding, and keeps `auto_stop_machines = "off"` so scheduled
   spawns, Arena rooms, and tournaments stay alive 24/7.

5. Verify:

   ```bash
   fly status
   fly logs
   curl https://<your-app-name>.fly.dev/health
   ```

---

## Self-hosted Docker Compose (`compose.yaml`)

## Deployment shape

A production deployment needs:

- The bot process listening on an internal HTTP port (default `5000`).
- A PostgreSQL database reachable over a private network.
- Persistent storage for PostgreSQL.
- A TLS-terminating reverse proxy or tunnel if the Mini App is enabled.
- A public HTTPS origin for the Mini App, configured as `WEBAPP_URL`.

Remember that the bot can run in polling mode without any inbound route. The public HTTPS
route is only required for the Mini App and for webhook mode.

## Configure environment

Start from `env-sample.env` and set values through your platform's secret
manager or an untracked `.env` file.

Minimum production values:

```env
API_KEY="your_telegram_bot_token"
BOT_MODE="polling"
DROP_PENDING_UPDATES="true"

POSTGRES_USER="postgres"
POSTGRES_PASSWORD="replace_me"
POSTGRES_DB="pokemons"
```

For the Mini App:

```env
WEBAPP_URL="https://arena.example.com"
WEBAPP_AUTH_MAX_AGE_SEC="86400"
ARENA_TURN_TIMEOUT_SEC="90"
```

For webhook mode, also set:

```env
WEBHOOK_URL="https://bot.example.com"
WEBHOOK_SECRET="a-long-random-secret"
```

`WEBAPP_URL` must start with `https://` and must not have a trailing slash. An
empty value disables the web layer and the menu button.

## Build and start

With Docker Compose:

```bash
docker compose up -d --build
```

For bare-metal servers where `devDependencies` (and thus the `prisma` CLI) are
not installed, apply pending SQL migrations directly using the bundled `pg`
runner before starting `node dist/index.js`:

```bash
node scripts/migrate-sql.mjs   # or: pnpm run db:migrate
```

The production stack builds the bot image, starts PostgreSQL, waits for the
database, applies Prisma migrations, and starts the process. Check:

```bash
docker compose ps
docker compose logs -f bot
```

If you run the process outside a container, build and migrate explicitly:

```bash
pnpm install --frozen-lockfile
pnpm prisma:generate
pnpm prisma:deploy
pnpm build
node dist/index.js
```

`pnpm start` also runs `prestart`, which rebuilds before starting.

## Database

### Bundled PostgreSQL

Use a named volume for the database data. The bundled stack mounts PostgreSQL 18
at `/var/lib/postgresql`; older major versions use
`/var/lib/postgresql/data`. Do not reuse a data volume across major versions.
Back up the database before changing the image major version.

### External database

Set either:

- `DATABASE_URL` to the full connection string, or
- `DB_HOST` and `DB_PORT` to the private hostname and port, with the remaining
  `POSTGRES_*` values used by the connection string.

The bot container must be attached to the database's network. A database created
in a separate project or network is not reachable by service name until the
network is shared.

### Migrations

In the container, the entrypoint waits for PostgreSQL and retries
`prisma migrate deploy` up to `DB_MAX_ATTEMPTS` times. If migrations fail:

1. Confirm the database is accepting connections.
2. Check credentials and TLS requirements.
3. Verify the container can resolve the database hostname.
4. Check the entrypoint logs for the failing migration.

Never run destructive migrations without a backup.

## TLS and the Mini App

Telegram only opens Mini Apps from HTTPS. Terminate TLS at a reverse proxy or
tunnel and forward traffic to the bot's HTTP port:

```text
Telegram ── HTTPS ── proxy/tunnel ── HTTP ── bot:5000
```

The proxy must:

- Forward `/`, `/api/*`, `/health`, and the webhook path to the bot.
- Support long-lived SSE responses without buffering or short idle timeouts.
- Set a request timeout long enough for webhook handling.
- Preserve the original path.

After the public URL works, set `WEBAPP_URL` to that origin and restart the bot.
The startup logs should show that the arena menu button was registered.

SSE responses set `Cache-Control: no-store` and `X-Accel-Buffering: no`, but
the reverse proxy must still be configured not to buffer event streams.

## Health and readiness

| Probe         | Purpose                                                 |
| :------------ | :------------------------------------------------------ |
| `/health`     | The Express process is listening.                       |
| `/api/health` | The Mini App layer is mounted (only with `WEBAPP_URL`). |

A successful `/health` does not prove that Telegram polling started or that
migrations completed. Check the startup logs for those milestones.

## Troubleshooting

| Symptom                              | Check                                                                                                                                                                                                                                                                                                                                                                                                        |
| :----------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bot cannot reach the database        | Shared network, DNS name, port, credentials, and `DATABASE_URL`.                                                                                                                                                                                                                                                                                                                                             |
| Migrations keep failing              | Database readiness, migration permissions, TLS mode, and entrypoint logs.                                                                                                                                                                                                                                                                                                                                    |
| `/health` fails                      | Process startup, `PORT`, container target, and proxy upstream.                                                                                                                                                                                                                                                                                                                                               |
| Mini App returns 404                 | `dist/web` exists, `pnpm build:web` ran, and `WEBAPP_URL` is correct.                                                                                                                                                                                                                                                                                                                                        |
| Menu button is missing               | `WEBAPP_URL` is valid HTTPS and the bot restarted successfully.                                                                                                                                                                                                                                                                                                                                              |
| API returns 401                      | Open the app from Telegram; check the bot token and `WEBAPP_AUTH_MAX_AGE_SEC`.                                                                                                                                                                                                                                                                                                                               |
| SSE disconnects or hangs             | Disable proxy buffering and increase idle/read timeouts.                                                                                                                                                                                                                                                                                                                                                     |
| Webhook receives no updates          | `BOT_MODE`, `WEBHOOK_URL`, `WEBHOOK_SECRET`, and the public HTTPS route.                                                                                                                                                                                                                                                                                                                                     |
| Cloudflare Error `1033` on `/battle` | Your Mini App URL in `@BotFather` (`Configure Mini App`) or `WEBAPP_URL` still points to a domain backed by an offline Cloudflare Tunnel (`*.cfargotunnel.com`). Update both to `https://<service>.onrender.com`, or create a dedicated subdomain CNAME → `<service>.onrender.com` with Cloudflare **DNS Only (grey cloud)** + Render Custom Domains (do not overwrite an existing landing page DNS record). |
| PostgreSQL exits on startup          | The data volume was created by another major version; restore or migrate it.                                                                                                                                                                                                                                                                                                                                 |
