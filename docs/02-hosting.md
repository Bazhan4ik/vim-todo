# 2. Hosting

The app is a single Node.js server (SvelteKit with `adapter-node`) plus a MongoDB database.
It needs Node 22 or newer. Any host that can run a Node process or a Docker container works.
A static host (GitHub Pages, plain shared hosting) does not.

Two things are true for every option below:

- Set the environment variables from [01-keys-and-env.md](01-keys-and-env.md). In production
  `ORIGIN` must be the exact public URL (`https://tasks.example.com`, no trailing slash).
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

## Option A: a platform that builds from your repository (least work)

Railway, Render, Fly.io and similar services all follow the same pattern:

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

## Option B: your own server (VPS)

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

## Option C: Docker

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
- **Unrecognized devices are rate-limited, all together**: 2 additions and 2 removals per
  hour (subtasks count too), and 30 edits per hour. They cannot touch the calendar
  connection, see the Claude connector URL, delete categories, or view the trash.
  The numbers are in `src/lib/features/devices/policy.ts`.
- **Deleted tasks are kept for 30 days** and can be restored from Settings on a trusted
  device, so even the allowed damage is reversible.
- If you later want real privacy, the simplest upgrade is to put the site behind your
  proxy's access control (e.g. Cloudflare Access) while leaving `/mcp/*` reachable for Claude.
