import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "wouter";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Check,
  Copy,
  Download,
  Eye,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SiteRenderer } from "@/components/SiteRenderer";
import { trpc } from "@/_core/trpc";
import { publicUrl } from "@/_core/public-url";
import {
  ALL_KINDS,
  SECTION_LABELS,
  paletteById,
  type SectionContent,
  type SectionKind,
} from "@shared/sitewright";

type Tab = "sections" | "images";
// On phones only one panel shows at a time. From the lg breakpoint up, all three show.
type Panel = "assistant" | "preview" | "sections";

const SUGGESTIONS = [
  "Give me ideas for this site",
  "Add a pricing section",
  "Make the palette warmer",
  "Make the hero shorter",
  "Rewrite it in a bolder tone",
];

export default function Builder() {
  const params = useParams<{ id: string }>();
  const id = params.id ?? "";
  const utils = trpc.useUtils();
  const data = trpc.sites.get.useQuery({ id }, { enabled: !!id, refetchOnWindowFocus: false });
  const mode = trpc.sites.assistantMode.useQuery();

  const instruct = trpc.sites.instruct.useMutation({
    onSuccess: () => utils.sites.get.invalidate({ id }),
  });
  const moveSection = trpc.sites.moveSection.useMutation({ onSuccess: () => utils.sites.get.invalidate({ id }) });
  const addSection = trpc.sites.addSection.useMutation({ onSuccess: () => utils.sites.get.invalidate({ id }) });
  const removeSection = trpc.sites.removeSection.useMutation({ onSuccess: () => utils.sites.get.invalidate({ id }) });
  const updateSection = trpc.sites.updateSection.useMutation({ onSuccess: () => utils.sites.get.invalidate({ id }) });
  const captionAsset = trpc.sites.captionAsset.useMutation({ onSuccess: () => utils.sites.get.invalidate({ id }) });
  const removeAsset = trpc.sites.removeAsset.useMutation({ onSuccess: () => utils.sites.get.invalidate({ id }) });
  const addAsset = trpc.sites.addAsset.useMutation({ onSuccess: () => utils.sites.get.invalidate({ id }) });
  const uploadUrl = trpc.files.uploadUrl.useMutation();
  const commit = trpc.files.commit.useMutation();
  const uploadInline = trpc.files.uploadInline.useMutation();
  const storageMode = trpc.files.storageMode.useQuery();

  const [tab, setTab] = useState<Tab>("sections");
  const [panel, setPanel] = useState<Panel>("assistant");
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const chatEnd = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const site = data.data?.site;
  const sections = data.data?.sections ?? [];
  const assets = data.data?.assets ?? [];
  const messages = data.data?.messages ?? [];

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, pending]);

  const send = (text: string) => {
    const t = text.trim();
    if (!t || instruct.isPending) return;
    setDraft("");
    setPending(t);
    instruct.mutate(
      { id, instruction: t },
      { onSettled: () => setPending(null) },
    );
  };

  const onFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);
    setUploading(true);
    const inline = storageMode.data?.mode === "inline";
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) {
          setUploadError(`${file.name} isn't an image — PNG, JPEG, GIF, WebP or AVIF only.`);
          continue;
        }
        if (inline) {
          // No object store on this deployment: send the bytes to the server,
          // which stores them as a data URL on the asset row.
          if (file.size > 2 * 1024 * 1024) {
            setUploadError(`${file.name} is over 2 MB — resize it and try again.`);
            continue;
          }
          const dataBase64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const result = String(reader.result ?? "");
              resolve(result.slice(result.indexOf(",") + 1));
            };
            reader.onerror = () => reject(new Error(`Couldn't read ${file.name}`));
            reader.readAsDataURL(file);
          });
          const rec = await uploadInline.mutateAsync({
            name: file.name,
            contentType: file.type,
            dataBase64,
          });
          await addAsset.mutateAsync({
            id,
            url: rec.url,
            filename: file.name,
            mime: file.type,
            size: rec.size,
          });
          continue;
        }
        const { key, uploadUrl: putUrl, publicPath } = await uploadUrl.mutateAsync({
          name: file.name,
          contentType: file.type,
        });
        const res = await fetch(putUrl, { method: "PUT", body: file, headers: { "content-type": file.type } });
        if (!res.ok) throw new Error(`Upload failed for ${file.name}`);
        const rec = await commit.mutateAsync({ key, name: file.name });
        await addAsset.mutateAsync({
          id,
          url: publicPath,
          filename: file.name,
          mime: file.type,
          size: rec.size,
        });
      }
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const copyLink = async () => {
    const slug =
      (site?.name ?? "")
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40)
        .replace(/-+$/, "") || "site";
    const url = publicUrl(`/s/${slug}-${id.slice(0, 8)}`);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt("Copy your site link:", url);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const doExport = async () => {
    setExporting(true);
    try {
      const { html, filename } = await utils.client.sites.exportHtml.query({ id });
      const blob = new Blob([html], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const missingKinds = useMemo(
    () => ALL_KINDS.filter((k) => !sections.some((s) => s.kind === k)),
    [sections],
  );

  if (data.isLoading) {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <div className="flex items-center gap-2.5 text-[13px] text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Opening the builder…
        </div>
      </div>
    );
  }

  if (data.isError || !site) {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-6">
        <div className="max-w-sm text-center">
          <h1 className="text-[20px] font-semibold tracking-tight">That site isn't here</h1>
          <p className="mt-2 text-[13.5px] text-muted-foreground">
            {data.error?.message ?? "It may have been deleted."}
          </p>
          <Link to="/dashboard">
            <Button className="mt-5 gap-2">
              <ArrowLeft className="h-4 w-4" /> Back to my sites
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const palette = paletteById(site.theme.paletteId);

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-background">
      {/* Top bar */}
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border bg-card px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/dashboard"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Back to my sites"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-[14.5px] font-semibold tracking-tight">{site.name}</h1>
            <p className="truncate text-[11px] text-muted-foreground">
              {sections.length} sections · {palette.name} palette · {assets.length} picture
              {assets.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-border bg-shell px-3 py-1.5 text-[11px] text-muted-foreground md:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            {mode.data?.mode === "model" ? "Model-assisted" : "Built-in engine"}
          </span>
          <Button size="sm" variant="outline" className="gap-1.5 rounded-full border-border bg-card" onClick={doExport} disabled={exporting}>
            {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">Export HTML</span>
          </Button>
          <Button size="sm" variant="outline" className="gap-1.5 rounded-full border-border bg-card" onClick={copyLink}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{copied ? "Copied" : "Copy link"}</span>
          </Button>
          <Link to={`/sites/${id}/preview`}>
            <Button size="sm" className="gap-1.5 rounded-full px-4">
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Preview</span>
            </Button>
          </Link>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* ── Assistant rail ─────────────────────────────────────────────── */}
        <aside className={`${panel === "assistant" ? "flex" : "hidden"} min-h-0 w-full shrink-0 flex-col bg-card lg:flex lg:w-[340px] lg:border-r lg:border-border`}>
          <div className="flex items-center gap-2 border-b border-border px-4 py-3.5">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent text-primary">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <span className="text-[13px] font-semibold tracking-tight">Assistant</span>
            <span className="ml-auto text-[10.5px] text-muted-foreground">edits the page live</span>
          </div>

          <div className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto bg-shell px-4 py-4">
            {messages.length === 0 && !pending && (
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="text-[12.5px] font-medium">Hi — what should we change?</p>
                <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                  Tell me what to change, or ask for ideas. I edit the page directly — the canvas updates as we go.
                </p>
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={`max-w-[92%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed ${
                    m.role === "user"
                      ? "rounded-br-md bg-primary text-primary-foreground shadow-sm"
                      : "rounded-bl-md border border-border bg-card text-foreground/90"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}

            {pending && (
              <>
                <div className="flex justify-end">
                  <div className="max-w-[92%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2.5 text-[12.5px] text-primary-foreground shadow-sm">
                    {pending}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                  <span className="sw-pulse">Working on it…</span>
                </div>
              </>
            )}
            <div ref={chatEnd} />
          </div>

          {instruct.isError && (
            <p className="border-t border-destructive/30 bg-destructive/10 px-4 py-2 text-[11.5px] text-destructive-foreground">
              {instruct.error.message}
            </p>
          )}

          <div className="border-t border-border bg-card p-3">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {SUGGESTIONS.slice(0, 3).map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  disabled={instruct.isPending}
                  className="rounded-full border border-border bg-shell px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-foreground disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                send(draft);
              }}
            >
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(draft);
                  }
                }}
                rows={2}
                placeholder="Add a pricing section…"
                className="scroll-thin min-h-[44px] flex-1 resize-none rounded-xl border border-input bg-shell px-3 py-2 text-[12.5px] placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              <Button type="submit" size="icon" className="rounded-full" disabled={!draft.trim() || instruct.isPending} aria-label="Send">
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </aside>

        {/* ── Canvas ─────────────────────────────────────────────────────── */}
        <main className={`${panel === "preview" ? "block" : "hidden"} scroll-thin min-w-0 flex-1 overflow-y-auto bg-shell p-3 lg:block lg:p-5`}>
          <div className="mx-auto max-w-[900px]">
            <div className="mb-3 flex items-center justify-between">
              <span className="rounded-full border border-border bg-card px-3 py-1 text-[11px] text-muted-foreground">
                {site.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "site"} — live canvas
              </span>
              <span className="text-[11px] text-muted-foreground">Updates as you edit</span>
            </div>
            <div className="overflow-hidden rounded-2xl border border-border bg-canvas shadow-[0_18px_50px_-30px_rgba(22,38,29,0.4)]">
              <SiteRenderer
                name={site.name}
                theme={site.theme}
                brief={site.brief}
                sections={sections.map((s) => ({ id: s.id, kind: s.kind as SectionKind, content: s.content }))}
                assets={assets.map((a) => ({ id: a.id, url: a.url, filename: a.filename, caption: a.caption }))}
              />
            </div>
          </div>
        </main>

        {/* ── Right panel ────────────────────────────────────────────────── */}
        <aside className={`${panel === "sections" ? "flex" : "hidden"} min-h-0 w-full shrink-0 flex-col bg-card lg:flex lg:w-[320px] lg:border-l lg:border-border`}>
          <div className="flex shrink-0 border-b border-border">
            <button
              onClick={() => setTab("sections")}
              className={`flex flex-1 items-center justify-center gap-1.5 py-3.5 text-[12px] font-medium transition-colors ${
                tab === "sections" ? "border-b-2 border-primary text-primary" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Layers className="h-3.5 w-3.5" /> Sections
            </button>
            <button
              onClick={() => setTab("images")}
              className={`flex flex-1 items-center justify-center gap-1.5 py-3.5 text-[12px] font-medium transition-colors ${
                tab === "images" ? "border-b-2 border-primary text-primary" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" /> Images
              {assets.length > 0 && (
                <span className="rounded-full bg-muted px-1.5 text-[10px] text-muted-foreground">{assets.length}</span>
              )}
            </button>
          </div>

          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto bg-shell p-3">
            {tab === "sections" ? (
              <div className="space-y-2">
                {sections.map((s, i) => {
                  const isEditing = editing === s.id;
                  return (
                    <div key={s.id} className="rounded-xl border border-border bg-card">
                      <div className="flex items-center gap-1.5 px-2.5 py-2">
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-muted text-[10px] font-medium text-muted-foreground">{i + 1}</span>
                        <button
                          onClick={() => setEditing(isEditing ? null : s.id)}
                          className="min-w-0 flex-1 truncate text-left text-[12.5px] font-medium hover:text-primary"
                        >
                          {SECTION_LABELS[s.kind as SectionKind] ?? s.kind}
                        </button>
                        <button
                          onClick={() => moveSection.mutate({ id, sectionId: s.id, direction: "up" })}
                          disabled={i === 0}
                          className="grid h-6 w-6 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                          aria-label="Move up"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => moveSection.mutate({ id, sectionId: s.id, direction: "down" })}
                          disabled={i === sections.length - 1}
                          className="grid h-6 w-6 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                          aria-label="Move down"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => removeSection.mutate({ id, sectionId: s.id })}
                          disabled={sections.length <= 1}
                          className="grid h-6 w-6 place-items-center rounded text-muted-foreground hover:bg-destructive/15 hover:text-destructive disabled:opacity-30"
                          aria-label="Remove section"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {isEditing && (
                        <SectionEditor
                          content={s.content}
                          onSave={(content) => {
                            updateSection.mutate({ id, sectionId: s.id, content });
                            setEditing(null);
                          }}
                          onCancel={() => setEditing(null)}
                        />
                      )}
                    </div>
                  );
                })}

                {sections.length === 0 && (
                  <div className="rounded-xl border border-dashed border-border bg-card p-5 text-center">
                    <p className="text-[12.5px] font-medium">No sections</p>
                    <p className="mt-1 text-[11.5px] text-muted-foreground">
                      Add one below, or ask the assistant to build the page.
                    </p>
                  </div>
                )}

                <div className="pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full gap-1.5 rounded-full border-border bg-card"
                    onClick={() => setAddOpen((v) => !v)}
                    disabled={missingKinds.length === 0}
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    {missingKinds.length === 0 ? "All sections added" : "Add a section"}
                  </Button>
                  {addOpen && missingKinds.length > 0 && (
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      {missingKinds.map((k) => (
                        <button
                          key={k}
                          onClick={() => {
                            addSection.mutate({ id, kind: k });
                            setAddOpen(false);
                          }}
                          className="rounded-lg border border-border bg-card px-2 py-1.5 text-[11.5px] text-muted-foreground hover:border-primary/40 hover:bg-accent hover:text-foreground"
                        >
                          {SECTION_LABELS[k]}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/png,image/jpeg,image/gif,image/webp,image/avif"
                  multiple
                  className="hidden"
                  onChange={(e) => onFiles(e.target.files)}
                />
                <button
                  onClick={() => fileInput.current?.click()}
                  disabled={uploading}
                  className="flex w-full flex-col items-center gap-2 rounded-2xl border border-dashed border-primary/35 bg-card px-4 py-8 text-center transition-colors hover:border-primary/60 hover:bg-accent/50 disabled:opacity-60"
                >
                  {uploading ? (
                    <Loader2 className="h-5 w-5 animate-spin text-primary" />
                  ) : (
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-accent text-primary">
                      <Upload className="h-4.5 w-4.5" />
                    </span>
                  )}
                  <span className="text-[12.5px] font-medium">
                    {uploading ? "Uploading…" : "Add pictures"}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {storageMode.data?.mode === "inline"
                      ? "PNG, JPEG, GIF, WebP or AVIF · up to 2 MB each"
                      : "PNG, JPEG, GIF, WebP or AVIF"}
                  </span>
                </button>

                {uploadError && (
                  <p className="rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-[11.5px] text-destructive-foreground">
                    {uploadError}
                  </p>
                )}

                {assets.length === 0 && !uploading && (
                  <div className="rounded-xl border border-border bg-card p-4">
                    <p className="text-[12px] font-medium">No pictures yet</p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                      Anything you add here appears in the Gallery section, in this order. Add a caption to give it a
                      label.
                    </p>
                  </div>
                )}

                {assets.map((a) => (
                  <div key={a.id} className="overflow-hidden rounded-xl border border-border bg-card">
                    <img
                      src={a.url}
                      alt={a.caption ?? a.filename}
                      className="h-28 w-full object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />
                    <div className="space-y-1.5 p-2.5">
                      <p className="truncate text-[11px] text-muted-foreground">{a.filename}</p>
                      <Input
                        defaultValue={a.caption ?? ""}
                        placeholder="Caption (optional)"
                        className="h-7 text-[11.5px]"
                        onBlur={(e) => {
                          if ((a.caption ?? "") !== e.target.value) {
                            captionAsset.mutate({ id, assetId: a.id, caption: e.target.value });
                          }
                        }}
                      />
                      <button
                        onClick={() => removeAsset.mutate({ id, assetId: a.id })}
                        className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Phone navigation: one panel at a time */}
      <nav className="flex shrink-0 border-t border-border bg-card lg:hidden" aria-label="Builder panels">
        {(
          [
            { id: "assistant", label: "Assistant", Icon: Sparkles },
            { id: "preview", label: "Preview", Icon: Eye },
            { id: "sections", label: "Sections", Icon: Layers },
          ] as const
        ).map(({ id: pid, label, Icon }) => (
          <button
            key={pid}
            onClick={() => setPanel(pid)}
            aria-current={panel === pid ? "page" : undefined}
            className={`flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium ${
              panel === pid ? "text-primary" : "text-muted-foreground"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

function SectionEditor({
  content,
  onSave,
  onCancel,
}: {
  content: SectionContent;
  onSave: (c: SectionContent) => void;
  onCancel: () => void;
}) {
  const [c, setC] = useState<SectionContent>(content);
  const field = "w-full rounded-lg border border-input bg-shell px-2.5 py-1.5 text-[12px] placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

  return (
    <div className="space-y-2 border-t border-border p-2.5">
      {(["eyebrow", "heading", "subheading", "ctaLabel", "url"] as const).map((k) =>
        c[k] !== undefined ? (
          <div key={k}>
            <label className="text-[10.5px] uppercase tracking-wide text-muted-foreground">{k}</label>
            <input className={field} value={c[k] ?? ""} onChange={(e) => setC({ ...c, [k]: e.target.value })} />
          </div>
        ) : null,
      )}
      {c.body !== undefined && (
        <div>
          <label className="text-[10.5px] uppercase tracking-wide text-muted-foreground">body</label>
          <textarea
            className={`${field} min-h-[64px] resize-y`}
            value={c.body ?? ""}
            onChange={(e) => setC({ ...c, body: e.target.value })}
          />
        </div>
      )}
      {c.items && c.items.length > 0 && (
        <div className="space-y-2">
          <label className="text-[10.5px] uppercase tracking-wide text-muted-foreground">items</label>
          {c.items.map((it, i) => (
            <div key={i} className="space-y-1 rounded-lg border border-border bg-shell p-2">
              <input
                className={field}
                value={it.title}
                placeholder="Title"
                onChange={(e) => {
                  const items = [...(c.items ?? [])];
                  items[i] = { ...items[i], title: e.target.value };
                  setC({ ...c, items });
                }}
              />
              <input
                className={field}
                value={it.body ?? ""}
                placeholder="Body"
                onChange={(e) => {
                  const items = [...(c.items ?? [])];
                  items[i] = { ...items[i], body: e.target.value };
                  setC({ ...c, items });
                }}
              />
              {it.meta !== undefined && (
                <input
                  className={field}
                  value={it.meta ?? ""}
                  placeholder="Meta (price, role…)"
                  onChange={(e) => {
                    const items = [...(c.items ?? [])];
                    items[i] = { ...items[i], meta: e.target.value };
                    setC({ ...c, items });
                  }}
                />
              )}
            </div>
          ))}
        </div>
      )}
      <div className="flex justify-end gap-1.5 pt-1">
        <Button size="sm" variant="ghost" className="h-7 text-[11.5px]" onClick={onCancel}>
          <X className="h-3 w-3" /> Cancel
        </Button>
        <Button size="sm" className="h-7 gap-1 rounded-full text-[11.5px]" onClick={() => onSave(c)}>
          Save <ArrowRight className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}
