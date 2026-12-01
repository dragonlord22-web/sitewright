// ── Sitewright domain: types, palettes, the draft generator, the instruction
// engine, and single-file HTML export. Pure functions, no I/O — imported by the
// server (routers/services) and by the client (canvas + export button), so the
// preview and the exported file can never drift apart.

export type Tone = "warm" | "bold" | "minimal" | "playful" | "premium";

export interface Brief {
  businessName: string;
  whatItDoes: string;
  audience: string;
  tone: Tone;
  style: string;
}

export interface Theme {
  paletteId: string;
  bg: string;
  ink: string;
  accent: string;
  muted: string;
  fontPairing: "serif-sans" | "sans-sans";
  radius: number;
}

export type SectionKind =
  | "hero"
  | "about"
  | "features"
  | "gallery"
  | "testimonials"
  | "pricing"
  | "cta"
  | "contact"
  | "stats"
  | "process"
  | "products"
  | "team"
  | "faq"
  | "video";

export interface SectionItem {
  title: string;
  body?: string;
  meta?: string;
}

export interface SectionContent {
  eyebrow?: string;
  heading?: string;
  subheading?: string;
  body?: string;
  ctaLabel?: string;
  /** Video sections: a YouTube, Vimeo or direct .mp4 link. */
  url?: string;
  items?: SectionItem[];
}

export interface Section {
  id: string;
  kind: SectionKind;
  position: number;
  content: SectionContent;
}

export interface Asset {
  id: string;
  url: string;
  filename: string;
  caption: string | null;
}

export interface Site {
  id: string;
  name: string;
  brief: Brief;
  theme: Theme;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

// ── Palettes ────────────────────────────────────────────────────────────────

export interface Palette {
  id: string;
  name: string;
  bg: string;
  ink: string;
  accent: string;
  muted: string;
  tone: Tone;
}

export const PALETTES: Palette[] = [
  { id: "ember", name: "Ember", bg: "#FBF7F1", ink: "#1C1917", accent: "#C2410C", muted: "#78716C", tone: "warm" },
  { id: "midnight", name: "Midnight", bg: "#0B0B12", ink: "#F5F5F7", accent: "#7C5CFF", muted: "#9A9AA8", tone: "bold" },
  { id: "sage", name: "Sage", bg: "#F4F7F2", ink: "#1B2A22", accent: "#2F6B4F", muted: "#6B7F73", tone: "minimal" },
  { id: "cobalt", name: "Cobalt", bg: "#F7F9FC", ink: "#0F172A", accent: "#2563EB", muted: "#64748B", tone: "minimal" },
  { id: "rose", name: "Rose", bg: "#FFF7F8", ink: "#2A1B20", accent: "#BE123C", muted: "#8A6B73", tone: "playful" },
  { id: "sand", name: "Sand", bg: "#FAF8F5", ink: "#1A1714", accent: "#8A6A3B", muted: "#7C7268", tone: "premium" },
];

export const TONES: { id: Tone; label: string; hint: string }[] = [
  { id: "warm", label: "Warm", hint: "Friendly, human, unhurried" },
  { id: "bold", label: "Bold", hint: "Direct, high contrast, confident" },
  { id: "minimal", label: "Minimal", hint: "Quiet, clean, nothing extra" },
  { id: "playful", label: "Playful", hint: "Light, colourful, a bit of fun" },
  { id: "premium", label: "Premium", hint: "Considered, restrained, expensive" },
];

export function paletteById(id: string): Palette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}

export function paletteForTone(tone: Tone): Palette {
  return PALETTES.find((p) => p.tone === tone) ?? PALETTES[0];
}

export function themeFromPalette(p: Palette, fontPairing: Theme["fontPairing"] = "serif-sans"): Theme {
  return {
    paletteId: p.id,
    bg: p.bg,
    ink: p.ink,
    accent: p.accent,
    muted: p.muted,
    fontPairing,
    radius: p.tone === "bold" ? 4 : p.tone === "playful" ? 18 : 10,
  };
}

export const SECTION_LABELS: Record<SectionKind, string> = {
  hero: "Hero",
  about: "About",
  features: "Features",
  gallery: "Gallery",
  testimonials: "Testimonials",
  pricing: "Pricing",
  cta: "Call to action",
  contact: "Contact",
  stats: "Numbers",
  process: "How it works",
  products: "Products",
  team: "Team",
  faq: "FAQ",
  video: "Video",
};

export const ALL_KINDS: SectionKind[] = [
  "hero",
  "about",
  "stats",
  "features",
  "process",
  "products",
  "gallery",
  "video",
  "team",
  "testimonials",
  "pricing",
  "faq",
  "cta",
  "contact",
];

