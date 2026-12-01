import { Link } from "wouter";
import { useAuth } from "@/_core/useAuth";
import { ArrowRight, Sparkles, Image as ImageIcon, Wand2, Layers, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteRenderer } from "@/components/SiteRenderer";
import { draftSite, type Brief } from "@shared/sitewright";

const SAMPLE_BRIEF: Brief = {
  businessName: "Harbour Coffee",
  whatItDoes: "A small-batch coffee roastery roasting single-origin beans every Tuesday and delivering them across the city",
  audience: "people who care where their coffee comes from",
  tone: "minimal",
  style: "clean, calm, quietly confident",
};

const sample = draftSite(SAMPLE_BRIEF);

const STEPS = [
  {
    icon: Wand2,
    title: "Tell us about it",
    body: "A sentence or two about what you do and who it's for. That's the whole brief — no forms to fight.",
  },
  {
    icon: Sparkles,
    title: "We build the page",
    body: "A real page comes back — hero, about, features, gallery, testimonials, contact — with copy written for you.",
  },
  {
    icon: ImageIcon,
    title: "Add your pictures",
    body: "Drop in photos from the Images panel. They land in the gallery in the order you arrange them.",
  },
  {
    icon: Layers,
    title: "Keep tweaking",
    body: "“Add a pricing section.” “Make it warmer.” “Shorten the hero.” Just say it — the page changes as you talk.",
  },
];

const PROMISES = ["Free to try", "Saved to your account", "Export as HTML"];

export default function Home() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Layers className="h-4 w-4" />
            </span>
            <span className="text-[16px] font-semibold tracking-tight">Sitewright</span>
          </Link>
          <nav className="flex items-center gap-2">
            <Link to={user ? "/dashboard" : "/login"}>
              <Button variant="ghost" size="sm" className="rounded-full text-muted-foreground hover:text-foreground">
                {user ? "My sites" : "Log in"}
              </Button>
            </Link>
            <Link to="/dashboard">
              <Button size="sm" className="gap-1.5 rounded-full px-4">
                Start building <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-56 h-[520px]"
          style={{
            background:
              "radial-gradient(50% 55% at 50% 0%, color-mix(in srgb, var(--primary) 16%, transparent), transparent 72%)",
          }}
        />
        <div className="relative mx-auto max-w-6xl px-6 pb-14 pt-20 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-[12.5px] font-medium text-muted-foreground shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            Your website, built by talking
          </span>
          <h1 className="mx-auto mt-7 max-w-3xl text-balance text-[clamp(38px,6vw,66px)] font-semibold leading-[1.02] tracking-[-0.035em]">
            Say what you do.
            <br />
            <span className="text-primary">Get a website.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-[17px] leading-relaxed text-muted-foreground">
            Describe your business in a couple of sentences and Sitewright builds a real, multi-section page for you.
            Then keep chatting — add pictures, change the colours, ask for ideas.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Link to="/dashboard">
              <Button size="lg" className="gap-2 rounded-full px-7 shadow-sm">
                Build my site <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <a href="#how">
              <Button size="lg" variant="outline" className="rounded-full border-border bg-card px-7">
                See how it works
              </Button>
            </a>
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            {PROMISES.map((p) => (
              <span key={p} className="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                <Check className="h-3.5 w-3.5 text-primary" /> {p}
              </span>
            ))}
          </div>
        </div>

        {/* Sample output */}
        <div className="relative mx-auto max-w-5xl px-6 pb-24">
          <div className="overflow-hidden rounded-3xl border border-border bg-card p-2 shadow-[0_30px_80px_-40px_rgba(22,38,29,0.35)]">
            <div className="flex items-center gap-2 px-3 py-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#e6b3ae]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#e8d9a8]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#b6d8bf]" />
              <span className="ml-3 rounded-full bg-muted px-3 py-1 text-[11px] text-muted-foreground">
                harbour-coffee — built in one pass
              </span>
            </div>
            <div className="max-h-[520px] overflow-hidden rounded-2xl border border-border/70">
              <SiteRenderer
                name={sample.name}
                theme={sample.theme}
                brief={SAMPLE_BRIEF}
                sections={sample.sections.map((s, i) => ({ id: `s${i}`, ...s }))}
                assets={[]}
                compact
              />
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-t border-border/60 bg-shell">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-primary">How it works</p>
            <h2 className="mt-3 text-[clamp(26px,3.4vw,38px)] font-semibold leading-tight tracking-[-0.025em]">
              Four easy steps. The third one is the fun part.
            </h2>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <div
                key={s.title}
                className="rounded-2xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(22,38,29,0.04)] transition-shadow hover:shadow-[0_12px_30px_-18px_rgba(22,38,29,0.3)]"
              >
                <div className="flex items-center justify-between">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-primary">
                    <s.icon className="h-4.5 w-4.5" />
                  </span>
                  <span className="text-[12px] font-medium text-muted-foreground">0{i + 1}</span>
                </div>
                <h3 className="mt-5 text-[15.5px] font-semibold tracking-tight">{s.title}</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Honest note */}
      <section className="border-t border-border/60">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <div className="rounded-2xl border border-border bg-card p-7">
            <h3 className="text-[15.5px] font-semibold tracking-tight">What this is, plainly</h3>
            <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-muted-foreground">
              The builder runs a real generator in this app's own server code — it composes structure, copy and
              palettes from your brief and applies your instructions. If an{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 text-[12px] text-foreground/80">OPENAI_API_KEY</code> is
              added under Web Admin → Secrets, the assistant also calls that model for richer copy, and the panel tells
              you which mode is active. It never pretends a model ran when it didn't. There's no custom domain and no
              hosting of the generated site — you preview it here and can export it as a single HTML file.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-border/60 bg-shell">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-8 text-[12.5px] text-muted-foreground sm:flex-row">
          <span>Sitewright — a friendlier way to build a website.</span>
          <Link to="/dashboard" className="font-medium text-primary hover:underline">
            Open the builder →
          </Link>
        </div>
      </footer>
    </div>
  );
}
