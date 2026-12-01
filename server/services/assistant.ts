// ── AGENT-OWNED: the assistant ───────────────────────────────────────────────
// Two modes, and the UI always says which one is live:
//
//  • "engine"  — no OPENAI_API_KEY configured. The deterministic instruction
//                engine in shared/sitewright.ts does the work. Real edits, real
//                copy, no model involved, and nothing pretends otherwise.
//  • "model"   — OPENAI_API_KEY is set under Web Admin → Secrets. The same
//                engine still runs first (so a bad model reply can never leave
//                the site broken), and the model is asked for richer copy on
//                top. If the call fails we fall back to the engine result and
//                say so in the reply.
import {
  applyInstruction,
  draftSite,
  type Brief,
  type DraftSection,
  type InstructionResult,
  type Theme,
} from "../../shared/sitewright";

export type AssistantMode = "engine" | "model";

// env is imported lazily: _core/env reads DATABASE_URL at module load, and a
// top-level import would make every unit test that touches the router fail on
// a missing env var it never needed.
async function readEnv() {
  return (await import("../_core/env")).env;
}

export function assistantMode(): AssistantMode {
  // Synchronous check on the raw var: this is only a UI label, and the real
  // read goes through env.secret() inside callModel().
  return process.env.OPENAI_API_KEY ? "model" : "engine";
}

export interface AssistantInput {
  brief: Brief;
  theme: Theme;
  sections: DraftSection[];
  instruction: string;
}

export interface AssistantOutput extends InstructionResult {
  mode: AssistantMode;
}

const SYSTEM_PROMPT = `You are the assistant inside Sitewright, a website builder.
You edit ONE page of a small business site. You reply with JSON only, no prose outside it.

Shape:
{
  "reply": "one or two short sentences, plain and friendly, saying what you changed",
  "name": "optional new site name",
  "brief": { "businessName": "", "whatItDoes": "", "audience": "", "tone": "warm|bold|minimal|playful|premium", "style": "" },
  "theme": { "paletteId": "ember|midnight|sage|cobalt|rose|sand", "bg": "#hex", "ink": "#hex", "accent": "#hex", "muted": "#hex", "fontPairing": "serif-sans|sans-sans", "radius": 10 },
  "sections": [ { "kind": "hero|about|stats|features|process|products|gallery|video|team|testimonials|pricing|faq|cta|contact", "content": { "eyebrow": "", "heading": "", "subheading": "", "body": "", "ctaLabel": "", "url": "", "items": [ { "title": "", "body": "", "meta": "" } ] } } ]
}

How each kind uses "items":
- stats: title = the figure (for example "12 years"), body = what it counts
- process: title = step name, body = what happens
- products: title = product name, meta = price, body = one line
- team: title = name, meta = role, body = one line
- faq: title = the question, body = the answer
- pricing: title = plan name, meta = price, body = what is included
- features, testimonials (title = person, meta = role, body = quote), contact: as named
A "video" section uses "url" for a YouTube, Vimeo or .mp4 link. Never invent a link.

Rules:
- For a first draft, aim for 9 to 12 sections that suit THIS business: hero, about, stats, features, process, then the kinds that fit (products for a shop, team for a firm, pricing for services), then gallery, testimonials, faq, cta, contact. Write 3 to 6 items where a section has items.
- Only include the keys you actually changed. Omit everything else.
- If you return "sections", return the COMPLETE ordered list, not a fragment.
- Keep copy concrete and specific to the brief. No lorem ipsum, no "unlock your potential".
- Never invent testimonials as if they were real; label placeholders as placeholders.
- If the instruction is a question or a request for ideas, answer in "reply" and change nothing.`;

async function callModel(input: AssistantInput): Promise<Partial<InstructionResult> | null> {
  let key: string;
  let model: string;
  let baseUrl: string;
  try {
    const env = await readEnv();
    key = env.secret("OPENAI_API_KEY");
    model = env.config("OPENAI_MODEL", "gpt-4o-mini");
    baseUrl = env.config("OPENAI_BASE_URL", "https://api.openai.com/v1").replace(/\/+$/, "");
  } catch {
    return null;
  }
  const body = {
    model,
    temperature: 0.7,
    response_format: { type: "json_object" as const },
    messages: [
      { role: "system" as const, content: SYSTEM_PROMPT },
      {
        role: "user" as const,
        content: JSON.stringify({
          brief: input.brief,
          theme: input.theme,
          sections: input.sections,
          instruction: input.instruction,
        }),
      },
    ],
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      console.error(`[assistant] model call failed: ${res.status} ${baseUrl} model=${model} ${detail}`);
      return null;
    }
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const raw = json.choices?.[0]?.message?.content;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Partial<InstructionResult> = {};
    if (typeof parsed.reply === "string" && parsed.reply.trim()) out.reply = parsed.reply.trim();
    if (typeof parsed.name === "string" && parsed.name.trim()) out.name = parsed.name.trim();
    if (parsed.brief && typeof parsed.brief === "object") out.brief = parsed.brief as Brief;
    if (parsed.theme && typeof parsed.theme === "object") out.theme = parsed.theme as Theme;
    if (Array.isArray(parsed.sections) && parsed.sections.length > 0) {
      out.sections = parsed.sections as DraftSection[];
    }
    return out;
  } catch (err) {
    console.error("[assistant] model call error", err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function runAssistant(input: AssistantInput): Promise<AssistantOutput> {
  const engine = applyInstruction(input);
  const mode = assistantMode();
  if (mode === "engine") return { ...engine, mode };

  const model = await callModel(input);
  if (!model) {
    return {
      ...engine,
      mode,
      reply: `${engine.reply}\n\n(The model call didn't come back, so I used the built-in engine for this one.)`,
    };
  }
  return {
    reply: model.reply ?? engine.reply,
    name: model.name ?? engine.name,
    brief: model.brief ?? engine.brief,
    theme: model.theme ?? engine.theme,
    sections: model.sections ?? engine.sections,
    mode,
  };
}

// First draft. The engine always produces the structure; the model, when
// configured, is asked to rewrite the copy in place.
export async function generateDraft(brief: Brief): Promise<{ draft: ReturnType<typeof draftSite>; mode: AssistantMode }> {
  const draft = draftSite(brief);
  const mode = assistantMode();
  if (mode === "engine") return { draft, mode };

  const model = await callModel({
    brief,
    theme: draft.theme,
    sections: draft.sections,
    instruction:
      "Write the first draft of this site. Return the complete ordered section list with strong, specific copy for this business.",
  });
  if (!model?.sections) return { draft, mode };
  return {
    draft: {
      name: model.name ?? draft.name,
      theme: model.theme ?? draft.theme,
      sections: model.sections,
    },
    mode,
  };
}
