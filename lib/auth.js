// Single-owner login (you, the agency). Password from ADMIN_PASSWORD, signed cookie session.
import crypto from "node:crypto";

const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const COOKIE = "forge_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function sign(v) {
  return crypto.createHmac("sha256", SECRET).update(v).digest("base64url");
}

export function checkPassword(pw) {
  const expected = process.env.ADMIN_PASSWORD || "";
  if (!expected) return false;
  const a = crypto.createHash("sha256").update(String(pw)).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

// Hugging Face Spaces shows the app inside an iframe on huggingface.co, which needs SameSite=None
const IN_IFRAME_HOST = !!process.env.SPACE_ID;

export function setSession(res, secure) {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  const same = IN_IFRAME_HOST ? "SameSite=None; Secure" : `SameSite=Lax${secure ? "; Secure" : ""}`;
  res.setHeader("Set-Cookie", `${COOKIE}=${exp}.${sign(exp)}; Path=/; HttpOnly; ${same}; Max-Age=${MAX_AGE}`);
}

export function clearSession(res) {
  res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export function isAuthed(req) {
  const m = (req.headers.cookie || "").match(new RegExp(`${COOKIE}=([^;]+)`));
  if (!m) return false;
  const [exp, sig] = m[1].split(".");
  if (!exp || !sig) return false;
  const good = sign(exp);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return false;
  return Number(exp) > Date.now() / 1000;
}

export function requireAuth(req, res, next) {
  if (isAuthed(req)) return next();
  if (req.path.startsWith("/api/")) return res.status(401).json({ error: "Not logged in" });
  res.redirect("/login");
}
