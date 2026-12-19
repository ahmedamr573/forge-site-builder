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

## Forge Lite: free, no server, no card (recommended)

`docs/index.html` is a complete builder that runs in your browser. It's hosted free on GitHub Pages:
- AI: Google Gemini (free key), called straight from your browser
- Storage: your private `forge-data` GitHub repo, so it works on any device
- Client sites: published to GitHub Pages (`https://<you>.github.io/site-<client>/`)
- Contact-form leads: emailed to you via FormSubmit (set your email in Settings)

Setup (one time):
1. Make this repo **public** (Settings → General → Danger Zone → Change visibility). It contains no keys.
2. **Settings → Pages**: Source **Deploy from a branch**, Branch **main**, folder **/docs**, then **Save**.
3. Open `https://<your-username>.github.io/forge-site-builder/` and enter your Gemini key and GitHub token in Settings. They're stored only in that browser.

---

## Put it online for FREE (no card)

How the free setup works:
- **Forge runs on Render's free plan.** That's your builder. It sleeps when unused and takes ~1 minute to wake up.
- **Client sites are published to GitHub Pages** (free, always on, fast): `https://<your-username>.github.io/site-<client>/`. That's the link you send clients.
- **All your projects are backed up to a private GitHub repo** (`forge-data`), so nothing is lost when the free server restarts.

### Step 1: three keys
1. **GitHub token** (lets Forge publish sites and save backups):
   GitHub → profile picture → **Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token (classic)**.
   Note: `forge`, Expiration: **No expiration**, tick the **`repo`** box, then **Generate token**. Copy it (starts with `ghp_`).
2. **Free AI key**: https://aistudio.google.com/apikey, then **Create API key**.
3. **Admin password**: make one up. You'll log in to Forge with it.

### Step 2: deploy
1. Open https://dashboard.render.com/select-repo?type=blueprint (sign up with GitHub, no card needed for the free plan).
2. Pick **forge-site-builder**, then **Connect**.
3. Fill in `ADMIN_PASSWORD`, `FORGE_GITHUB_TOKEN` (the `ghp_` token), and `GEMINI_API_KEY`, then tap **Apply**.
4. Wait ~5 minutes and open the link Render shows (`https://forge-xxxx.onrender.com`).

### Step 3: show a client
Build a site, tap **Publish**, then **Publish tab → Copy link**. Send the `github.io` link to your client. The first publish of a new site can take 1–2 minutes to go live.

### When a client approves (charging e.g. $50/month)
Add their domain in **Publish → Client's own domain** (main domain first, e.g. `bellasbakery.com`) and tap **Publish** again. Then at their registrar, set `www` as a CNAME to `<your-username>.github.io` and point `@` at GitHub's four A records (shown in the editor). HTTPS is automatic and hosting stays free for you.

Want Forge itself always on (no 1-minute wake-up)? Switch the Render service to the Starter plan (~$7/month) in its settings. Nothing else changes.

---

## Free hosting without a card: Hugging Face Spaces

If Render asks for a card, use Hugging Face instead (free, no card):
1. Sign up at https://huggingface.co/join
2. **New Space** (https://huggingface.co/new-space): name `forge`, SDK **Docker**, template **Blank**, visibility **Private**, then **Create Space**.
3. **Settings → Variables and secrets → New secret**, five times: `ADMIN_PASSWORD`, `SESSION_SECRET`, `FORGE_GITHUB_TOKEN`, `AI_PROVIDER` (= `gemini`), `GEMINI_API_KEY`.
4. **Files → + Add file → Create a new file**, name it `Dockerfile`, paste the contents of [`deploy/huggingface/Dockerfile`](deploy/huggingface/Dockerfile), then **Commit**.
5. Wait for "Running", then open your builder at **`https://<your-hf-username>-forge.hf.space`**.

To get code updates from GitHub later: Space **Settings → Factory rebuild**.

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
| `FORGE_GITHUB_TOKEN` | GitHub token (classic, `repo` scope): publishes client sites to GitHub Pages and backs up all data to a private `forge-data` repo |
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
lib/github.js     GitHub Pages publishing + data backup
lib/skills.js     import SKILL.md files from GitHub, load skills/ folder
skills/           built-in design skills (loaded at startup)
lib/auth.js       password login, signed cookie
public/           dashboard, editor, login UI
Dockerfile, docker-compose.yml, Caddyfile   deployment
```
