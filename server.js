import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as github from "./lib/github.js";
import { generateSite, aiKeyConfigured, PROVIDER, MODEL } from "./lib/ai.js";
import { fetchSkill, parseSkill, loadBundledSkills } from "./lib/skills.js";
import { checkPassword, setSession, clearSession, requireAuth } from "./lib/auth.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(process.env.DATA_DIR || "./data");
const FORGE_URL = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/$/, "");

// Restore data from the GitHub backup BEFORE the store loads it (free hosts have no permanent disk)
if (github.enabled) {
  try { await github.restoreData(DATA_DIR); console.log("Restored data from GitHub backup"); }
  catch (e) { console.error("GitHub restore failed:", e.message); process.exit(1); }
}
const store = await import("./lib/store.js");
store.onChange(github.scheduleBackup);
const PORT = Number(process.env.PORT || 3000);
const APP_HOST = (process.env.APP_HOST || "").toLowerCase();       // e.g. app.youragency.com
const BASE_DOMAIN = (process.env.BASE_DOMAIN || "").toLowerCase(); // e.g. youragency.com -> <slug>.youragency.com
const SECURE = process.env.NODE_ENV === "production";

const bundledCount = store.syncBundledSkills(loadBundledSkills(path.join(here, "skills")));

const app = express();
app.set("trust proxy", true);
app.disable("x-powered-by");

// ---------- helpers ----------
const FORM_SCRIPT = (slug, base = "") => `<script>(function(){document.addEventListener("submit",async function(e){var f=e.target;if(!(f instanceof HTMLFormElement)||f.getAttribute("action"))return;e.preventDefault();var b=f.querySelector("[type=submit],button:not([type])");if(b)b.disabled=true;var d={};new FormData(f).forEach(function(v,k){d[k]=String(v)});try{var r=await fetch("${base}/__forms/${slug}",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)});if(!r.ok)throw 0;f.reset();if(b)b.disabled=false;var t=document.createElement("div");t.style.cssText="padding:1.5rem;text-align:center;font:inherit";t.innerHTML='<strong>Thank you!</strong><br>We received your message and will be in touch soon.<br><button type="button" style="margin-top:1rem;padding:.7rem 1.2rem;border-radius:8px;border:1px solid currentColor;background:transparent;color:inherit;font:inherit;cursor:pointer">Send another request</button>';f.style.display="none";f.parentNode.insertBefore(t,f.nextSibling);t.querySelector("button").onclick=function(){t.remove();f.style.display="";var x=f.querySelector("input,textarea");if(x)x.focus()}}catch(_){if(b)b.disabled=false;alert("Sorry, something went wrong. Please try again.")}})})();</script>`;

function withFormHandler(html, slug, base = "") {
  const s = FORM_SCRIPT(slug, base);
  return /<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, s + "</body>") : html + s;
}

function hostingInfo(p, req) {
  const origin = `${req.protocol}://${req.get("host")}`;
  return {
    pathUrl: `${origin}/s/${p.slug}`,
    subdomainUrl: BASE_DOMAIN ? `https://${p.slug}.${BASE_DOMAIN}` : null,
    customUrls: p.customDomains.map((d) => `https://${d}`),
    dnsTarget: APP_HOST || req.get("host"),
    github: github.enabled,
    githubHost: github.ownerSync() ? `${github.ownerSync().toLowerCase()}.github.io` : null,
    pagesUrl: p.publishedVersion ? p.pagesUrl || null : null,
  };
}

function sendSite(res, p, { sandbox } = {}) {
  const html = p.publishedVersion && store.getVersionHtml(p.id, p.publishedVersion);
  if (!html) return res.status(404).type("html").send("<h1>This site isn't published yet.</h1>");
  res.set("Cache-Control", "public, max-age=60");
  // When served on the builder's own domain, sandbox it so site scripts can't touch the admin.
  if (sandbox) res.set("Content-Security-Policy", "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals");
  res.type("html").send(withFormHandler(html, p.slug));
}

