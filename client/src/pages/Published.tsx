import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { useParams } from "wouter";
import { SiteRenderer } from "@/components/SiteRenderer";
import { trpc } from "@/_core/trpc";
import type { SectionKind } from "@shared/sitewright";

// Public page for a built site: the site only, no builder toolbar.
// Share this link: /s/<site id>
export default function Published({ refOverride }: { refOverride?: string }) {
  const params = useParams<{ id: string }>();
  const ref = refOverride ?? params.id ?? "";
  const data = trpc.sites.byRef.useQuery({ ref }, { enabled: ref.length >= 8, refetchOnWindowFocus: false });

  const siteName = data.data?.site.name;
  useEffect(() => {
    if (!siteName) return;
    const before = document.title;
    document.title = siteName;
    return () => {
      document.title = before;
    };
  }, [siteName]);

  if (data.isLoading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (data.isError || !data.data) {
    return <div className="grid min-h-screen place-items-center p-8">This site is not available.</div>;
  }

  const { site, sections, assets } = data.data;
  return (
    <SiteRenderer
      name={site.name}
      theme={site.theme}
      brief={site.brief}
      sections={sections.map((s) => ({ id: s.id, kind: s.kind as SectionKind, content: s.content }))}
      assets={assets.map((a) => ({ id: a.id, url: a.url, filename: a.filename, caption: a.caption }))}
    />
  );
}
