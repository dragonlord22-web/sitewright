import { Link, useParams } from "wouter";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteRenderer } from "@/components/SiteRenderer";
import { trpc } from "@/_core/trpc";
import type { SectionKind } from "@shared/sitewright";

export default function Preview() {
  const params = useParams<{ id: string }>();
  const id = params.id ?? "";
  const utils = trpc.useUtils();
  const data = trpc.sites.get.useQuery({ id }, { enabled: !!id, refetchOnWindowFocus: false });

  const doExport = async () => {
    const { html, filename } = await utils.client.sites.exportHtml.query({ id });
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (data.isLoading) {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <div className="flex items-center gap-2.5 text-[13px] text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading preview…
        </div>
      </div>
    );
  }

  if (data.isError || !data.data) {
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

  const { site, sections, assets } = data.data;

  return (
    <div className="min-h-screen bg-background">
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur">
        <div className="flex items-center gap-2">
          <Link
            to={`/sites/${id}`}
            className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to builder
          </Link>
          <span className="text-[12px] text-muted-foreground">·</span>
          <span className="text-[12.5px] font-medium">{site.name}</span>
        </div>
        <Button size="sm" variant="outline" className="h-8 gap-1.5 rounded-full border-border bg-card text-[11.5px]" onClick={doExport}>
          <Download className="h-3 w-3" /> Export HTML
        </Button>
      </div>
      <SiteRenderer
        name={site.name}
        theme={site.theme}
        brief={site.brief}
        sections={sections.map((s) => ({ id: s.id, kind: s.kind as SectionKind, content: s.content }))}
        assets={assets.map((a) => ({ id: a.id, url: a.url, filename: a.filename, caption: a.caption }))}
      />
    </div>
  );
}
