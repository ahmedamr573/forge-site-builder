# Forge: AI website builder + hosting for your clients

Describe a client's business, and Claude builds the website. You refine it by chatting, publish with one click, and point the client's domain at it. HTTPS is automatic.

**Features**
- **Dashboard** of all client sites with live thumbnails and status (Live / Draft)
- **AI builder**: give it a brief, watch the site stream in live, then ask for changes ("add a pricing section", "make it more premium")
- **Desktop / tablet / mobile preview**
- **Version history**: view, restore, or download any version as HTML
- **Code tab**: edit the HTML by hand
- **One-click publish** of any version, and unpublish
- **Hosting** on a free address (`clientname.youragency.com`) and/or the **client's own domain**, with automatic HTTPS
- **Contact forms work out of the box**: submissions show in the **Leads** tab
- Password-protected admin, sandboxed previews

---

## Put it online in ~10 minutes (Render, no server to manage)

You get a permanent address like `https://forge-abc1.onrender.com`. You build sites there from any browser, and you send clients links like `https://forge-abc1.onrender.com/s/bellas-bakery`.

1. Create a free account at https://render.com and sign in with GitHub.
2. Click **New → Blueprint**, pick this repository, and click **Apply**. Render reads `render.yaml`.
3. Fill in the two secret values it asks for:
   - `ADMIN_PASSWORD`: the password you'll use to log in
   - `GEMINI_API_KEY`: a free key from https://aistudio.google.com/apikey (or change `AI_PROVIDER` and add a Claude or Kimi key instead)
4. Wait for the deploy to finish (about 3–5 minutes), then open the URL Render shows and log in.
5. Build a site, click **Publish**, then **Publish tab → Copy link**, and send that link to your client.

Cost: the blueprint uses Render's Starter plan (about $7/month), because the free plan has no permanent disk and would lose your sites on every restart.
Later, you can point your own domain at it (Render → Settings → Custom Domains) and attach clients' domains the same way.

**Railway alternative:** New Project → Deploy from GitHub repo, then add a Volume mounted at `/data` and set the same variables (plus a long random `SESSION_SECRET`).

---

## Run it on your computer

Requires Node 20+.

```bash
npm install
cp .env.example .env        # then fill in ANTHROPIC_API_KEY and ADMIN_PASSWORD
node --env-file=.env server.js
```

Open http://localhost:3000 and sign in with your `ADMIN_PASSWORD`.
Get an API key at https://console.anthropic.com (Settings, API Keys), or use Kimi K3: see `AI_PROVIDER` in `.env.example`.

Published sites are available locally at `http://localhost:3000/s/<slug>`.

### Design skills (make the AI design your way)
Click **✦ Design skills** on the dashboard to add style guides the AI follows on every build:
- **Import from GitHub**: paste a link to a `SKILL.md` file or a skill folder, copied from your browser so the branch name is right. For example, Anthropic's visual-design skill:
  `https://github.com/anthropics/skills/tree/main/skills/frontend-design`
- **Paste your own**: your brand rules, favorite fonts, layouts, tone of voice.
- **Put skills in the `skills/` folder** of this repo (e.g. `skills/my-style/SKILL.md`). They load automatically on every start. You can upload them straight through GitHub's website, and Render redeploys on its own. Forge ships with `skills/agency-design`, a house style for premium, non-template client sites.
- Tick **Default** to switch a skill on for every new site. In the editor, use **✦ Skills → Change** to pick skills for each site.

Skills written for coding agents (like the process skills in `levnikolaevich/claude-code-skills`) can be imported too. Forge tells the AI to use only their design and UX guidance and ignore their workflow instructions. Skills that describe visual style have much more effect on how a site looks.

### Build sites for free
You don't have to pay for AI. Set one of these in `.env` (full examples in `.env.example`):

| Option | Setup | Catch |
|---|---|---|
| **Google Gemini** (`AI_PROVIDER=gemini`) | Free key from aistudio.google.com | Daily/minute limits; on the free tier Google may use prompts to improve its products |
| **OpenRouter free models** (`AI_PROVIDER=openrouter`) | Free key from openrouter.ai, pick a model ending in `:free` | Rate limited; free model list changes over time |
| **Ollama** (`AI_PROVIDER=ollama`) | Install Ollama, `ollama pull qwen3-coder` | Runs on your machine; needs a decent computer (16GB+ RAM) and is slower |

