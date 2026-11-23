# 2. Hosting

The app is a SvelteKit server plus a MongoDB database. On Vercel it runs as serverless
functions (`adapter-vercel`, chosen automatically when Vercel builds it); everywhere else it is a
single Node.js server (`adapter-node`) that needs Node 22 or newer, so any host that can run
a Node process or a Docker container works. A static host (GitHub Pages, plain shared
hosting) does not.

Two things are true for every option below:

- Set the environment variables from [01-keys-and-env.md](01-keys-and-env.md). With the Node
  server, `ORIGIN` must be the exact public URL in production (`https://tasks.example.com`,
  no trailing slash). Vercel does not need it.
- Serve it over **HTTPS**. Claude and Google will not talk to a plain-HTTP site.

## Try it locally first

```bash
npm install
npm run dev:memory        # throwaway in-memory database, nothing to configure
# or, with a real database:
cp .env.example .env      # fill in MONGODB_URI at least
npm run dev               # http://localhost:5173
```

`dev:memory` uses the trust key `dev-trust-key` and the connector secret `dev-mcp-secret`.

## Option A: Vercel (least work)

1. Push this folder to a private GitHub repository.
2. On <https://vercel.com>: **Add New → Project** → import the repository. Vercel detects
   SvelteKit; leave the build settings as they are.
3. Before the first deploy, open **Environment Variables** and add the ones from
   [01-keys-and-env.md](01-keys-and-env.md), except `ORIGIN` and `PORT`. Also add
   `MONGOMS_DISABLE_POSTINSTALL` = `1`: it stops every build from downloading a 140 MB MongoDB
   binary that only `npm run dev:memory` uses.
   Set them for **Production** only. Preview deployments (one per push to another branch)
   then have no database and show an error, which keeps test branches away from your real
   data. If you want previews to work, give the Preview environment its own `MONGODB_DB`.
4. MongoDB Atlas: Vercel has no fixed IP address, so **Network Access** must allow `0.0.0.0/0`.
   Every page load talks to the database several times, so keep the two close: create the
   cluster in AWS `us-east-1` (N. Virginia), next to Vercel's default function region
   (`iad1`), or set the Vercel region nearest your cluster in **Settings → Functions**.
5. Deploy. To use your own domain, add it under **Settings → Domains** and set the DNS record
   Vercel shows; otherwise the `<project>.vercel.app` address works.
6. Use the production address (your domain, or `<project>.vercel.app`) for Google's redirect
   URI and for the Claude connector. The per-deployment URLs (`<project>-<hash>.vercel.app`)
   are behind a Vercel login by default, and the calendar redirect is built from the address
   you opened the app at. Don't turn on Deployment Protection for production: Claude
   must reach `/mcp/...` without logging in to Vercel.

A changed environment variable takes effect on the next deploy (**Deployments → ⋯ →
Redeploy**). The first request after a quiet spell takes a second longer while a function
starts.

## Option B: a platform that runs the Node server (Railway, Render, Fly.io)

These services, and others like them, all follow the same pattern:

1. Push this folder to a private GitHub repository.
2. Create a new web service from the repository.
   - Build command: `npm ci && npm run build`
   - Start command: `node build`
   - (or let the platform use the included `Dockerfile`)
3. Add the environment variables in the service's settings.
4. Add your custom domain in the platform's dashboard and point a DNS `CNAME` record at the
   hostname it gives you. HTTPS is issued automatically.
5. Use MongoDB Atlas for the database (see the keys document).

Pick a plan that keeps the service running. A service that sleeps when idle still works, but
the first page load and the first Claude request after a pause will be slow.

## Option C: your own server (VPS)

On a small Linux server with Node 22 installed:

```bash
git clone <your repo> /opt/control-panel && cd /opt/control-panel
npm ci && npm run build
cp .env.example .env && nano .env      # fill in the values
npm start                              # reads .env, listens on PORT (default 3000)
```

Keep it running with systemd, `/etc/systemd/system/control-panel.service`:

```ini
[Unit]
Description=Control panel (tasks)
After=network.target

[Service]
WorkingDirectory=/opt/control-panel
ExecStart=/usr/bin/node --env-file=.env build
Restart=always
User=www-data

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now control-panel
```

Put a reverse proxy in front for HTTPS. With [Caddy](https://caddyserver.com) the whole
configuration is:

```
tasks.example.com {
    reverse_proxy localhost:3000
}
```

Point a DNS `A` record for `tasks.example.com` at the server and Caddy obtains the
certificate by itself. (nginx + certbot works equally well.)

To update later: `git pull && npm ci && npm run build && sudo systemctl restart control-panel`.

## Option D: Docker

```bash
docker build -t control-panel .
docker run -d --restart=always -p 3000:3000 --env-file .env control-panel
```

Then put the same reverse proxy in front of port 3000.

## After the first deploy

1. Open `https://your-domain/trust` on each of your own devices and enter `TRUST_KEY`.
2. Open **Settings** and check each section: categories, calendar, Claude, this device.
3. Connect Google Calendar (Settings) and Claude ([03-connect-claude.md](03-connect-claude.md)).

## What "no password" means here

You asked for a site that opens without logging in, so be aware of what that implies:

- **Anyone who knows the address can read your tasks** and the importance notes derived
  from your calendar (not the calendar events themselves). The pages ask search engines not
  to index them, but the address is not a secret. Don't put private details in task titles.
- **Devices that haven't entered `TRUST_KEY` can only view.** The server refuses every
  change they send (403), and the page doesn't offer them: no adding, editing, ticking,
  moving or deleting, no calendar connection, no connector URL, no trash. After 8 wrong keys
  in an hour, `/trust` locks for the rest of the hour (`src/lib/features/devices/policy.ts`).
- **Deleted tasks are kept for 30 days** and can be restored from Settings on a trusted
  device.
- If you later want real privacy, the simplest upgrade is to put the site behind your
  proxy's access control (e.g. Cloudflare Access) while leaving `/mcp/*` reachable for Claude.