// ── Navigation and video helpers (shared by the canvas and the export) ──────

const NAV_LABELS: Partial<Record<SectionKind, string>> = {
  about: "About",
  features: "What we do",
  process: "How it works",
  products: "Products",
  gallery: "Gallery",
  team: "Team",
  testimonials: "Reviews",
  pricing: "Pricing",
  faq: "FAQ",
  contact: "Contact",
};

/** The id each section carries, so menu links can jump to it. */
export function anchorId(kind: SectionKind): string {
  return kind === "contact" ? "contact" : `sec-${kind}`;
}

/** Up to six menu links, in page order, for the sections the page has. */
export function navLinks(sections: { kind: SectionKind }[]): { id: string; label: string }[] {
  const out: { id: string; label: string }[] = [];
  for (const s of sections) {
    const label = NAV_LABELS[s.kind];
    if (label && !out.some((o) => o.label === label)) out.push({ id: anchorId(s.kind), label });
  }
  // Keep Contact in the menu even on long pages.
  const contact = out.find((o) => o.id === "contact");
  const rest = out.filter((o) => o.id !== "contact").slice(0, contact ? 5 : 6);
  return contact ? [...rest, contact] : rest;
}

export type VideoSource = { type: "frame"; src: string } | { type: "file"; src: string };

/** Turns a pasted link into something a page can embed, or null if unsupported. */
export function videoSource(url: string | undefined): VideoSource | null {
  const u = (url ?? "").trim();
  if (!u) return null;
  const yt = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{11})/);
  if (yt) return { type: "frame", src: `https://www.youtube.com/embed/${yt[1]}` };
  const vm = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return { type: "frame", src: `https://player.vimeo.com/video/${vm[1]}` };
  if (/^https?:\/\/.+\.(mp4|webm|ogg)(\?.*)?$/i.test(u)) return { type: "file", src: u };
  return null;
}

// ── Copy helpers ────────────────────────────────────────────────────────────

