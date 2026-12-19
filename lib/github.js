// GitHub integration (optional, enabled by FORGE_GITHUB_TOKEN):
//  - publish each client site to its own GitHub Pages repo: https://<owner>.github.io/site-<slug>/
//  - back up all Forge data to a private repo, so free hosts with no disk lose nothing
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";

const run = promisify(execFile);
const TOKEN = process.env.FORGE_GITHUB_TOKEN || "";
const API = process.env.GITHUB_API_URL || "https://api.github.com";
const GIT_HOST = process.env.GITHUB_GIT_HOST || "https://github.com";
const DATA_REPO = process.env.GITHUB_DATA_REPO || "forge-data";
const SITE_PREFIX = process.env.GITHUB_SITE_PREFIX || "site-";

export const enabled = !!TOKEN;
let owner = process.env.GITHUB_OWNER || "";

async function gh(method, url, body) {
  const r = await fetch(API + url, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
  });
  const data = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) { const e = new Error(`GitHub ${method} ${url}: ${r.status} ${data?.message || ""}`); e.status = r.status; throw e; }
  return data;
}

export function ownerSync() { return owner; }

export async function getOwner() {
  if (!owner) owner = (await gh("GET", "/user")).login;
  return owner;
}

async function ensureRepo(name, { isPrivate, description }) {
  const o = await getOwner();
  try { return await gh("GET", `/repos/${o}/${name}`); }
  catch (e) {
    if (e.status !== 404) throw e;
    return gh("POST", "/user/repos", { name, private: isPrivate, description, auto_init: true });
  }
}

async function putFile(repo, file, content, message) {
  const o = await getOwner();
  let sha;
  try { sha = (await gh("GET", `/repos/${o}/${repo}/contents/${file}`)).sha; } catch (e) { if (e.status !== 404) throw e; }
  await gh("PUT", `/repos/${o}/${repo}/contents/${file}`, { message, content: Buffer.from(content).toString("base64"), ...(sha && { sha }) });
}

// ---------- Publishing client sites to GitHub Pages ----------
export function siteRepoName(slug) { return SITE_PREFIX + slug; }

export async function publishToPages({ slug, html, name, domain }) {
  const o = await getOwner();
  const repo = siteRepoName(slug);
  await ensureRepo(repo, { isPrivate: false, description: `Website: ${name} (built with Forge)` });
  await putFile(repo, "index.html", html, `Publish ${name}`);
  if (domain) await putFile(repo, "CNAME", domain + "\n", "Set custom domain");
  try { await gh("POST", `/repos/${o}/${repo}/pages`, { source: { branch: "main", path: "/" } }); }
  catch (e) { if (e.status !== 409) throw e; } // 409 = Pages already enabled
  if (domain) {
    try { await gh("PUT", `/repos/${o}/${repo}/pages`, { cname: domain, source: { branch: "main", path: "/" } }); } catch { /* CNAME file is enough */ }
  }
  return domain ? `https://${domain}/` : `https://${o.toLowerCase()}.github.io/${repo}/`;
}

export async function takeDownFromPages({ slug }) {
  await putFile(siteRepoName(slug), "index.html",
    `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Offline</title></head><body style="font:18px system-ui;display:grid;place-items:center;height:90vh;color:#666">This site is currently offline.</body></html>`,
    "Take site offline");
}

// ---------- Backing up Forge data to a private repo ----------
let dataDir = null, timer = null, pushing = Promise.resolve();

async function git(...args) { return run("git", args, { cwd: dataDir, maxBuffer: 50 * 1024 * 1024 }); }

export async function restoreData(dir) {
  if (!enabled) return false;
  dataDir = dir;
  const o = await getOwner();
  await ensureRepo(DATA_REPO, { isPrivate: true, description: "Forge backup: client sites, versions and leads (private)" });
  const url = GIT_HOST.startsWith("file:") || GIT_HOST.startsWith("/")
    ? `${GIT_HOST}/${o}/${DATA_REPO}.git` // local testing
    : `${GIT_HOST.replace("://", `://x-access-token:${TOKEN}@`)}/${o}/${DATA_REPO}.git`;
  const hasFiles = fs.existsSync(dir) && fs.readdirSync(dir).length > 0;
  if (!fs.existsSync(path.join(dir, ".git")) && hasFiles) {
    // Existing local data: attach it to the backup repo, keeping local files
    await git("init", "-q", "-b", "main");
    await git("remote", "add", "origin", url);
    await git("fetch", "-q", "--depth", "1", "origin", "main");
    await git("reset", "-q", "origin/main");
  } else if (!fs.existsSync(path.join(dir, ".git"))) {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = dir + ".clone";
    fs.rmSync(tmp, { recursive: true, force: true });
    await run("git", ["clone", "--depth", "1", url, tmp]);
    for (const f of fs.readdirSync(tmp)) fs.renameSync(path.join(tmp, f), path.join(dir, f));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  await git("config", "user.name", "Forge");
  await git("config", "user.email", "forge@users.noreply.github.com");
  return true;
}

export function scheduleBackup() {
  if (!enabled || !dataDir) return;
  clearTimeout(timer);
  timer = setTimeout(() => { pushing = pushing.then(backupNow).catch((e) => console.error("backup failed:", e.message)); }, 3000);
}

async function backupNow() {
  await git("add", "-A");
  const { stdout } = await git("status", "--porcelain");
  if (!stdout.trim()) return;
  await git("commit", "-q", "-m", `Forge backup ${new Date().toISOString()}`);
  await git("push", "-q", "origin", "HEAD");
}

export async function flushBackup() {
  if (!enabled || !dataDir) return;
  clearTimeout(timer);
  await pushing.catch(() => {});
  await backupNow().catch((e) => console.error("final backup failed:", e.message));
}