function siteForHost(host) {
  if (!host || host === APP_HOST || host === "localhost" || /^[\d.]+$/.test(host)) return null;
  if (BASE_DOMAIN && host.endsWith("." + BASE_DOMAIN)) {
    const sub = host.slice(0, -(BASE_DOMAIN.length + 1));
    if (sub && !sub.includes(".") && sub !== "app" && sub !== "www") return store.findBySlug(sub);
  }
  return store.findByDomain(host);
}

// ---------- public: form submissions (works from any host) ----------
app.options("/__forms/:slug", (req, res) => {
  res.set({ "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type" }).sendStatus(204);
});
app.post("/__forms/:slug", express.json({ limit: "32kb" }), (req, res) => {
  res.set("Access-Control-Allow-Origin", "*");
  const p = store.findBySlug(req.params.slug);
  if (!p || typeof req.body !== "object") return res.status(404).json({ ok: false });
  const data = {};
  for (const [k, v] of Object.entries(req.body).slice(0, 30)) data[String(k).slice(0, 100)] = String(v).slice(0, 5000);
  if (data._gotcha || data.website_url_hp) return res.json({ ok: true }); // honeypot
  store.addFormSubmission(p.id, data);
  res.json({ ok: true });
});

// ---------- Caddy on-demand TLS check: only issue certs for domains we host ----------
app.get("/__caddy/ask", (req, res) => {
  const d = String(req.query.domain || "").toLowerCase();
  const ok = d === APP_HOST || !!siteForHost(d);
  res.sendStatus(ok ? 200 : 404);
});

app.get("/healthz", (req, res) => res.send("ok"));

// ---------- hosted client sites by Host header (subdomain or custom domain) ----------
app.use((req, res, next) => {
  const p = siteForHost(req.hostname?.toLowerCase());
  if (!p) return next();
  if (req.method !== "GET" && req.method !== "HEAD") return res.sendStatus(405);
  if (req.path === "/robots.txt") return res.type("text").send("User-agent: *\nAllow: /\n");
  return sendSite(res, p);
});

// ---------- hosted sites by path on the builder domain: /s/<slug> ----------
app.get("/s/:slug", (req, res) => {
  const p = store.findBySlug(req.params.slug);
  if (!p) return res.status(404).send("Not found");
  sendSite(res, p, { sandbox: true });
});

// ---------- auth ----------
app.get("/login", (req, res) => res.sendFile(path.join(here, "public/login.html")));
app.post("/login", express.urlencoded({ extended: false }), (req, res) => {
  if (!checkPassword(req.body.password)) return res.redirect("/login?error=1");
  setSession(res, SECURE);
  res.redirect("/");
});
app.post("/logout", (req, res) => { clearSession(res); res.redirect("/login"); });

app.use("/assets", express.static(path.join(here, "public/assets")));

// Everything below needs login
app.use(requireAuth);
app.use(express.json({ limit: "5mb" }));

app.get("/", (req, res) => res.sendFile(path.join(here, "public/index.html")));
app.get("/p/:id", (req, res) => res.sendFile(path.join(here, "public/editor.html")));

// Preview a version (sandboxed so it can't touch the admin)
app.get("/preview/:id/:n", (req, res) => {
  const p = store.getProject(req.params.id);
  const html = p && store.getVersionHtml(p.id, req.params.n);
  if (!html) return res.status(404).send("Not found");
  res.set("Content-Security-Policy", "sandbox allow-scripts allow-forms allow-popups allow-modals");
  res.type("html").send(withFormHandler(html, p.slug));
});

// ---------- API ----------
const getP = (req, res) => {
  const p = store.getProject(req.params.id);
  if (!p) res.status(404).json({ error: "Project not found" });
  return p;
};

app.get("/api/projects", (req, res) => {
  res.json(store.listProjects().map((p) => ({ ...p, chat: undefined, hosting: hostingInfo(p, req) })));
});

app.post("/api/projects", (req, res) => {
  const { name, client, brief } = req.body || {};
  if (!name?.trim()) return res.status(400).json({ error: "Name is required" });
  const p = store.createProject({ name: name.trim(), client, brief });
  // New sites start with the skills you marked as default
  res.json(store.updateProject(p.id, { skillIds: store.listSkills().filter((k) => k.isDefault).map((k) => k.id) }));
});