Free models usually design less polished sites than paid ones. A good workflow: build free drafts, then switch to a paid model for the final polish on client work.

---

## Advanced: your own server with client domains (a $5–10/mo VPS)

This setup gives you `app.youragency.com` (your builder), `<client>.youragency.com` (free client addresses), and any client's own domain, all with automatic HTTPS via Caddy.

1. **Get a server** (Hetzner, DigitalOcean, Vultr, Lightsail…) running Ubuntu, and install Docker:
   `curl -fsSL https://get.docker.com | sh`
2. **DNS for your agency domain** (e.g. `youragency.com`):
   - `A` record `app` pointing to your server IP
   - `A` record `*` (wildcard) pointing to your server IP
3. **Copy this folder to the server**, then:
   ```bash
   cp .env.example .env    # fill in all values: APP_HOST, BASE_DOMAIN, ACME_EMAIL, keys, password
   docker compose up -d --build
   ```
4. Visit `https://app.youragency.com` and sign in.

### Putting a client on their own domain
1. In the editor, open **Publish**, add `theirdomain.com` and `www.theirdomain.com`, then save.
2. At the client's registrar (GoDaddy, Namecheap, Cloudflare…):
   - `www`: `CNAME` to `app.youragency.com`
   - `@` (root): `A` record to your server IP
3. Visit the domain. Caddy fetches a certificate automatically on the first request. It only issues certificates for domains attached to a site in Forge, so nobody can abuse it.

> Cloudflare users: set the records to "DNS only" (grey cloud) at first, so the certificate can be issued.

### Backups
All data (sites, versions, leads) lives in the `forge-data` Docker volume (`/data`). Back it up with:
```bash
docker compose cp forge:/data ./backup-$(date +%F)
```

### Other hosts (Railway, Render, Fly.io)
The Dockerfile works as-is. Mount a persistent volume at `/data` and set the env vars, always including a fixed `SESSION_SECRET` so logins survive restarts. Sites are served at `/s/<slug>`. For custom domains, add each domain in the host's dashboard as well as in Forge. Their platform handles HTTPS, so you don't need Caddy.

---

## Settings (`.env`)

| Variable | Purpose |
|---|---|
| `AI_PROVIDER` | `claude` (default), `kimi`, `gemini`, `openrouter`, `ollama`, or `openai-compatible` |
| `ANTHROPIC_API_KEY` | Claude API key (when using Claude) |
| `MOONSHOT_API_KEY` / `GEMINI_API_KEY` / `OPENROUTER_API_KEY` | Key for the chosen provider |
| `AI_MODEL` / `AI_BASE_URL` / `AI_API_KEY` | Model, endpoint and key for Kimi or other OpenAI-compatible APIs (Kimi defaults: `kimi-k3`, `https://api.moonshot.ai/v1`) |
| `AI_MAX_TOKENS` | Max output for non-Claude models (default 32000) |
| `ADMIN_PASSWORD` | Password for the dashboard (required) |
| `SESSION_SECRET` | Random string that keeps logins valid across restarts |
| `APP_HOST` | Domain of the builder dashboard, e.g. `app.youragency.com` |
| `BASE_DOMAIN` | Gives free client addresses as `<slug>.BASE_DOMAIN` |
| `ACME_EMAIL` | Email for Let's Encrypt (Caddy) |
| `CLAUDE_MODEL` | Claude model, default `claude-opus-5-5` |
| `CLAUDE_EFFORT` | Claude only: `low` / `medium` (default) / `high`. Higher means better design, but slower and more costly |

Cost: each generation or edit is roughly one full page of HTML output, typically a few cents to ~$0.50 depending on site size and effort.

## Project layout
```
server.js         routes: admin, API, hosting by domain, forms, Caddy TLS check
lib/ai.js         AI prompt + streaming generation (Claude, Kimi, or OpenAI-compatible)
lib/store.js      file-based storage (data/projects/<id>/…, data/skills/)
lib/skills.js     import SKILL.md files from GitHub, load skills/ folder
skills/           built-in design skills (loaded at startup)
lib/auth.js       password login, signed cookie
public/           dashboard, editor, login UI
Dockerfile, docker-compose.yml, Caddyfile   deployment
```
