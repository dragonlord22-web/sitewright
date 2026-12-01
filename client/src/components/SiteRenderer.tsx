import { anchorId, navLinks, videoSource } from "@shared/sitewright";
import type { Asset, Brief, SectionContent, SectionKind, Theme } from "@shared/sitewright";

// The live canvas. Deliberately mirrors renderSiteHtml() in shared/sitewright.ts
// so what you see here is what the exported file looks like. Inline styles (not
// Tailwind) because the generated site must not inherit the builder's dark shell.

export interface RenderSection {
  id: string;
  kind: SectionKind;
  content: SectionContent;
}

function fontStack(t: Theme) {
  return t.fontPairing === "serif-sans"
    ? { display: "'Fraunces', Georgia, serif", body: "'Inter', system-ui, sans-serif" }
    : { display: "'Inter', system-ui, sans-serif", body: "'Inter', system-ui, sans-serif" };
}

export function SiteRenderer({
  name,
  theme,
  brief,
  sections,
  assets,
  compact = false,
}: {
  name: string;
  theme: Theme;
  brief: Brief;
  sections: RenderSection[];
  assets: Asset[];
  compact?: boolean;
}) {
  const t = theme;
  const f = fontStack(t);
  const pad = compact ? "44px 0" : "88px 0";
  const h1 = compact ? "clamp(30px, 4.4vw, 46px)" : "clamp(40px, 6vw, 68px)";
  const h2 = compact ? "clamp(22px, 2.8vw, 30px)" : "clamp(26px, 3.4vw, 38px)";
  const gallery = assets.filter((a) => a.url);
  const links = navLinks(sections);

  const H2 = ({ children }: { children?: string }) =>
    children ? (
      <h2 style={{ fontFamily: f.display, fontWeight: 600, letterSpacing: "-0.02em", fontSize: h2, lineHeight: 1.15, margin: "0 0 16px" }}>
        {children}
      </h2>
    ) : null;

  const Lede = ({ children }: { children?: string }) =>
    children ? (
      <p style={{ fontSize: compact ? 16 : 19, color: t.muted, maxWidth: "58ch", margin: "0 0 14px" }}>{children}</p>
    ) : null;

  const Btn = ({ label }: { label?: string }) =>
    label ? (
      <span
        style={{
          display: "inline-block",
          marginTop: 12,
          background: t.accent,
          color: "#fff",
          padding: compact ? "10px 20px" : "13px 26px",
          borderRadius: t.radius,
          fontWeight: 600,
          fontSize: 15,
        }}
      >
        {label}
      </span>
    ) : null;

  const grid: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: 20,
    marginTop: 34,
  };
  const card: React.CSSProperties = {
    border: `1px solid color-mix(in srgb, ${t.ink} 12%, transparent)`,
    borderRadius: t.radius,
    padding: 24,
  };

  const block = (s: RenderSection) => {
    const c = s.content;
    const base: React.CSSProperties = { padding: pad };
    switch (s.kind) {
      case "hero":
        return (
          <header key={s.id} style={{ ...base, paddingTop: compact ? 56 : 96 }}>
            {c.eyebrow && (
              <p
                style={{
                  textTransform: "uppercase",
                  letterSpacing: "0.16em",
                  fontSize: 12,
                  fontWeight: 600,
                  color: t.accent,
                  margin: "0 0 18px",
                }}
              >
                {c.eyebrow}
              </p>
            )}
            <h1
              style={{
                fontFamily: f.display,
                fontWeight: 600,
                letterSpacing: "-0.02em",
                fontSize: h1,
                lineHeight: 1.04,
                margin: "0 0 16px",
              }}
            >
              {c.heading || name}
            </h1>
            <Lede>{c.subheading}</Lede>
            <Btn label={c.ctaLabel} />
          </header>
        );
      case "about":
        return (
          <section key={s.id} style={base}>
            <H2>{c.heading}</H2>
            {c.body && <p style={{ margin: "0 0 14px", maxWidth: "62ch" }}>{c.body}</p>}
          </section>
        );
      case "features":
        return (
          <section key={s.id} style={base}>
            <H2>{c.heading}</H2>
            <Lede>{c.subheading}</Lede>
            <div style={grid}>
              {(c.items ?? []).map((i, n) => (
                <div key={n} style={card}>
                  <h3 style={{ fontFamily: f.display, fontWeight: 600, fontSize: 19, margin: "0 0 10px" }}>{i.title}</h3>
                  {i.body && <p style={{ color: t.muted, margin: 0, fontSize: 15 }}>{i.body}</p>}
                </div>
              ))}
            </div>
          </section>
        );
      case "gallery":
        return (
          <section key={s.id} style={base}>
            <H2>{c.heading}</H2>
            <Lede>{c.body}</Lede>
            {gallery.length ? (
              <div style={{ ...grid, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14 }}>
                {gallery.map((a) => (
                  <figure key={a.id} style={{ margin: 0 }}>
                    <img
                      src={a.url}
                      alt={a.caption ?? a.filename}
                      loading="lazy"
                      style={{
                        width: "100%",
                        height: compact ? 170 : 240,
                        objectFit: "cover",
                        borderRadius: t.radius,
                        display: "block",
                        background: `color-mix(in srgb, ${t.ink} 8%, transparent)`,
                      }}
                    />
                    {a.caption && <figcaption style={{ fontSize: 13, color: t.muted, marginTop: 8 }}>{a.caption}</figcaption>}
                  </figure>
                ))}
              </div>
            ) : (
              <p style={{ color: t.muted, fontStyle: "italic", marginTop: 20 }}>No pictures yet.</p>
            )}
          </section>
        );
      case "testimonials":
        return (
          <section key={s.id} style={base}>
            <H2>{c.heading}</H2>
            <Lede>{c.subheading}</Lede>
            <div style={grid}>
              {(c.items ?? []).map((i, n) => (
                <blockquote key={n} style={{ margin: 0, borderLeft: `2px solid ${t.accent}`, paddingLeft: 20 }}>
                  <p style={{ fontFamily: f.display, fontSize: 19, margin: "0 0 10px" }}>“{i.body}”</p>
                  <footer style={{ fontSize: 13, color: t.muted }}>
                    {i.title}
                    {i.meta ? ` · ${i.meta}` : ""}
                  </footer>
                </blockquote>
              ))}
            </div>
          </section>
        );
      case "pricing":
        return (
          <section key={s.id} style={base}>
            <H2>{c.heading}</H2>
            <Lede>{c.subheading}</Lede>
            <div style={grid}>
              {(c.items ?? []).map((i, n) => (
                <div key={n} style={card}>
                  <h3 style={{ fontFamily: f.display, fontWeight: 600, fontSize: 19, margin: "0 0 6px" }}>{i.title}</h3>
                  {i.meta && (
                    <p style={{ fontFamily: f.display, fontSize: 26, margin: "6px 0 10px" }}>{i.meta}</p>
                  )}
                  {i.body && <p style={{ color: t.muted, margin: 0, fontSize: 15 }}>{i.body}</p>}
                </div>
              ))}
            </div>
          </section>
        );
      case "cta":
        return (
          <section key={s.id} style={{ ...base, textAlign: "center" }}>
            <H2>{c.heading}</H2>
            <p style={{ fontSize: compact ? 16 : 19, color: t.muted, maxWidth: "58ch", margin: "0 auto 14px" }}>{c.body}</p>
            <Btn label={c.ctaLabel} />
          </section>
        );
      case "contact":
        return (
          <section key={s.id} style={base}>
            <H2>{c.heading}</H2>
            <Lede>{c.body}</Lede>
            <div style={grid}>
              {(c.items ?? []).map((i, n) => (
                <div key={n} style={card}>
                  <h3 style={{ fontFamily: f.display, fontWeight: 600, fontSize: 19, margin: "0 0 10px" }}>{i.title}</h3>
                  {i.body && <p style={{ color: t.muted, margin: 0, fontSize: 15 }}>{i.body}</p>}
                </div>
              ))}
            </div>
          </section>
        );
      case "stats":
        return (
          <section key={s.id} style={base}>
            <H2>{c.heading}</H2>
            <div style={{ ...grid, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
              {(c.items ?? []).map((i, n) => (
                <div key={n}>
                  <p style={{ fontFamily: f.display, fontSize: compact ? 34 : 48, fontWeight: 600, lineHeight: 1.1, margin: "0 0 6px", color: t.accent }}>
                    {i.title}
                  </p>
                  {i.body && <p style={{ color: t.muted, margin: 0, fontSize: 15 }}>{i.body}</p>}
                </div>
              ))}
            </div>
          </section>
        );
      case "process":
        return (
          <section key={s.id} style={base}>
            <H2>{c.heading}</H2>
            <Lede>{c.subheading}</Lede>
            <div style={grid}>
              {(c.items ?? []).map((i, n) => (
                <div key={n} style={card}>
                  <p style={{ fontFamily: f.display, fontSize: 28, fontWeight: 600, color: t.accent, margin: "0 0 8px" }}>{String(n + 1).padStart(2, "0")}</p>
                  <h3 style={{ fontFamily: f.display, fontWeight: 600, fontSize: 19, margin: "0 0 10px" }}>{i.title}</h3>
                  {i.body && <p style={{ color: t.muted, margin: 0, fontSize: 15 }}>{i.body}</p>}
                </div>
              ))}
            </div>
          </section>
        );
      case "products":
        return (
          <section key={s.id} style={base}>
            <H2>{c.heading}</H2>
            <Lede>{c.subheading}</Lede>
            <div style={grid}>
              {(c.items ?? []).map((i, n) => (
                <div key={n} style={card}>
                  <h3 style={{ fontFamily: f.display, fontWeight: 600, fontSize: 19, margin: "0 0 6px" }}>{i.title}</h3>
                  {i.meta && <p style={{ fontFamily: f.display, fontSize: 22, color: t.accent, margin: "4px 0 10px" }}>{i.meta}</p>}
                  {i.body && <p style={{ color: t.muted, margin: 0, fontSize: 15 }}>{i.body}</p>}
                </div>
              ))}
            </div>
          </section>
        );
      case "team":
        return (
          <section key={s.id} style={base}>
            <H2>{c.heading}</H2>
            <Lede>{c.subheading}</Lede>
            <div style={grid}>
              {(c.items ?? []).map((i, n) => (
                <div key={n} style={card}>
                  <h3 style={{ fontFamily: f.display, fontWeight: 600, fontSize: 19, margin: "0 0 4px" }}>{i.title}</h3>
                  {i.meta && <p style={{ color: t.accent, fontSize: 13, fontWeight: 600, margin: "0 0 10px" }}>{i.meta}</p>}
                  {i.body && <p style={{ color: t.muted, margin: 0, fontSize: 15 }}>{i.body}</p>}
                </div>
              ))}
            </div>
          </section>
        );
      case "faq":
        return (
          <section key={s.id} style={base}>
            <H2>{c.heading}</H2>
            <div style={{ marginTop: 24, maxWidth: 720 }}>
              {(c.items ?? []).map((i, n) => (
                <details key={n} style={{ borderBottom: `1px solid color-mix(in srgb, ${t.ink} 12%, transparent)`, padding: "14px 0" }}>
                  <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 17 }}>{i.title}</summary>
                  {i.body && <p style={{ color: t.muted, margin: "10px 0 0" }}>{i.body}</p>}
                </details>
              ))}
            </div>
          </section>
        );
      case "video": {
        const v = videoSource(c.url);
        return (
          <section key={s.id} style={base}>
            <H2>{c.heading}</H2>
            <Lede>{c.body}</Lede>
            {v?.type === "frame" ? (
              <div style={{ position: "relative", paddingBottom: "56.25%", height: 0, marginTop: 24 }}>
                <iframe
                  src={v.src}
                  title={c.heading ?? "Video"}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0, borderRadius: t.radius }}
                />
              </div>
            ) : v?.type === "file" ? (
              <video src={v.src} controls style={{ width: "100%", marginTop: 24, borderRadius: t.radius }} />
            ) : (
              <p style={{ color: t.muted, fontStyle: "italic", marginTop: 20 }}>Add a video link in the section editor.</p>
            )}
          </section>
        );
      }
      default:
        return null;
    }
  };

  return (
    <div
      className="site-canvas"
      style={{
        background: t.bg,
        color: t.ink,
        fontFamily: f.body,
        lineHeight: 1.65,
        WebkitFontSmoothing: "antialiased",
        minHeight: "100%",
      }}
    >
      <div style={{ maxWidth: 1040, margin: "0 auto", padding: "0 28px" }}>
        {links.length > 0 && (
          <nav
            style={{
              position: "sticky",
              top: 0,
              zIndex: 5,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              flexWrap: "wrap",
              padding: "14px 0",
              background: t.bg,
              borderBottom: `1px solid color-mix(in srgb, ${t.ink} 10%, transparent)`,
            }}
          >
            <strong style={{ fontFamily: f.display, fontSize: 18 }}>{name}</strong>
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 14 }}>
              {links.map((l) => (
                <a
                  key={l.id}
                  href={`#${l.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById(l.id)?.scrollIntoView({ behavior: "smooth" });
                  }}
                  style={{ color: t.muted, textDecoration: "none" }}
                >
                  {l.label}
                </a>
              ))}
            </div>
          </nav>
        )}
        {sections.map((s) => (
          <div key={s.id} id={anchorId(s.kind)} style={{ scrollMarginTop: 60 }}>
            {block(s)}
          </div>
        ))}
        <footer
          style={{
            padding: "40px 0 60px",
            borderTop: `1px solid color-mix(in srgb, ${t.ink} 10%, transparent)`,
            color: t.muted,
            fontSize: 13,
          }}
        >
          © {new Date().getFullYear()} {name}
          {brief.audience ? ` · for ${brief.audience}` : ""}
        </footer>
      </div>
    </div>
  );
}
