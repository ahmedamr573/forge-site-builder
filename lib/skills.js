import fs from "node:fs";
import path from "node:path";
// Import a skill (SKILL.md) from GitHub, and parse its frontmatter.
const MAX_BYTES = 200_000;
const ALLOWED_HOSTS = new Set(["github.com", "raw.githubusercontent.com", "gist.githubusercontent.com"]);

// github.com/o/r/blob/branch/path/SKILL.md -> raw; github.com/o/r/tree/branch/dir -> raw .../dir/SKILL.md
export function toRawUrls(input) {
  let u;
  try { u = new URL(String(input).trim()); } catch { throw new Error("That isn't a valid link"); }
  if (u.protocol !== "https:" || !ALLOWED_HOSTS.has(u.hostname)) throw new Error("Only GitHub links are supported (or paste the text instead)");
  if (u.hostname !== "github.com") return [u.toString()];
  const [owner, repo, kind, branch, ...rest] = u.pathname.split("/").filter(Boolean);
  if (!owner || !repo) throw new Error("Link to a SKILL.md file or a skill folder on GitHub");
  const raw = (b, p) => `https://raw.githubusercontent.com/${owner}/${repo}/${b}/${p}`;
  if (kind === "blob" && branch) return [raw(branch, rest.join("/"))];
  if (kind === "tree" && branch) { const dir = rest.join("/"); return [raw(branch, (dir ? dir + "/" : "") + "SKILL.md")]; }
  // bare repo link: try a root SKILL.md on common branches
  return ["main", "master"].map((b) => raw(b, "SKILL.md"));
}

export function parseSkill(text) {
  let name = "", description = "", isDefault = false, body = text;
  const m = text.match(/^---\s*\n([\s\S]*?)\n---\s*\n?/);
  if (m) {
    body = text.slice(m[0].length);
    for (const line of m[1].split("\n")) {
      const kv = line.match(/^(name|description|default):\s*(.*)$/);
      if (!kv) continue;
      const v = kv[2].trim().replace(/^["']|["']$/g, "");
      if (kv[1] === "name") name = v; else if (kv[1] === "description") description = v; else isDefault = v === "true";
    }
  }
  if (!name) name = (body.match(/^#\s+(.+)$/m) || [])[1] || "Imported skill";
  return { name: name.trim(), description: description.trim(), content: body.trim(), isDefault };
}

// Load skills that ship with the app: skills/<name>/SKILL.md or skills/<name>.md
export function loadBundledSkills(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    let file = null;
    if (entry.isDirectory() && fs.existsSync(path.join(dir, entry.name, "SKILL.md"))) file = path.join(entry.name, "SKILL.md");
    else if (entry.isFile() && entry.name.endsWith(".md") && entry.name.toLowerCase() !== "readme.md") file = entry.name;
    if (!file) continue;
    const text = fs.readFileSync(path.join(dir, file), "utf8");
    if (text.length > MAX_BYTES) continue;
    out.push({ ...parseSkill(text), file: "skills/" + file.replace(/\\/g, "/") });
  }
  return out;
}

export async function fetchSkill(url) {
  let lastErr;
  for (const raw of toRawUrls(url)) {
    const r = await fetch(raw, { redirect: "follow", signal: AbortSignal.timeout(15000) });
    if (!r.ok) { lastErr = new Error(`GitHub returned ${r.status} for ${raw}`); continue; }
    const text = await r.text();
    if (text.length > MAX_BYTES) throw new Error("That file is too large to be a skill");
    return { ...parseSkill(text), source: raw };
  }
  throw lastErr || new Error("Couldn't download that skill");
}
