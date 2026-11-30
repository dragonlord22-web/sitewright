// ── AGENT-OWNED: tRPC API surface ────────────────────────────────────────────
// Sitewright ships WITHOUT user accounts (webapp-spec.md §4): publicProcedure
// only, no ctx.user, no protectedProcedure. The user explicitly chose that
// anyone with the link can create, edit and delete sites.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, publicProcedure } from "./_core/trpc";
import { storageCommit, storageDeleteAnonymous, storagePutUrl, StorageError } from "./_core/storage";
import * as q from "./db";
import { env } from "./_core/env";
import { runAssistant, generateDraft, assistantMode } from "./services/assistant";
import {
  ALL_KINDS,
  PALETTES,
  draftSite,
  renderSiteHtml,
  type Brief,
  type DraftSection,
  type SectionContent,
  type SectionKind,
  type Theme,
} from "../shared/sitewright";

const briefSchema = z.object({
  businessName: z.string().min(1).max(120),
  whatItDoes: z.string().min(1).max(600),
  audience: z.string().max(300).default(""),
  tone: z.enum(["warm", "bold", "minimal", "playful", "premium"]),
  style: z.string().max(300).default(""),
});

const contentSchema = z.object({
  eyebrow: z.string().optional(),
  heading: z.string().optional(),
  subheading: z.string().optional(),
  body: z.string().optional(),
  ctaLabel: z.string().optional(),
  items: z
    .array(z.object({ title: z.string(), body: z.string().optional(), meta: z.string().optional() }))
    .optional(),
});

function toDraft(rows: { kind: string; content: SectionContent }[]): DraftSection[] {
  return rows.map((r) => ({ kind: r.kind as SectionKind, content: r.content }));
}

async function requireSite(id: string) {
  const site = await q.getSite(id);
  if (!site) throw new TRPCError({ code: "NOT_FOUND", message: "That site no longer exists." });
  return site;
}