app.get("/api/projects/:id", (req, res) => {
  const p = getP(req, res); if (!p) return;
  res.json({ ...p, hosting: hostingInfo(p, req) });
});

app.patch("/api/projects/:id", (req, res) => {
  const p = getP(req, res); if (!p) return;
  const patch = {};
  for (const k of ["name", "client", "brief"]) if (typeof req.body[k] === "string") patch[k] = req.body[k];
  if (typeof req.body.slug === "string") {
    const slug = store.slugify(req.body.slug);
    const taken = store.findBySlug(slug);
    if (taken && taken.id !== p.id) return res.status(400).json({ error: "That address is already used by another site" });
    patch.slug = slug;
  }
  if (Array.isArray(req.body.skillIds)) patch.skillIds = req.body.skillIds.filter((sid) => store.getSkill(String(sid)));
  if (Array.isArray(req.body.customDomains)) {
    const domains = [...new Set(req.body.customDomains.map((d) => String(d).trim().toLowerCase()
      .replace(/^https?:\/\//, "").replace(/\/.*$/, "")).filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)))];
    for (const d of domains) {
      const other = store.findByDomain(d);
      if (other && other.id !== p.id) return res.status(400).json({ error: `${d} is already attached to ${other.name}` });
    }
    patch.customDomains = domains;
  }
  const updated = store.updateProject(p.id, patch);
  res.json({ ...updated, hosting: hostingInfo(updated, req) });
});

app.delete("/api/projects/:id", (req, res) => {
  const p = getP(req, res); if (!p) return;
  store.deleteProject(p.id);
  res.json({ ok: true });
});

const running = new Set();

// Generate / edit with AI. Streams Server-Sent Events: {t:"delta",d}, {t:"done",version}, {t:"error",error}
app.post("/api/projects/:id/generate", async (req, res) => {
  const p = getP(req, res); if (!p) return;
  const prompt = String(req.body?.prompt || "").trim();
  if (!prompt) return res.status(400).json({ error: "Tell the AI what to build or change" });
  if (running.has(p.id)) return res.status(409).json({ error: "Already generating for this site" });
  running.add(p.id);

  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", "X-Accel-Buffering": "no" });
  res.flushHeaders();
  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
  const ac = new AbortController();
  res.on("close", () => { if (!res.writableFinished) ac.abort(); });
  const ping = setInterval(() => res.write(": ping\n\n"), 15000);

  try {
    const baseVersion = Number(req.body.baseVersion) || p.versions.at(-1)?.n;
    const currentHtml = baseVersion ? store.getVersionHtml(p.id, baseVersion) : null;
    const skills = (p.skillIds || []).map(store.getSkill).filter(Boolean);
    const { html, stopReason } = await generateSite({
      project: p, currentHtml, request: prompt, signal: ac.signal, skills,
      onDelta: (d) => send({ t: "delta", d }),
    });
    const version = store.addVersion(p.id, html, prompt);
    store.updateProject(p.id, { chat: [...p.chat, { role: "user", text: prompt, version, at: new Date().toISOString() }].slice(-50) });
    send({ t: "done", version, truncated: stopReason === "max_tokens" });
  } catch (err) {
    if (!ac.signal.aborted) {
      console.error("generate failed:", err);
      send({ t: "error", error: err?.status === 401 ? "Invalid AI API key" : err?.message || "Generation failed" });
    }
  } finally {
    clearInterval(ping);
    running.delete(p.id);
    res.end();
  }
});

// Save hand-edited HTML as a new version
app.put("/api/projects/:id/html", (req, res) => {
  const p = getP(req, res); if (!p) return;
  const html = String(req.body?.html || "");
  if (!html.trim()) return res.status(400).json({ error: "Empty HTML" });
  res.json({ version: store.addVersion(p.id, html, req.body.note || "Manual code edit") });
});

app.post("/api/projects/:id/restore", (req, res) => {
  const p = getP(req, res); if (!p) return;
  const html = store.getVersionHtml(p.id, req.body?.version);
  if (!html) return res.status(404).json({ error: "Version not found" });
  res.json({ version: store.addVersion(p.id, html, `Restored v${req.body.version}`) });
});

app.post("/api/projects/:id/publish", async (req, res) => {
  const p = getP(req, res); if (!p) return;
  const version = Number(req.body?.version) || p.versions.at(-1)?.n;
  if (!version || !store.getVersionHtml(p.id, version)) return res.status(400).json({ error: "Nothing to publish yet" });
  let pagesUrl = p.pagesUrl || null, warning = null;
  if (github.enabled) {
    try {
      const html = withFormHandler(store.getVersionHtml(p.id, version), p.slug, FORGE_URL || `${req.protocol}://${req.get("host")}`);
      pagesUrl = await github.publishToPages({ slug: p.slug, html, name: p.name, domain: p.customDomains[0] });
    } catch (e) {
      console.error("GitHub Pages publish failed:", e.message);
      warning = `Published here, but GitHub Pages failed: ${e.message}`;
    }
  }
  const updated = store.updateProject(p.id, { publishedVersion: version, publishedAt: new Date().toISOString(), pagesUrl });
  res.json({ ...updated, hosting: hostingInfo(updated, req), warning });
});

app.post("/api/projects/:id/unpublish", async (req, res) => {
  const p = getP(req, res); if (!p) return;
  if (github.enabled && p.pagesUrl) await github.takeDownFromPages({ slug: p.slug }).catch((e) => console.error("takedown failed:", e.message));
  res.json(store.updateProject(p.id, { publishedVersion: null }));
});

app.get("/api/projects/:id/versions/:n/html", (req, res) => {
  const p = getP(req, res); if (!p) return;
  const html = store.getVersionHtml(p.id, req.params.n);
  if (!html) return res.status(404).send("Not found");
  if (req.query.download) res.attachment(`${p.slug}-v${req.params.n}.html`);
  res.type(req.query.download ? "html" : "text").send(html);
});

// ---------- design skills ----------
app.get("/api/skills", (req, res) => res.json(store.listSkills()));

app.post("/api/skills", async (req, res) => {
  try {
    const { url, content, name } = req.body || {};
    let skill;
    if (url) skill = await fetchSkill(url);
    else if (content?.trim()) skill = { ...parseSkill(content), source: "pasted" };
    else return res.status(400).json({ error: "Give a GitHub link or paste the skill text" });
    if (name?.trim()) skill.name = name.trim();
    if (!skill.content) return res.status(400).json({ error: "That skill is empty" });
    res.json(store.saveSkill(skill));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch("/api/skills/:sid", (req, res) => {
  const s = store.updateSkill(req.params.sid, { ...(typeof req.body.isDefault === "boolean" && { isDefault: req.body.isDefault }), ...(req.body.name && { name: String(req.body.name).slice(0, 100) }) });
  s ? res.json(s) : res.status(404).json({ error: "Not found" });
});

app.delete("/api/skills/:sid", (req, res) => {
  if (store.getSkill(req.params.sid)?.builtin) return res.status(400).json({ error: "This skill comes from the skills/ folder. Remove the file there instead." });
  store.deleteSkill(req.params.sid);
  res.json({ ok: true });
});

app.get("/api/projects/:id/forms", (req, res) => {
  const p = getP(req, res); if (!p) return;
  res.json(store.getFormSubmissions(p.id));
});

// Save the latest backup before the host stops the server
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, async () => { await github.flushBackup(); process.exit(0); });

app.listen(PORT, () => {
  console.log(`Forge running on http://localhost:${PORT}`);
  if (!process.env.ADMIN_PASSWORD) console.warn("WARNING: set ADMIN_PASSWORD or you can't log in.");
  console.log(`AI: ${PROVIDER} / ${MODEL} · ${bundledCount} built-in skill(s) loaded from skills/`);
  console.log(github.enabled ? "GitHub: publishing to GitHub Pages + backing up data" : "GitHub: off (set FORGE_GITHUB_TOKEN to enable free hosting + backups)");
  if (!aiKeyConfigured()) console.warn("WARNING: no API key set for the AI provider; generation will fail.");
});