function cap(s: string): string {
  const t = s.trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

function stripEnd(s: string): string {
  return s.trim().replace(/[.!?]+$/, "");
}

function sentence(s: string): string {
  const t = stripEnd(s);
  return t ? `${cap(t)}.` : "";
}

function clauses(text: string): string[] {
  return text
    .split(/[,;.]|\band\b|\bplus\b|\bwith\b/i)
    .map((c) => stripEnd(c))
    .filter((c) => c.length > 3)
    .slice(0, 3);
}

function shortTitle(s: string, max = 46): string {
  const t = stripEnd(s);
  if (t.length <= max) return cap(t);
  const cut = t.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return cap((space > 20 ? cut.slice(0, space) : cut).trim()) + "…";
}

const TONE_FILLER: Record<Tone, string> = {
  warm: "We keep it simple, personal, and done with care.",
  bold: "No filler. Just the thing you came for.",
  minimal: "Nothing extra — exactly what you need.",
  playful: "All the good stuff, none of the fuss.",
  premium: "Considered in every detail.",
};

const TONE_CLOSER: Record<Tone, string> = {
  warm: "We'd rather do a few things properly than everything halfway. If that sounds like your kind of place, we'd love to hear from you.",
  bold: "We don't do things by halves. If you want it done right the first time, you're in the right place.",
  minimal: "No noise, no upsell, no wasted steps. Just the work, done well.",
  playful: "Serious about the work, not about ourselves. Come say hello — we're friendly.",
  premium: "Every detail is deliberate. We take on a small number of clients so each one gets our full attention.",
};

const TONE_CTA: Record<Tone, string> = {
  warm: "Say hello",
  bold: "Get started",
  minimal: "Get in touch",
  playful: "Come on in",
  premium: "Enquire",
};

// ── Draft generation ────────────────────────────────────────────────────────

export interface DraftSection {
  kind: SectionKind;
  content: SectionContent;
}

export interface Draft {
  name: string;
  theme: Theme;
  sections: DraftSection[];
}

function buildLibrary(brief: Brief) {
  const name = brief.businessName.trim() || "Untitled site";
  const what = stripEnd(brief.whatItDoes) || "We make something people love";
  const audience = stripEnd(brief.audience) || "people like you";
  const tone = brief.tone;
  const palette = paletteForTone(tone);
  const filler = TONE_FILLER[tone];
  const cta = TONE_CTA[tone];

  const parts = clauses(what);
  const featureItems: SectionItem[] =
    parts.length > 0
      ? parts.map((p) => ({ title: shortTitle(p), body: filler }))
      : [
          { title: "What we do", body: sentence(what) },
          { title: "Who it's for", body: `Built for ${audience}.` },
          { title: "How we work", body: filler },
        ];

  const sections: DraftSection[] = [
    {
      kind: "hero",
      content: {
        eyebrow: `For ${audience}`,
        heading: name,
        subheading: sentence(what),
        ctaLabel: cta,
      },
    },
    {
      kind: "about",
      content: {
        heading: `About ${name}`,
        body: `${name} is built for ${audience}. ${sentence(what)} ${TONE_CLOSER[tone]}`,
      },
    },
    {
      kind: "features",
      content: {
        heading: "What you get",
        subheading: filler,
        items: featureItems,
      },
    },
    {
      kind: "gallery",
      content: {
        heading: "A look inside",
        body: "Add your own pictures from the Images panel — they appear here, in the order you arrange them.",
      },
    },
    {
      kind: "testimonials",
      content: {
        heading: "What people say",
        subheading: "Placeholder quotes — replace these with real words from real customers.",
        items: [
          { title: "Customer name", body: "Replace this with a real quote from a customer.", meta: "Role, company" },
          { title: "Customer name", body: "Replace this with a real quote from a customer.", meta: "Role, company" },
          { title: "Customer name", body: "Replace this with a real quote from a customer.", meta: "Role, company" },
        ],
      },
    },
    {
      kind: "cta",
      content: {
        heading: "Ready when you are",
        body: sentence(what),
        ctaLabel: cta,
      },
    },
    {
      kind: "contact",
      content: {
        heading: "Get in touch",
        body: "Replace these with your real details.",
        items: [
          { title: "Email", body: "hello@example.com" },
          { title: "Phone", body: "Add your number" },
          { title: "Where", body: "Add your address" },
        ],
      },
    },
  ];

  const extra: DraftSection[] = [
    {
      kind: "stats",
      content: {
        heading: "In numbers",
        items: [
          { title: "0+", body: "Customers served. Replace with your real number." },
          { title: "0", body: "Years in business. Replace with yours." },
          { title: "0%", body: "Add a figure you are proud of." },
        ],
      },
    },
    {
      kind: "process",
      content: {
        heading: "How it works",
        subheading: filler,
        items: [
          { title: "Tell us what you need", body: `Reach out with a few details. ${cap(audience)} are our focus, so we start by listening.` },
          { title: "We get to work", body: sentence(what) },
          { title: "You get the result", body: "We check in, adjust, and hand over something you are happy with." },
        ],
      },
    },
    {
      kind: "pricing",
      content: {
        heading: "Simple pricing",
        subheading: "Placeholders. Replace with your real plans and prices.",
        items: [
          { title: "Starter", meta: "Price", body: "Who it suits and what is included." },
          { title: "Standard", meta: "Price", body: "Who it suits and what is included." },
          { title: "Premium", meta: "Price", body: "Who it suits and what is included." },
        ],
      },
    },
    {
      kind: "products",
      content: {
        heading: "What we offer",
        subheading: "Placeholders. Replace with your real products, prices and descriptions.",
        items: [
          { title: "Product name", meta: "Price", body: "Describe it in one sentence." },
          { title: "Product name", meta: "Price", body: "Describe it in one sentence." },
          { title: "Product name", meta: "Price", body: "Describe it in one sentence." },
        ],
      },
    },
    {
      kind: "team",
      content: {
        heading: `The people behind ${name}`,
        subheading: "Placeholders. Add the real people on your team.",
        items: [
          { title: "Name", meta: "Role", body: "One line about them." },
          { title: "Name", meta: "Role", body: "One line about them." },
          { title: "Name", meta: "Role", body: "One line about them." },
        ],
      },
    },
    {
      kind: "faq",
      content: {
        heading: "Questions people ask",
        items: [
          { title: "How do I get started?", body: "Get in touch and tell us what you need. We reply with next steps." },
          { title: "How long does it take?", body: "Replace this with your real timing." },
          { title: "What does it cost?", body: "Replace this with your real prices or how you quote." },
        ],
      },
    },
    {
      kind: "video",
      content: {
        heading: "See it in action",
        body: "Paste a YouTube, Vimeo or .mp4 link below.",
        url: "",
      },
    },
  ];
  const library = [...sections, ...extra];
  const sells = /\b(sell|sells|selling|shop|store|products?|catalog(?:ue)?|menu|order|boutique|retail|wear|clothes|fashion)\b/i.test(
    `${brief.whatItDoes} ${brief.style}`,
  );
  const order: SectionKind[] = [
    "hero",
    "about",
    "stats",
    "features",
    "process",
    ...(sells ? (["products"] as SectionKind[]) : []),
    "gallery",
    "testimonials",
    "faq",
    "cta",
    "contact",
  ];
  return { name, theme: themeFromPalette(palette), library, order };
}

export function draftSite(brief: Brief): Draft {
  const { name, theme, library, order } = buildLibrary(brief);
  const sections = order.map((k) => library.find((x) => x.kind === k)).filter((x): x is DraftSection => !!x);
  return { name, theme, sections };
}

// Every kind has starter content, even the ones the first draft leaves out.
export function sectionForKind(kind: SectionKind, brief: Brief): SectionContent {
  const found = buildLibrary(brief).library.find((s) => s.kind === kind)?.content;
  return found ?? { heading: SECTION_LABELS[kind] };
}

// ── Instruction engine ──────────────────────────────────────────────────────

const KIND_WORDS: [RegExp, SectionKind][] = [
  [/\bhero\b|\bheader\b|\bbanner\b/, "hero"],
  [/\babout\b|\bstory\b|\bwho we are\b/, "about"],
  [/\bfeatures?\b|\bbenefits?\b|\bservices?\b|\bwhat we (?:do|offer)\b/, "features"],
  [/\bgallery\b|\bphotos?\b|\bpictures?\b|\bimages?\b/, "gallery"],
  [/\btestimonials?\b|\breviews?\b|\bquotes?\b/, "testimonials"],
  [/\bpricing\b|\bprices?\b|\bplans?\b|\btiers?\b/, "pricing"],
  [/\bcta\b|\bcall to action\b/, "cta"],
  [/\bcontact\b|\bget in touch\b/, "contact"],
  [/\bstats?\b|\bnumbers?\b|\bmetrics?\b|\bfigures?\b/, "stats"],
  [/\bprocess\b|\bsteps?\b|\bhow it works\b/, "process"],
  [/\bproducts?\b|\bcatalog(?:ue)?\b|\bshop\b|\bstore\b|\bmenu\b/, "products"],
  [/\bteam\b|\bstaff\b|\bfounders?\b/, "team"],
  [/\bfaqs?\b|\bfrequently asked\b|\bquestions\b/, "faq"],
  [/\bvideos?\b|\bfilm\b/, "video"],
];

function findKind(text: string): SectionKind | null {
  for (const [re, kind] of KIND_WORDS) if (re.test(text)) return kind;
  return null;
}

function findPalette(text: string): Palette | null {
  for (const p of PALETTES) if (text.includes(p.id) || text.includes(p.name.toLowerCase())) return p;
  if (/\bdark\b|\bblack\b|\bnight\b/.test(text)) return paletteById("midnight");
  if (/\blight\b|\bwhite\b|\bclean\b/.test(text)) return paletteById("cobalt");
  if (/\bwarm\b|\borange\b|\bterracotta\b/.test(text)) return paletteById("ember");
  if (/\bgreen\b|\bcalm\b|\bnatural\b/.test(text)) return paletteById("sage");
  if (/\bpink\b|\brose\b|\bsoft\b/.test(text)) return paletteById("rose");
  if (/\bgold\b|\bbeige\b|\bluxur/.test(text)) return paletteById("sand");
  if (/\bpurple\b|\bviolet\b|\bbold\b/.test(text)) return paletteById("midnight");
  return null;
}

function findTone(text: string): Tone | null {
  if (/\bwarmer\b|\bmore warm\b|\bfriendlier\b/.test(text)) return "warm";
  if (/\bbolder\b|\bmore bold\b|\bpunchier\b/.test(text)) return "bold";
  if (/\bmore minimal\b|\bsimpler\b|\bquieter\b/.test(text)) return "minimal";
  if (/\bmore playful\b|\bfunner\b|\bplayful\b/.test(text)) return "playful";
  if (/\bmore premium\b|\bluxur|\bmore expensive\b/.test(text)) return "premium";
  return null;
}

export interface InstructionInput {
  brief: Brief;
  theme: Theme;
  sections: DraftSection[];
  instruction: string;
}

export interface InstructionResult {
  reply: string;
  brief?: Brief;
  theme?: Theme;
  sections?: DraftSection[];
  name?: string;
}

function shorten(text: string | undefined): string | undefined {
  if (!text) return text;
  const first = text.split(/(?<=[.!?])\s+/)[0] ?? text;
  return first.length > 0 ? first : text;
}

export function applyInstruction(input: InstructionInput): InstructionResult {
  const raw = input.instruction.trim();
  const text = raw.toLowerCase();
  const brief = input.brief;
  const sections = [...input.sections];

  if (!raw) return { reply: "Tell me what to change and I'll do it." };

  // Ideas / suggestions — no change, just help.
  if (/\bidea|\bsuggest|\bbrainstorm|what should|help me (?:with|think|decide)|\badvice\b/.test(text)) {
    const p = paletteById(input.theme.paletteId);
    const ideas = [
      `Tagline options: “${cap(stripEnd(brief.whatItDoes))} — for ${stripEnd(brief.audience) || "you"}.” or “${brief.businessName}: ${TONE_FILLER[brief.tone]}”`,
      `Sections worth adding: ${ALL_KINDS.filter((k) => !sections.some((s) => s.kind === k)).map((k) => SECTION_LABELS[k]).join(", ") || "you already have them all"}.`,
      `Colour: you're on ${p.name}. ${PALETTES.filter((x) => x.id !== p.id).slice(0, 3).map((x) => x.name).join(", ")} would also suit a ${brief.tone} tone.`,
      `Pictures: a wide shot for the hero, three or four close-ups for the gallery, and one of the people behind it.`,
    ];
    return { reply: `Here are a few directions:\n\n• ${ideas.join("\n• ")}` };
  }

  // Rename.
  const rename = raw.match(/(?:call it|rename (?:it|the site) to|name it|change the name to)\s+["“']?([^"”']+?)["”']?$/i);
  if (rename) {
    const newName = rename[1].trim();
    if (newName) {
      const nextBrief = { ...brief, businessName: newName };
      const next = sections.map((s) =>
        s.kind === "hero"
          ? { ...s, content: { ...s.content, heading: newName } }
          : s.kind === "about"
            ? { ...s, content: { ...s.content, heading: `About ${newName}` } }
            : s,
      );
      return { reply: `Renamed the site to “${newName}”.`, brief: nextBrief, name: newName, sections: next };
    }
  }

  // Add a section.
  if (/\b(add|include|insert|put in|create|need)\b/.test(text)) {
    const kind = findKind(text);
    if (kind) {
      if (sections.some((s) => s.kind === kind)) {
        return { reply: `There's already a ${SECTION_LABELS[kind]} section — I left it as it is.` };
      }
      const content = sectionForKind(kind, brief);
      const at = sections.findIndex((s) => s.kind === "cta" || s.kind === "contact");
      const next = [...sections];
      next.splice(at === -1 ? next.length : at, 0, { kind, content });
      return { reply: `Added a ${SECTION_LABELS[kind]} section.`, sections: next };
    }
  }

  // Remove a section.
  if (/\b(remove|delete|drop|take out|get rid of|hide)\b/.test(text)) {
    const kind = findKind(text);
    if (kind) {
      if (!sections.some((s) => s.kind === kind)) {
        return { reply: `There's no ${SECTION_LABELS[kind]} section to remove.` };
      }
      if (sections.length <= 1) return { reply: "That's the only section left — I'd keep it." };
      return {
        reply: `Removed the ${SECTION_LABELS[kind]} section.`,
        sections: sections.filter((s) => s.kind !== kind),
      };
    }
  }

  // Reorder.
  const move = text.match(/move (?:the )?([a-z ]+?) (up|down|to the top|to the bottom)/);
  if (move) {
    const kind = findKind(move[1]);
    if (kind) {
      const idx = sections.findIndex((s) => s.kind === kind);
      if (idx === -1) return { reply: `There's no ${SECTION_LABELS[kind]} section to move.` };
      const next = [...sections];
      const [item] = next.splice(idx, 1);
      const dir = move[2];
      const target =
        dir === "to the top" ? 0 : dir === "to the bottom" ? next.length : dir === "up" ? Math.max(0, idx - 1) : Math.min(next.length, idx + 1);
      next.splice(target, 0, item);
      return { reply: `Moved the ${SECTION_LABELS[kind]} section ${dir}.`, sections: next };
    }
  }

  // Palette / colour.
  const palette = findPalette(text);
  if (palette && /\b(palette|colou?r|theme|look|style|make it|switch|change)\b/.test(text)) {
    return {
      reply: `Switched the palette to ${palette.name}.`,
      theme: { ...input.theme, paletteId: palette.id, bg: palette.bg, ink: palette.ink, accent: palette.accent, muted: palette.muted },
    };
  }

  // Tone.
  const tone = findTone(text);
  if (tone) {
    const p = paletteForTone(tone);
    const nextBrief = { ...brief, tone };
    const next = sections.map((s) => {
      if (s.kind === "hero") return { ...s, content: { ...s.content, ctaLabel: TONE_CTA[tone] } };
      if (s.kind === "about") {
        return {
          ...s,
          content: {
            ...s.content,
            body: `${brief.businessName} is built for ${stripEnd(brief.audience) || "people like you"}. ${sentence(brief.whatItDoes)} ${TONE_CLOSER[tone]}`,
          },
        };
      }
      if (s.kind === "features") return { ...s, content: { ...s.content, subheading: TONE_FILLER[tone] } };
      return s;
    });
    return {
      reply: `Rewrote the copy in a ${tone} tone and moved the palette to ${p.name}.`,
      brief: nextBrief,
      theme: { ...input.theme, paletteId: p.id, bg: p.bg, ink: p.ink, accent: p.accent, muted: p.muted },
      sections: next,
    };
  }

  // Shorter / longer.
  if (/\b(shorter|shorten|trim|tighten|concise|less text)\b/.test(text)) {
    const next = sections.map((s) => {
      if (s.kind === "hero") return { ...s, content: { ...s.content, subheading: shorten(s.content.subheading) } };
      if (s.kind === "about") return { ...s, content: { ...s.content, body: shorten(s.content.body) } };
      return s;
    });
    return { reply: "Tightened the hero and about copy to one sentence each.", sections: next };
  }
  if (/\b(longer|expand|more detail|elaborate|flesh out)\b/.test(text)) {
    const next = sections.map((s) => {
      if (s.kind === "about") {
        return { ...s, content: { ...s.content, body: `${s.content.body ?? ""} ${TONE_CLOSER[brief.tone]}`.trim() } };
      }
      return s;
    });
    return { reply: "Expanded the about section with another paragraph.", sections: next };
  }

  // Honest fallback: nothing changed.
  return {
    reply:
      "I didn't change anything — I couldn't tell what to edit. Try things like “add a pricing section”, “remove the testimonials”, “make the palette warmer”, “make the hero shorter”, or “give me ideas”.",
  };
}

// ── HTML export ─────────────────────────────────────────────────────────────

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderSiteHtml(site: { name: string; theme: Theme; brief: Brief }, sections: DraftSection[], assets: Asset[]): string {
  const t = site.theme;
  const serif = t.fontPairing === "serif-sans";
  const display = serif ? "'Fraunces', Georgia, serif" : "'Inter', system-ui, sans-serif";
  const body = "'Inter', system-ui, -apple-system, sans-serif";
  const gallery = assets.filter((a) => a.url);

  const block = (s: DraftSection): string => {
    const c = s.content;
    const h = c.heading ? `<h2>${esc(c.heading)}</h2>` : "";
    switch (s.kind) {
      case "hero":
        return `<header class="hero">
  ${c.eyebrow ? `<p class="eyebrow">${esc(c.eyebrow)}</p>` : ""}
  <h1>${esc(c.heading ?? site.name)}</h1>
  ${c.subheading ? `<p class="lede">${esc(c.subheading)}</p>` : ""}
  ${c.ctaLabel ? `<a class="btn" href="#contact">${esc(c.ctaLabel)}</a>` : ""}
</header>`;
      case "about":
        return `<section class="about">
  ${h}
  ${c.body ? `<p>${esc(c.body)}</p>` : ""}
</section>`;
      case "features":
        return `<section class="features">
  ${h}
  ${c.subheading ? `<p class="lede">${esc(c.subheading)}</p>` : ""}
  <div class="grid">
    ${(c.items ?? [])
      .map((i) => `<div class="card"><h3>${esc(i.title)}</h3>${i.body ? `<p>${esc(i.body)}</p>` : ""}</div>`)
      .join("\n    ")}
  </div>
</section>`;
      case "gallery":
        return `<section class="gallery">
  ${h}
  ${c.body ? `<p class="lede">${esc(c.body)}</p>` : ""}
  ${
    gallery.length
      ? `<div class="shots">${gallery
          .map(
            (a) =>
              `<figure><img src="${esc(a.url)}" alt="${esc(a.caption ?? a.filename)}" loading="lazy" />${
                a.caption ? `<figcaption>${esc(a.caption)}</figcaption>` : ""
              }</figure>`,
          )
          .join("")}</div>`
      : `<p class="empty">No pictures yet.</p>`
  }
</section>`;
      case "testimonials":
        return `<section class="quotes">
  ${h}
  ${c.subheading ? `<p class="lede">${esc(c.subheading)}</p>` : ""}
  <div class="grid">
    ${(c.items ?? [])
      .map(
        (i) =>
          `<blockquote><p>“${esc(i.body ?? "")}”</p><footer>${esc(i.title)}${i.meta ? ` · ${esc(i.meta)}` : ""}</footer></blockquote>`,
      )
      .join("\n    ")}
  </div>
</section>`;
      case "pricing":
        return `<section class="pricing">
  ${h}
  ${c.subheading ? `<p class="lede">${esc(c.subheading)}</p>` : ""}
  <div class="grid">
    ${(c.items ?? [])
      .map(
        (i) =>
          `<div class="card"><h3>${esc(i.title)}</h3>${i.meta ? `<p class="price">${esc(i.meta)}</p>` : ""}${i.body ? `<p>${esc(i.body)}</p>` : ""}</div>`,
      )
      .join("\n    ")}
  </div>
</section>`;
      case "cta":
        return `<section class="cta">
  ${h}
  ${c.body ? `<p class="lede">${esc(c.body)}</p>` : ""}
  ${c.ctaLabel ? `<a class="btn" href="#contact">${esc(c.ctaLabel)}</a>` : ""}
</section>`;
      case "contact":
        return `<section class="contact">
  ${h}
  ${c.body ? `<p class="lede">${esc(c.body)}</p>` : ""}
  <div class="grid">
    ${(c.items ?? [])
      .map((i) => `<div class="card"><h3>${esc(i.title)}</h3>${i.body ? `<p>${esc(i.body)}</p>` : ""}</div>`)
      .join("\n    ")}
  </div>
</section>`;
      case "stats":
        return `<section class="stats">
  ${h}
  <div class="grid narrow">
    ${(c.items ?? [])
      .map((i) => `<div><p class="num">${esc(i.title)}</p>${i.body ? `<p class="label">${esc(i.body)}</p>` : ""}</div>`)
      .join("\n    ")}
  </div>
</section>`;
      case "process":
        return `<section class="process">
  ${h}
  ${c.subheading ? `<p class="lede">${esc(c.subheading)}</p>` : ""}
  <div class="grid">
    ${(c.items ?? [])
      .map(
        (i, n) =>
          `<div class="card"><p class="step">${String(n + 1).padStart(2, "0")}</p><h3>${esc(i.title)}</h3>${i.body ? `<p>${esc(i.body)}</p>` : ""}</div>`,
      )
      .join("\n    ")}
  </div>
</section>`;
      case "products":
        return `<section class="products">
  ${h}
  ${c.subheading ? `<p class="lede">${esc(c.subheading)}</p>` : ""}
  <div class="grid">
    ${(c.items ?? [])
      .map(
        (i) =>
          `<div class="card"><h3>${esc(i.title)}</h3>${i.meta ? `<p class="cost">${esc(i.meta)}</p>` : ""}${i.body ? `<p>${esc(i.body)}</p>` : ""}</div>`,
      )
      .join("\n    ")}
  </div>
</section>`;
      case "team":
        return `<section class="team">
  ${h}
  ${c.subheading ? `<p class="lede">${esc(c.subheading)}</p>` : ""}
  <div class="grid">
    ${(c.items ?? [])
      .map(
        (i) =>
          `<div class="card"><h3>${esc(i.title)}</h3>${i.meta ? `<p class="role">${esc(i.meta)}</p>` : ""}${i.body ? `<p>${esc(i.body)}</p>` : ""}</div>`,
      )
      .join("\n    ")}
  </div>
</section>`;
      case "faq":
        return `<section class="faq">
  ${h}
  <div class="qa">
    ${(c.items ?? [])
      .map((i) => `<details><summary>${esc(i.title)}</summary>${i.body ? `<p>${esc(i.body)}</p>` : ""}</details>`)
      .join("\n    ")}
  </div>
</section>`;
      case "video": {
        const v = videoSource(c.url);
        const media =
          v?.type === "frame"
            ? `<div class="frame"><iframe src="${esc(v.src)}" title="${esc(c.heading ?? "Video")}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`
            : v?.type === "file"
              ? `<video src="${esc(v.src)}" controls></video>`
              : "";
        return `<section class="video">
  ${h}
  ${c.body ? `<p class="lede">${esc(c.body)}</p>` : ""}
  ${media}
</section>`;
      }
      default:
        return "";
    }
  };

  const links = navLinks(sections);
  const nav = links.length
    ? `<nav class="top"><strong>${esc(site.name)}</strong><div>${links
        .map((l) => `<a href="#${l.id}">${esc(l.label)}</a>`)
        .join("")}</div></nav>`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(site.name)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
<style>
  :root { --bg:${t.bg}; --ink:${t.ink}; --accent:${t.accent}; --muted:${t.muted}; --radius:${t.radius}px; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font-family:${body}; line-height:1.65; -webkit-font-smoothing:antialiased; }
  .wrap { max-width: 1040px; margin: 0 auto; padding: 0 28px; }
  section, header.hero { padding: 88px 0; }
  h1, h2, h3 { font-family:${display}; font-weight:600; letter-spacing:-0.02em; margin:0 0 16px; }
  h1 { font-size: clamp(40px, 6vw, 68px); line-height:1.04; }
  h2 { font-size: clamp(26px, 3.4vw, 38px); line-height:1.15; }
  h3 { font-size: 19px; }
  p { margin: 0 0 14px; max-width: 62ch; }
  .eyebrow { text-transform: uppercase; letter-spacing: .16em; font-size: 12px; font-weight:600; color: var(--accent); margin-bottom: 18px; }
  .lede { font-size: 19px; color: var(--muted); max-width: 58ch; }
  .btn { display:inline-block; margin-top: 12px; background: var(--accent); color: #fff; text-decoration:none; padding: 13px 26px; border-radius: var(--radius); font-weight:600; font-size:15px; }
  .grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 20px; margin-top: 34px; }
  .card { border: 1px solid color-mix(in srgb, var(--ink) 12%, transparent); border-radius: var(--radius); padding: 24px; }
  .card p { color: var(--muted); margin:0; font-size: 15px; }
  .price { font-family:${display}; font-size: 26px; color: var(--ink); margin: 6px 0 10px; }
  .shots { display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; margin-top: 30px; }
  .shots figure { margin:0; }
  .shots img { width:100%; height: 240px; object-fit: cover; border-radius: var(--radius); display:block; background: color-mix(in srgb, var(--ink) 8%, transparent); }
  figcaption { font-size: 13px; color: var(--muted); margin-top: 8px; }
  blockquote { margin:0; border-left: 2px solid var(--accent); padding-left: 20px; }
  blockquote p { font-family:${display}; font-size: 19px; }
  blockquote footer { font-size: 13px; color: var(--muted); }
  .cta { text-align:center; }
  .cta .lede { margin-left:auto; margin-right:auto; }
  .empty { color: var(--muted); font-style: italic; }
  html { scroll-behavior: smooth; }
  [id] { scroll-margin-top: 64px; }
  nav.top { position: sticky; top: 0; z-index: 5; display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; padding: 14px 0; background: var(--bg); border-bottom: 1px solid color-mix(in srgb, var(--ink) 10%, transparent); }
  nav.top strong { font-family:${display}; font-size: 18px; }
  nav.top div { display:flex; gap:18px; flex-wrap:wrap; font-size:14px; }
  nav.top a { color: var(--muted); text-decoration:none; }
  nav.top a:hover { color: var(--ink); }
  .grid.narrow { grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); }
  .num { font-family:${display}; font-size: 48px; font-weight:600; line-height:1.1; color: var(--accent); margin: 0 0 6px; }
  .label { color: var(--muted); margin:0; font-size: 15px; }
  .step { font-family:${display}; font-size: 28px; font-weight:600; color: var(--accent); margin: 0 0 8px; }
  .cost { font-family:${display}; font-size: 22px; color: var(--accent); margin: 4px 0 10px; }
  .role { color: var(--accent); font-size: 13px; font-weight:600; margin: 0 0 10px; }
  .qa { margin-top: 24px; max-width: 720px; }
  .qa details { border-bottom: 1px solid color-mix(in srgb, var(--ink) 12%, transparent); padding: 14px 0; }
  .qa summary { cursor: pointer; font-weight: 600; font-size: 17px; }
  .qa details p { color: var(--muted); margin: 10px 0 0; }
  .frame { position: relative; padding-bottom: 56.25%; height: 0; margin-top: 24px; }
  .frame iframe { position:absolute; inset:0; width:100%; height:100%; border:0; border-radius: var(--radius); }
  video { width:100%; margin-top: 24px; border-radius: var(--radius); }
  footer.site { padding: 40px 0 60px; border-top: 1px solid color-mix(in srgb, var(--ink) 10%, transparent); color: var(--muted); font-size: 13px; }
  @media (max-width: 640px) { section, header.hero { padding: 60px 0; } }
</style>
</head>
<body>
<div class="wrap">
${nav}
${sections.map((s) => `<div id="${anchorId(s.kind)}">${block(s)}</div>`).join("\n")}
<footer class="site">© ${new Date().getFullYear()} ${esc(site.name)}</footer>
</div>
</body>
</html>`;
}