const sitesRouter = router({
  list: publicProcedure.query(() => q.listSites()),

  get: publicProcedure.input(z.object({ id: z.string().uuid() })).query(async ({ input }) => {
    const site = await requireSite(input.id);
    const [sectionRows, assetRows, messageRows] = await Promise.all([
      q.listSections(input.id),
      q.listAssets(input.id),
      q.listMessages(input.id),
    ]);
    return { site, sections: sectionRows, assets: assetRows, messages: messageRows };
  }),

  // When HOME_SITE is set (a site link ref), the root address shows that site only.
  homeRef: publicProcedure.query(() => ({ ref: env.config("HOME_SITE", "") })),

  // Public page lookup. ref is a full id, or "<name-slug>-<first 8 id chars>".
  byRef: publicProcedure
    .input(z.object({ ref: z.string().min(8).max(200) }))
    .query(async ({ input }) => {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.ref);
      const tail = input.ref.match(/([0-9a-f]{8})$/i)?.[1];
      const site = isUuid
        ? await q.getSite(input.ref)
        : tail
          ? await q.getSiteByIdPrefix(tail)
          : null;
      if (!site) throw new TRPCError({ code: "NOT_FOUND", message: "Site not found" });
      const [sectionRows, assetRows] = await Promise.all([
        q.listSections(site.id),
        q.listAssets(site.id),
      ]);
      return { site, sections: sectionRows, assets: assetRows };
    }),

  // Create a site from a brief and generate its first draft in one go.
  create: publicProcedure
    .input(z.object({ brief: briefSchema }))
    .mutation(async ({ input }) => {
      const brief = input.brief as Brief;
      const { draft, mode } = await generateDraft(brief);
      const site = await q.createSite({ name: draft.name, brief, theme: draft.theme });
      await q.replaceSections(site.id, draft.sections);
      await q.addMessage(
        site.id,
        "assistant",
        `I built a first draft of “${draft.name}” — ${draft.sections.length} sections, ${PALETTES.find((p) => p.id === draft.theme.paletteId)?.name ?? "a"} palette. ` +
          `Tell me what to change, or ask me for ideas.` +
          (mode === "engine" ? "" : " (Model-assisted copy.)"),
      );
      return { id: site.id, mode };
    }),

  rename: publicProcedure
    .input(z.object({ id: z.string().uuid(), name: z.string().min(1).max(120) }))
    .mutation(async ({ input }) => {
      await requireSite(input.id);
      return q.updateSite(input.id, { name: input.name });
    }),

  remove: publicProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ input }) => {
    const ok = await q.deleteSite(input.id);
    if (!ok) throw new TRPCError({ code: "NOT_FOUND", message: "That site no longer exists." });
    return { ok: true };
  }),

  // Regenerate the whole page from the brief (keeps the site, replaces sections).
  regenerate: publicProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ input }) => {
    const site = await requireSite(input.id);
    const { draft, mode } = await generateDraft(site.brief);
    await q.replaceSections(input.id, draft.sections);
    await q.updateSite(input.id, { theme: draft.theme, name: draft.name });
    await q.addMessage(input.id, "assistant", "Rebuilt the page from your brief. Anything you'd like different?");
    return { mode };
  }),

  // The assistant: one instruction in, real edits out.
  instruct: publicProcedure
    .input(z.object({ id: z.string().uuid(), instruction: z.string().min(1).max(2000) }))
    .mutation(async ({ input }) => {
      const site = await requireSite(input.id);
      const sectionRows = await q.listSections(input.id);
      const current = toDraft(sectionRows);

      await q.addMessage(input.id, "user", input.instruction);

      const result = await runAssistant({
        brief: site.brief,
        theme: site.theme,
        sections: current,
        instruction: input.instruction,
      });

      if (result.sections) await q.replaceSections(input.id, result.sections);
      const patch: { brief?: Brief; theme?: Theme; name?: string } = {};
      if (result.brief) patch.brief = result.brief;
      if (result.theme) patch.theme = result.theme;
      if (result.name) patch.name = result.name;
      if (Object.keys(patch).length > 0) await q.updateSite(input.id, patch);
      else await q.touchSite(input.id);

      await q.addMessage(input.id, "assistant", result.reply);
      return { reply: result.reply, mode: result.mode };
    }),

  // Inline edit of one section's content (the fields panel).
  updateSection: publicProcedure
    .input(z.object({ id: z.string().uuid(), sectionId: z.string().uuid(), content: contentSchema }))
    .mutation(async ({ input }) => {
      await requireSite(input.id);
      const row = await q.updateSectionContent(input.id, input.sectionId, input.content as SectionContent);
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "That section no longer exists." });
      await q.touchSite(input.id);
      return row;
    }),

  moveSection: publicProcedure
    .input(z.object({ id: z.string().uuid(), sectionId: z.string().uuid(), direction: z.enum(["up", "down"]) }))
    .mutation(async ({ input }) => {
      await requireSite(input.id);
      const rows = await q.moveSection(input.id, input.sectionId, input.direction);
      await q.touchSite(input.id);
      return rows;
    }),

  addSection: publicProcedure
    .input(z.object({ id: z.string().uuid(), kind: z.enum(ALL_KINDS as [SectionKind, ...SectionKind[]]) }))
    .mutation(async ({ input }) => {
      const site = await requireSite(input.id);
      const rows = await q.listSections(input.id);
      if (rows.some((r) => r.kind === input.kind)) {
        throw new TRPCError({ code: "CONFLICT", message: `This site already has a ${input.kind} section.` });
      }
      const draft = draftSite(site.brief);
      const content = draft.sections.find((s) => s.kind === input.kind)?.content ?? { heading: input.kind };
      const next = [...toDraft(rows), { kind: input.kind, content }];
      await q.replaceSections(input.id, next);
      await q.touchSite(input.id);
      return q.listSections(input.id);
    }),

  removeSection: publicProcedure
    .input(z.object({ id: z.string().uuid(), sectionId: z.string().uuid() }))
    .mutation(async ({ input }) => {
      await requireSite(input.id);
      const rows = await q.listSections(input.id);
      if (rows.length <= 1) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "A site needs at least one section." });
      }
      const next = toDraft(rows.filter((r) => r.id !== input.sectionId));
      await q.replaceSections(input.id, next);
      await q.touchSite(input.id);
      return q.listSections(input.id);
    }),

  // ── Images ────────────────────────────────────────────────────────────────
  addAsset: publicProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        url: z.string().min(1),
        filename: z.string().min(1),
        mime: z.string().optional(),
        size: z.number().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      await requireSite(input.id);
      const row = await q.createAsset({
        siteId: input.id,
        url: input.url,
        filename: input.filename,
        mime: input.mime ?? null,
        size: input.size ?? 0,
      });
      await q.touchSite(input.id);
      return row;
    }),

  captionAsset: publicProcedure
    .input(z.object({ id: z.string().uuid(), assetId: z.string().uuid(), caption: z.string().max(300) }))
    .mutation(async ({ input }) => {
      await requireSite(input.id);
      const row = await q.updateAssetCaption(input.id, input.assetId, input.caption.trim() || null);
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "That picture is no longer here." });
      return row;
    }),

  removeAsset: publicProcedure
    .input(z.object({ id: z.string().uuid(), assetId: z.string().uuid() }))
    .mutation(async ({ input }) => {
      await requireSite(input.id);
      const row = await q.deleteAsset(input.id, input.assetId);
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "That picture is no longer here." });
      // Best-effort: the object is anonymous, so storageDeleteAnonymous is the
      // scoped primitive. A failure here leaves an orphan object, not a broken row.
      const key = row.url.replace(/^\/app-storage\//, "");
      if (key && key !== row.url) {
        try {
          await storageDeleteAnonymous(key);
        } catch {
          /* orphan object; the row is already gone */
        }
      }
      await q.touchSite(input.id);
      return { ok: true };
    }),

  // Single-file HTML export of the generated page.
  exportHtml: publicProcedure.input(z.object({ id: z.string().uuid() })).query(async ({ input }) => {
    const site = await requireSite(input.id);
    const [sectionRows, assetRows] = await Promise.all([q.listSections(input.id), q.listAssets(input.id)]);
    const html = renderSiteHtml(
      { name: site.name, theme: site.theme, brief: site.brief },
      toDraft(sectionRows),
      assetRows.map((a) => ({ id: a.id, url: a.url, filename: a.filename, caption: a.caption })),
    );
    return { html, filename: `${site.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "site"}.html` };
  }),

  assistantMode: publicProcedure.query(() => ({ mode: assistantMode() })),
});

