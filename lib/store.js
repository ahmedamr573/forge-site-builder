// Simple file-based storage. Good for an agency with dozens/hundreds of client sites.
// Layout: DATA_DIR/projects/<id>/project.json, versions/<n>.html, forms.jsonl
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const DATA_DIR = path.resolve(process.env.DATA_DIR || "./data");
const PROJECTS = path.join(DATA_DIR, "projects");
fs.mkdirSync(PROJECTS, { recursive: true });

const cache = new Map(); // id -> project

// Change listeners (used by the GitHub backup to know when to save)
const listeners = new Set();
export function onChange(fn) { listeners.add(fn); }
function changed() { for (const fn of listeners) fn(); }

function dir(id) {
  if (!/^[a-z0-9]{12}$/.test(id)) throw new Error("bad id");
  return path.join(PROJECTS, id);
}

function writeAtomic(file, data) {
  const tmp = file + "." + crypto.randomBytes(4).toString("hex") + ".tmp";
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
  changed();
}

function load() {
  for (const id of fs.readdirSync(PROJECTS)) {
    const f = path.join(PROJECTS, id, "project.json");
    if (fs.existsSync(f)) cache.set(id, JSON.parse(fs.readFileSync(f, "utf8")));
  }
}
load();

function save(p) {
  p.updatedAt = new Date().toISOString();
  cache.set(p.id, p);
  writeAtomic(path.join(dir(p.id), "project.json"), JSON.stringify(p, null, 2));
  return p;
}

export function slugify(s) {
  return String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "site";
}

export function listProjects() {
  return [...cache.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getProject(id) {
  return cache.get(id) || null;
}

export function createProject({ name, client, brief }) {
  const id = crypto.randomBytes(6).toString("hex");
  let slug = slugify(name), n = 2;
  while (listProjects().some((p) => p.slug === slug)) slug = `${slugify(name)}-${n++}`;
  fs.mkdirSync(path.join(dir(id), "versions"), { recursive: true });
  return save({
    id, name, client: client || "", brief: brief || "", slug,
    customDomains: [], versions: [], chat: [],
    publishedVersion: null, createdAt: new Date().toISOString(),
  });
}

export function updateProject(id, patch) {
  const p = getProject(id);
  if (!p) return null;
  Object.assign(p, patch);
  return save(p);
}

export function deleteProject(id) {
  fs.rmSync(dir(id), { recursive: true, force: true });
  cache.delete(id);
  changed();
}

export function addVersion(id, html, note) {
  const p = getProject(id);
  const n = (p.versions.at(-1)?.n || 0) + 1;
  writeAtomic(path.join(dir(id), "versions", `${n}.html`), html);
  p.versions.push({ n, note: String(note || "").slice(0, 200), at: new Date().toISOString() });
  save(p);
  return n;
}

export function getVersionHtml(id, n) {
  const f = path.join(dir(id), "versions", `${Number(n)}.html`);
  return fs.existsSync(f) ? fs.readFileSync(f, "utf8") : null;
}

export function latestHtml(id) {
  const p = getProject(id);
  const n = p?.versions.at(-1)?.n;
  return n ? getVersionHtml(id, n) : null;
}

export function findBySlug(slug) {
  return listProjects().find((p) => p.slug === slug) || null;
}

export function findByDomain(domain) {
  domain = domain.toLowerCase().replace(/^www\./, "");
  return listProjects().find((p) => p.customDomains.some((d) => d.replace(/^www\./, "") === domain)) || null;
}

export function addFormSubmission(id, data) {
  fs.appendFileSync(path.join(dir(id), "forms.jsonl"), JSON.stringify({ at: new Date().toISOString(), data }) + "\n");
  changed();
}

export function getFormSubmissions(id) {
  const f = path.join(dir(id), "forms.jsonl");
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)).reverse();
}

// ---------- Design skills (SKILL.md style guides imported from GitHub or pasted) ----------
const SKILLS = path.join(DATA_DIR, "skills");
fs.mkdirSync(SKILLS, { recursive: true });

export function listSkills() {
  return fs.readdirSync(SKILLS).filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(SKILLS, f), "utf8")))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getSkill(id) {
  if (!/^[a-z0-9]{12}$/.test(id)) return null;
  const f = path.join(SKILLS, `${id}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null;
}

export function saveSkill({ id, name, description, source, content, isDefault, builtin }) {
  const s = {
    id: id || crypto.randomBytes(6).toString("hex"), builtin: !!builtin,
    name: String(name).slice(0, 100), description: String(description || "").slice(0, 500),
    source: source || "", content: String(content), isDefault: !!isDefault,
    createdAt: new Date().toISOString(),
  };
  writeAtomic(path.join(SKILLS, `${s.id}.json`), JSON.stringify(s, null, 2));
  return s;
}

export function updateSkill(id, patch) {
  const s = getSkill(id);
  if (!s) return null;
  for (const k of ["name", "isDefault"]) if (k in patch) s[k] = patch[k];
  writeAtomic(path.join(SKILLS, `${id}.json`), JSON.stringify(s, null, 2));
  return s;
}

export function deleteSkill(id) {
  if (getSkill(id)) { fs.rmSync(path.join(SKILLS, `${id}.json`)); changed(); }
  for (const p of listProjects()) if (p.skillIds?.includes(id)) updateProject(p.id, { skillIds: p.skillIds.filter((x) => x !== id) });
}

// Sync skills bundled in the repo's skills/ folder. The "Default" toggle you set in the UI is kept.
export function syncBundledSkills(bundled) {
  const keep = new Set();
  for (const b of bundled) {
    const id = crypto.createHash("sha1").update(b.file).digest("hex").slice(0, 12);
    keep.add(id);
    const existing = getSkill(id);
    saveSkill({ id, name: b.name, description: b.description, content: b.content, source: `built-in: ${b.file}`,
      builtin: true, isDefault: existing ? existing.isDefault : b.isDefault });
  }
  for (const s of listSkills()) if (s.builtin && !keep.has(s.id)) deleteSkill(s.id);
  return keep.size;
}
