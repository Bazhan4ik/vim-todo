# 1. Keys and environment variables

Everything the app needs from you is an environment variable. Locally they live in a `.env`
file (copy `.env.example`); on a host you set them in its dashboard or service file.
They are declared in one place in the code: `src/env.ts`.

| Variable | Needed? | What it is |
| --- | --- | --- |
| `MONGODB_URI` | **Required** | MongoDB connection string |
| `MONGODB_DB` | Optional | Database name. Default `control_panel` |
| `ORIGIN` | **Required in production** (not on Vercel) | Public URL of the app, e.g. `https://tasks.example.com` |
| `TRUST_KEY` | **Required to make changes** | Secret you type once per device; other devices can only view |
| `MCP_SECRET` | Needed for Claude | Secret part of the Claude connector URL |
| `APP_TIMEZONE` | Recommended | Your timezone, e.g. `America/Chicago`. Default `UTC` |
| `GOOGLE_CLIENT_ID` | Needed for calendar | Google OAuth client id |
| `GOOGLE_CLIENT_SECRET` | Needed for calendar | Google OAuth client secret |
| `PORT` | Optional (not on Vercel) | Port the server listens on. Default `3000` |

The app starts with only `MONGODB_URI`. Each missing optional key just switches its feature off,
and the Settings page tells you which one is missing.

## MONGODB_URI

The easiest option is the free tier of MongoDB Atlas.

1. Create an account at <https://www.mongodb.com/atlas> and create a free (M0) cluster.
2. **Database Access** → add a database user with a long random password.
3. **Network Access** → add the IP address of the server that will run the app. If your host
   has no fixed IP (Vercel has none), allow `0.0.0.0/0`; the password is then the only protection, so keep it long.
4. **Connect → Drivers** → copy the connection string and put your password in it:

   ```
   MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   ```

A MongoDB you run yourself works the same way (`mongodb://user:pass@host:27017/`).
The app creates its collections and indexes on first use; there is nothing to migrate.

## TRUST_KEY and MCP_SECRET

Both are random strings you make up. Generate each with:

```bash
openssl rand -hex 24
```

- `TRUST_KEY`: open `https://your-domain/trust` on your laptop and phone, enter it once, and
  that browser is remembered for two years. Only those browsers can change anything; every
  other device can only view. Without it set, *every* device can only view, including yours
  (Claude, through the connector, still can).
- `MCP_SECRET`: becomes part of the connector URL `https://your-domain/mcp/<MCP_SECRET>`.
  Anyone holding that URL can read and edit your tasks, so treat it like a password.
  See [03-connect-claude.md](03-connect-claude.md).

To revoke every trusted device, or a leaked connector URL, change the value and restart
(on Vercel: redeploy).

## APP_TIMEZONE

An IANA name such as `America/Chicago` or `Europe/Berlin`. The website uses your browser's
timezone automatically; this value is used when no browser is involved, i.e. when Claude
reads deadlines or you tell Claude "due Friday at 5".

## GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET

The app asks for **read-only** access to your calendar. Google's console changes its menus
from time to time; the steps are:

1. Go to <https://console.cloud.google.com/>, create a project (any name).
2. **APIs & Services → Library** → search "Google Calendar API" → **Enable**.
3. **APIs & Services → OAuth consent screen** (also shown as "Google Auth Platform"):
   - User type / audience: **External**.
   - Fill in the app name and your email.
   - Add the scope `.../auth/calendar.readonly` (optional here; the app requests it anyway).
   - **Publish the app** ("In production"). If you leave it in "Testing", Google expires the
     connection every 7 days and you would have to reconnect weekly. Publishing a personal app
     needs no review; you will just see an "unverified app" warning once when connecting.
     Click *Advanced → Go to (app name)*.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - Authorized redirect URIs: add exactly
     - `https://your-domain/api/calendar/callback`
     - `http://localhost:5173/api/calendar/callback` (only if you want it to work locally)
5. Copy the client ID and client secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
6. Restart the app, open **Settings → Google Calendar → Connect** on a trusted device.

The redirect URI is built from `ORIGIN` (on Vercel, from the address you opened the app at),
so that must match the domain you registered.
The Google tokens are stored in your MongoDB (`settings` collection), not in the browser.