// Sanitize a caller-supplied filename down to a safe key BASENAME (see AGENT.md).
export function sanitizeBasename(name: string): string {
  const last = name.split(/[/\\]/).pop() ?? "";
  const dot = last.lastIndexOf(".");
  const rawStem = dot > 0 ? last.slice(0, dot) : last;
  const rawExt = dot > 0 ? last.slice(dot + 1) : "";
  const stem = rawStem.replace(/[^A-Za-z0-9._-]/g, "").replace(/^\.+/, "") || "upload";
  const ext = rawExt.replace(/[^A-Za-z0-9]/g, "").slice(0, 10);
  return ext ? `${stem}.${ext}` : stem;
}

// Anonymous uploads: no ownerId anywhere (there are no accounts).
const filesRouter = router({
  // Which upload path this deployment can actually use.
  //
  // "platform" — APP_STORAGE_PRESIGN_URL/TOKEN are set (inside Teamily): the
  //              browser PUTs to a signed URL and files.commit indexes it.
  // "inline"   — they are not (a self-hosted copy): the image is sent to this
  //              server as base64 and stored as a data URL on the asset row.
  //              No object store, no extra route, no filesystem — the export
  //              then carries its pictures inside the HTML file.
  storageMode: publicProcedure.query(() => ({
    mode:
      process.env.APP_STORAGE_PRESIGN_URL && process.env.APP_STORAGE_TOKEN
        ? ("platform" as const)
        : ("inline" as const),
  })),

  // Inline upload for deployments without object storage. Capped at 2 MB of
  // image data: a data URL lives in a Postgres text column and is re-sent with
  // every page load, so this is for real photos, not print-resolution files.
  uploadInline: publicProcedure
    .input(
      z.object({
        name: z.string().min(1).max(200),
        contentType: z.string().min(1).max(100),
        dataBase64: z.string().min(1),
      }),
    )
    .mutation(({ input }) => {
      if (!/^image\/(png|jpeg|gif|webp|avif)$/.test(input.contentType)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "That file type isn't accepted — use a PNG, JPEG, GIF, WebP or AVIF image.",
        });
      }
      const bytes = Buffer.from(input.dataBase64, "base64");
      if (bytes.byteLength === 0) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "That file looks empty — try again." });
      }
      if (bytes.byteLength > 2 * 1024 * 1024) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "That picture is over 2 MB. Resize it and try again.",
        });
      }
      return {
        url: `data:${input.contentType};base64,${input.dataBase64}`,
        size: bytes.byteLength,
      };
    }),

  uploadUrl: publicProcedure
    .input(z.object({ name: z.string().min(1), contentType: z.string().min(1) }))
    .mutation(async ({ input }) => {
      const key = `${crypto.randomUUID()}-${sanitizeBasename(input.name)}`;
      try {
        const { uploadUrl, publicPath } = await storagePutUrl(key, input.contentType);
        return { key, uploadUrl, publicPath };
      } catch (e) {
        if (e instanceof StorageError && e.code === "failed") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "That file type isn't accepted — use a PNG, JPEG, GIF, WebP or AVIF image.",
          });
        }
        throw e;
      }
    }),

  commit: publicProcedure
    .input(z.object({ key: z.string().min(1), name: z.string().min(1) }))
    .mutation(async ({ input }) => {
      try {
        return await storageCommit(input.key, { name: input.name });
      } catch (e) {
        if (e instanceof StorageError && e.code === "not_found") {
          throw new TRPCError({ code: "NOT_FOUND", message: "The upload didn't land — try again." });
        }
        if (e instanceof StorageError && e.code === "forbidden") {
          throw new TRPCError({ code: "FORBIDDEN", message: "That upload can't be saved." });
        }
        throw e;
      }
    }),
});

// The scaffold's client SDK (client/src/_core/useAuth.tsx) expects an `auth`
// namespace. This app has NO accounts, so `me` is always null and the three
// mutations refuse plainly rather than pretending to sign anyone in.
const authRouter = router({
  me: publicProcedure.query(() => null),
  login: publicProcedure
    .input(z.object({ email: z.string(), password: z.string() }))
    .mutation(() => {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This app has no accounts — just start building." });
    }),
  signup: publicProcedure
    .input(z.object({ email: z.string(), password: z.string(), name: z.string().optional() }))
    .mutation(() => {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This app has no accounts — just start building." });
    }),
  logout: publicProcedure.mutation(() => ({ ok: true })),
});

export const appRouter = router({
  auth: authRouter,
  sites: sitesRouter,
  files: filesRouter,
});

export type AppRouter = typeof appRouter;
