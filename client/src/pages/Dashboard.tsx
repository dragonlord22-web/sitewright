import { useState } from "react";
import { Link, useLocation } from "wouter";
import { ArrowRight, Layers, Plus, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trpc } from "@/_core/trpc";
import { useAuth } from "@/_core/useAuth";
import { PALETTES, TONES, paletteById, type Brief, type Tone } from "@shared/sitewright";

function timeAgo(iso: string | Date) {
  const then = new Date(iso).getTime();
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return days === 1 ? "yesterday" : `${days}d ago`;
}

const EMPTY_BRIEF: Brief = {
  businessName: "",
  whatItDoes: "",
  audience: "",
  tone: "warm",
  style: "",
};

export default function Dashboard() {
  const [, navigate] = useLocation();
  const { logout } = useAuth();
  const utils = trpc.useUtils();
  const sites = trpc.sites.list.useQuery();
  const mode = trpc.sites.assistantMode.useQuery();
  const create = trpc.sites.create.useMutation({
    onSuccess: (r) => {
      utils.sites.list.invalidate();
      navigate(`/sites/${r.id}`);
    },
  });
  const remove = trpc.sites.remove.useMutation({ onSuccess: () => utils.sites.list.invalidate() });

  const [open, setOpen] = useState(false);
  const [brief, setBrief] = useState<Brief>(EMPTY_BRIEF);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const canSubmit = brief.businessName.trim().length > 0 && brief.whatItDoes.trim().length > 0;

  const submit = () => {
    if (!canSubmit) return;
    create.mutate({ brief });
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Layers className="h-4 w-4" />
            </span>
            <span className="text-[16px] font-semibold tracking-tight">Sitewright</span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-[11.5px] text-muted-foreground sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              {mode.data?.mode === "model" ? "Model-assisted" : "Built-in engine"}
            </span>
            <Button size="sm" className="gap-1.5 rounded-full px-4" onClick={() => setOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> New site
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="rounded-full text-muted-foreground hover:text-foreground"
              onClick={async () => {
                await logout();
                navigate("/");
              }}
            >
              Log out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[clamp(26px,3.4vw,34px)] font-semibold tracking-[-0.025em]">Your sites</h1>
            <p className="mt-1.5 max-w-xl text-[13.5px] leading-relaxed text-muted-foreground">
              Pick up where you left off, or start something new. Your sites are saved to your account.
            </p>
          </div>
          {sites.data && sites.data.length > 0 && (
            <span className="text-[12.5px] text-muted-foreground">
              {sites.data.length} site{sites.data.length === 1 ? "" : "s"}
            </span>
          )}
        </div>

        {/* Loading */}
        {sites.isLoading && (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-48 animate-pulse rounded-2xl border border-border bg-card" />
            ))}
          </div>
        )}

        {/* Error */}
        {sites.isError && (
          <div className="mt-10 rounded-xl border border-destructive/40 bg-destructive/10 p-6">
            <p className="text-[14px] font-medium">Couldn't load your sites.</p>
            <p className="mt-1 text-[13px] text-muted-foreground">{sites.error.message}</p>
            <Button size="sm" variant="outline" className="mt-4" onClick={() => sites.refetch()}>
              Try again
            </Button>
          </div>
        )}

        {/* Empty state */}
        {sites.data && sites.data.length === 0 && (
          <div className="mt-10 overflow-hidden rounded-3xl border border-border bg-card shadow-[0_1px_2px_rgba(22,38,29,0.04)]">
            <div className="grid gap-8 p-10 md:grid-cols-[1.1fr_0.9fr] md:p-12">
              <div>
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent text-primary">
                  <Sparkles className="h-5 w-5" />
                </span>
                <h2 className="mt-5 text-[23px] font-semibold tracking-[-0.025em]">Let's build your first site</h2>
                <p className="mt-2 max-w-md text-[14px] leading-relaxed text-muted-foreground">
                  Tell us about your business in a sentence or two and we'll put together a first draft — hero, about,
                  features, gallery, testimonials and contact. You can change anything afterwards, just by asking.
                </p>
                <Button className="mt-6 gap-2 rounded-full px-5" onClick={() => setOpen(true)}>
                  Build my first site <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
              <div className="rounded-2xl border border-border bg-shell p-5">
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-primary">
                  A good brief looks like
                </p>
                <p className="mt-3 text-[13.5px] leading-relaxed text-foreground/90">
                  “A small-batch coffee roastery roasting single-origin beans every Tuesday and delivering them across
                  the city — for people who care where their coffee comes from. Warm and a little nostalgic.”
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Grid */}
        {sites.data && sites.data.length > 0 && (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {sites.data.map((s) => {
              const p = paletteById(s.theme.paletteId);
              return (
                <div
                  key={s.id}
                  className="group relative overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(22,38,29,0.04)] transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_16px_36px_-22px_rgba(22,38,29,0.35)]"
                >
                  <Link to={`/sites/${s.id}`} className="block">
                    <div className="h-32 w-full" style={{ background: s.theme.bg }}>
                      <div className="flex h-full flex-col justify-center gap-2 px-5">
                        <div className="h-2.5 w-2/3 rounded-full" style={{ background: s.theme.ink, opacity: 0.85 }} />
                        <div className="h-1.5 w-1/2 rounded-full" style={{ background: s.theme.muted, opacity: 0.5 }} />
                        <div
                          className="mt-1 h-5 w-20 rounded"
                          style={{ background: s.theme.accent, opacity: 0.9 }}
                        />
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="truncate text-[15.5px] font-semibold tracking-tight">{s.name}</h3>
                        <span className="shrink-0 rounded-full bg-muted px-2.5 py-0.5 text-[10.5px] text-muted-foreground">
                          {p.name}
                        </span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-muted-foreground">
                        {s.brief.whatItDoes}
                      </p>
                      <p className="mt-3 text-[11.5px] text-muted-foreground">Edited {timeAgo(s.updatedAt)}</p>
                    </div>
                  </Link>
                  <button
                    aria-label="Delete site"
                    onClick={() => setConfirmDelete(s.id)}
                    className="absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-full bg-card/90 text-muted-foreground opacity-0 shadow-sm backdrop-blur transition-opacity hover:text-destructive group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* New site modal */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#16261d]/35 p-4 backdrop-blur-sm sm:p-8">
          <div className="sw-fade-up my-auto w-full max-w-2xl rounded-3xl border border-border bg-card shadow-[0_40px_100px_-40px_rgba(22,38,29,0.5)]">
            <div className="flex items-start justify-between border-b border-border p-6">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.02em]">Tell us about your site</h2>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  A few sentences is plenty \u2014 we'll fill in the rest.
                </p>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 p-6">
              <div>
                <label className="text-[12.5px] font-medium text-foreground/90">What's it called?</label>
                <Input
                  className="mt-1.5"
                  placeholder="Harbour Coffee"
                  value={brief.businessName}
                  onChange={(e) => setBrief({ ...brief, businessName: e.target.value })}
                  autoFocus
                />
              </div>

              <div>
                <label className="text-[12.5px] font-medium text-foreground/90">What do you do?</label>
                <textarea
                  className="mt-1.5 min-h-[92px] w-full resize-y rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  placeholder="A small-batch coffee roastery roasting single-origin beans every Tuesday and delivering them across the city."
                  value={brief.whatItDoes}
                  onChange={(e) => setBrief({ ...brief, whatItDoes: e.target.value })}
                />
              </div>

              <div>
                <label className="text-[12.5px] font-medium text-foreground/90">
                  Who's it for? <span className="font-normal text-muted-foreground">(optional)</span>
                </label>
                <Input
                  className="mt-1.5"
                  placeholder="people who care where their coffee comes from"
                  value={brief.audience}
                  onChange={(e) => setBrief({ ...brief, audience: e.target.value })}
                />
              </div>

              <div>
                <label className="text-[12.5px] font-medium text-foreground/90">How should it feel?</label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {TONES.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setBrief({ ...brief, tone: t.id as Tone })}
                      className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                        brief.tone === t.id
                          ? "border-primary bg-accent ring-1 ring-primary/30"
                          : "border-border bg-card hover:border-primary/40"
                      }`}
                    >
                      <span className="block text-[12.5px] font-medium">{t.label}</span>
                      <span className="block text-[11px] text-muted-foreground">{t.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[12.5px] font-medium text-foreground/90">
                  Anything else? <span className="font-normal text-muted-foreground">(optional)</span>
                </label>
                <Input
                  className="mt-1.5"
                  placeholder="Warm, tactile, a little nostalgic"
                  value={brief.style}
                  onChange={(e) => setBrief({ ...brief, style: e.target.value })}
                />
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-border bg-shell px-3 py-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                <p className="text-[11.5px] text-muted-foreground">
                  {mode.data?.mode === "model"
                    ? "Model-assisted copy is on (OPENAI_API_KEY is configured)."
                    : "Using the built-in generator. Add OPENAI_API_KEY under Web Admin → Secrets for model-written copy."}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-border p-6">
              <div className="flex items-center gap-1.5">
                {PALETTES.slice(0, 6).map((p) => (
                  <span
                    key={p.id}
                    title={p.name}
                    className="h-4 w-4 rounded-full border border-border"
                    style={{ background: p.accent }}
                  />
                ))}
                <span className="ml-1 text-[11px] text-muted-foreground">palette follows the tone</span>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={submit} disabled={!canSubmit || create.isPending} className="gap-2 rounded-full px-5">
                  {create.isPending ? (
                    <>
                      <span className="sw-pulse">Building…</span>
                    </>
                  ) : (
                    <>
                      Build it <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </div>
            </div>
            {create.isError && (
              <p className="border-t border-destructive/30 bg-destructive/10 px-6 py-3 text-[12.5px] text-destructive-foreground">
                {create.error.message}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#16261d]/35 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-[0_30px_80px_-40px_rgba(22,38,29,0.5)]">
            <h3 className="text-[15px] font-semibold">Delete this site?</h3>
            <p className="mt-2 text-[13px] text-muted-foreground">
              Its sections, pictures and chat history go with it. This can't be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(null)}>
                Keep it
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={remove.isPending}
                onClick={() => {
                  remove.mutate({ id: confirmDelete });
                  setConfirmDelete(null);
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
