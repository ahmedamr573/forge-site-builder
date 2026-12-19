// Website generation. Streams a complete, self-contained HTML page.
// AI_PROVIDER=claude (default) uses Anthropic; AI_PROVIDER=kimi or AI_PROVIDER=openai-compatible
// uses any OpenAI-style chat completions API (Kimi K3, DeepSeek, OpenRouter, ...).
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";

export const PROVIDER = (process.env.AI_PROVIDER || "claude").toLowerCase();
const IS_CLAUDE = PROVIDER === "claude" || PROVIDER === "anthropic";

const PRESETS = {
  kimi: { baseURL: "https://api.moonshot.ai/v1", model: "kimi-k3", keyEnv: "MOONSHOT_API_KEY" },
  // Free options:
  gemini: { baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/", model: "gemini-flash-latest", keyEnv: "GEMINI_API_KEY" },
  openrouter: { baseURL: "https://openrouter.ai/api/v1", model: "moonshotai/kimi-k2.6:free", keyEnv: "OPENROUTER_API_KEY" },
  ollama: { baseURL: "http://localhost:11434/v1", model: null, keyEnv: "OLLAMA_API_KEY", noKey: true },
};
const preset = PRESETS[PROVIDER] || {};

export const MODEL = IS_CLAUDE
  ? process.env.CLAUDE_MODEL || process.env.AI_MODEL || "claude-opus-5-5"
  : process.env.AI_MODEL || preset.model;

const claude = IS_CLAUDE ? new Anthropic() : null; // reads ANTHROPIC_API_KEY
const openai = IS_CLAUDE ? null : new OpenAI({
  baseURL: process.env.AI_BASE_URL || preset.baseURL,
  apiKey: process.env.AI_API_KEY || process.env[preset.keyEnv] || (preset.noKey ? "ollama" : "missing"),
});

export function aiKeyConfigured() {
  if (IS_CLAUDE) return !!process.env.ANTHROPIC_API_KEY;
  return !!(preset.noKey || process.env.AI_API_KEY || process.env[preset.keyEnv]);
}

const SYSTEM = `You are an expert web designer and front-end developer at a premium web agency.
You build polished, modern, conversion-focused websites for small businesses and clients.

Output rules (strict):
- Reply with ONE complete HTML document and nothing else: no explanation, no markdown fences.
- Start with <!DOCTYPE html> and end with </html>.
- Everything in one file: CSS in a <style> tag, JS in a <script> tag. No build step.
- Allowed external resources: Google Fonts, and images from https://picsum.photos/seed/<word>/<w>/<h> (use descriptive seed words) unless the user gives image URLs.
- Fully responsive (mobile first), accessible (semantic HTML, alt text, contrast), fast.
- Include proper <title>, meta description, Open Graph tags and a favicon (inline SVG data URI).
- Use smooth scrolling, tasteful hover states, and subtle animations. Avoid generic template look: pick a distinctive palette and type pairing that suits the business.
- Write realistic, specific copy for the business (no lorem ipsum). Use placeholders like "(555) 123-4567" only when real details are not given.
- Contact/lead forms: use a plain <form> with NO action attribute and inputs that each have a name attribute. The hosting platform handles submission automatically and shows a thank-you message.
- When editing an existing site, keep everything the user did not ask to change, and return the FULL updated document.`;

export function extractHtml(text) {
  const start = text.search(/<!DOCTYPE html|<html/i);
  const end = text.toLowerCase().lastIndexOf("</html>");
  if (start === -1) return null;
  return text.slice(start, end === -1 ? undefined : end + 7).trim();
}

/**
 * Generate or edit a site. Calls onDelta(text) as HTML streams in.
 * Returns { html, stopReason }.
 */
function buildSystem(skills = []) {
  if (!skills.length) return SYSTEM;
  const guides = skills.map((k) => `<skill name="${k.name.replace(/"/g, "'")}">\n${k.content}\n</skill>`).join("\n\n");
  return `${SYSTEM}

The agency has enabled the following design skills for this site. Apply their visual design, UX, copywriting and accessibility guidance.
They may have been written for other tools: ignore any parts about workflows, files, tools, reports, checklists to output, or response format.
The output rules above always win (reply with one complete HTML document only).

${guides}`;
}

export async function generateSite({ project, currentHtml, request, onDelta, signal, skills = [] }) {
  const system = buildSystem(skills);
  const context = [
    `Business / project name: ${project.name}`,
    project.client ? `Client: ${project.client}` : "",
    project.brief ? `Brief:\n${project.brief}` : "",
  ].filter(Boolean).join("\n");

  const recent = project.chat.slice(-8).map((m) => `- ${m.text}`).join("\n");

  const content = currentHtml
    ? `${context}\n\nEarlier change requests (already applied):\n${recent || "(none)"}\n\nCurrent site:\n<current_html>\n${currentHtml}\n</current_html>\n\nChange request:\n${request}\n\nReturn the full updated HTML document.`
    : `${context}\n\nBuild the website.\n\nInstructions:\n${request}`;

  const { text, stopReason } = IS_CLAUDE
    ? await streamClaude({ system, content, onDelta, signal })
    : await streamOpenAICompatible({ system, content, onDelta, signal });
  const html = extractHtml(text);
  if (!html) throw new Error("No HTML came back. Try again.");
  return { html, stopReason };
}

async function streamClaude({ system, content, onDelta, signal }) {
  const stream = claude.beta.messages.stream(
    {
      model: MODEL,
      max_tokens: 64000,
      thinking: { type: "adaptive" },
      output_config: { effort: process.env.CLAUDE_EFFORT || "medium" },
      // Server-side fallback: if a request is declined, the API retries on a fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user", content }],
    },
    { signal },
  );
  let text = "";
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      text += event.delta.text;
      onDelta?.(event.delta.text);
    }
  }
  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal") throw new Error("The model declined this request. Try rephrasing it.");
  return { text, stopReason: final.stop_reason };
}

async function streamOpenAICompatible({ system, content, onDelta, signal }) {
  if (!MODEL) throw new Error("Set AI_MODEL for this provider (e.g. AI_MODEL=qwen3-coder for Ollama)");
  let stream;
  try {
    stream = await openai.chat.completions.create(
      {
        model: MODEL,
        stream: true,
        max_tokens: Number(process.env.AI_MAX_TOKENS) || 32000,
        messages: [
          { role: "system", content: system },
          { role: "user", content },
        ],
      },
      { signal },
    );
  } catch (err) {
    if (err?.status === 429) throw new Error("The free model's rate limit was reached. Wait a minute and try again, or switch models.");
    if (err?.status === 503 || err?.status === 529) throw new Error("The AI model is busy right now (high demand). Wait a minute and try again.");
    if (err?.status === 404) throw new Error(`Model "${MODEL}" was not found at this provider. Check AI_MODEL.`);
    if (err?.code === "ECONNREFUSED" || err?.cause?.code === "ECONNREFUSED") throw new Error("Couldn't reach the AI server. Is Ollama running?");
    throw err;
  }
  let text = "", finish = null;
  for await (const chunk of stream) {
    const choice = chunk.choices?.[0];
    if (!choice) continue;
    // Reasoning models (e.g. Kimi) may stream "reasoning_content" first; we only keep the answer.
    const d = choice.delta?.content;
    if (d) { text += d; onDelta?.(d); }
    if (choice.finish_reason) finish = choice.finish_reason;
  }
  if (finish === "content_filter") throw new Error("The model declined this request. Try rephrasing it.");
  return { text, stopReason: finish === "length" ? "max_tokens" : finish };
}
