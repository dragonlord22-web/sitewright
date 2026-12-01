// ── AGENT-OWNED: tRPC API surface ────────────────────────────────────────────
// Sites belong to the signed-in user (sites.owner_id). Only the public page
// lookup (byRef), the root-site setting and the assistant mode are open to anyone.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, publicProcedure, protectedProcedure } from "./_core/trpc";
import { authProvider, registerLocalUser, AuthError, EmailTakenError } from "./_core/auth";
import { storageCommit, storageDeleteAnonymous, storagePutUrl, StorageError } from "./_core/storage";
import * as q from "./db";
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
  url: z.string().max(500).optional(),
  items: z
    .array(z.object({ title: z.string(), body: z.string().optional(), meta: z.string().optional() }))
    .optional(),
});

function toDraft(rows: { kind: string; content: SectionContent }[]): DraftSection[] {
  return rows.map((r) => ({ kind: r.kind as SectionKind, content: r.content }));
}

async function requireSite(id: string, userId: string) {
  const site = await q.getSite(id);
  // Someone else's site looks the same as a missing one.
  if (!site || site.ownerId !== userId) throw new TRPCError({ code: "NOT_FOUND", message: "That site no longer exists." });
  return site;
}

const sitesRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const legacy = process.env.LEGACY_OWNER_EMAIL?.trim().toLowerCase();
    if (legacy && ctx.user.email.toLowerCase() === legacy) await q.claimLegacySites(ctx.user.id);
    return q.listSites(ctx.user.id);
  }),

  get: protectedProcedure.input(z.object({ id: z.string().uuid() })).query(async ({ input, ctx }) => {
    const site = await requireSite(input.id, ctx.user.id);
    const [sectionRows, assetRows, messageRows] = await Promise.all([
      q.listSections(input.id),
      q.listAssets(input.id),
      q.listMessages(input.id),
    ]);
    return { site, sections: sectionRows, assets: assetRows, messages: messageRows };
  }),

  // When HOME_SITE is set (a site link ref), the root address shows that site only.
  homeRef: publicProcedure.query(() => ({ ref: process.env.HOME_SITE ?? "" })),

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
  create: protectedProcedure
    .input(z.object({ brief: briefSchema }))
    .mutation(async ({ input, ctx }) => {
      const brief = input.brief as Brief;
      const { draft, mode } = await generateDraft(brief);
      const site = await q.createSite({ ownerId: ctx.user.id, name: draft.name, brief, theme: draft.theme });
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

  rename: protectedProcedure
    .input(z.object({ id: z.string().uuid(), name: z.string().min(1).max(120) }))
    .mutation(async ({ input, ctx }) => {
      await requireSite(input.id, ctx.user.id);
      return q.updateSite(input.id, { name: input.name });
    }),

  remove: protectedProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ input, ctx }) => {
    await requireSite(input.id, ctx.user.id);
    const ok = await q.deleteSite(input.id);
    if (!ok) throw new TRPCError({ code: "NOT_FOUND", message: "That site no longer exists." });
    return { ok: true };
  }),

  // Regenerate the whole page from the brief (keeps the site, replaces sections).
  regenerate: protectedProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ input, ctx }) => {
    const site = await requireSite(input.id, ctx.user.id);
    const { draft, mode } = await generateDraft(site.brief);
    await q.replaceSections(input.id, draft.sections);
    await q.updateSite(input.id, { theme: draft.theme, name: draft.name });
    await q.addMessage(input.id, "assistant", "Rebuilt the page from your brief. Anything you'd like different?");
    return { mode };
  }),

  // The assistant: one instruction in, real edits out.
  instruct: protectedProcedure
    .input(z.object({ id: z.string().uuid(), instruction: z.string().min(1).max(2000) }))
    .mutation(async ({ input, ctx }) => {
      const site = await requireSite(input.id, ctx.user.id);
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
  updateSection: protectedProcedure
    .input(z.object({ id: z.string().uuid(), sectionId: z.string().uuid(), content: contentSchema }))
    .mutation(async ({ input, ctx }) => {
      await requireSite(input.id, ctx.user.id);
      const row = await q.updateSectionContent(input.id, input.sectionId, input.content as SectionContent);
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "That section no longer exists." });
      await q.touchSite(input.id);
      return row;
    }),

  moveSection: protectedProcedure
    .input(z.object({ id: z.string().uuid(), sectionId: z.string().uuid(), direction: z.enum(["up", "down"]) }))
    .mutation(async ({ input, ctx }) => {
      await requireSite(input.id, ctx.user.id);
      const rows = await q.moveSection(input.id, input.sectionId, input.direction);
      await q.touchSite(input.id);
      return rows;
    }),

  addSection: protectedProcedure
    .input(z.object({ id: z.string().uuid(), kind: z.enum(ALL_KINDS as [SectionKind, ...SectionKind[]]) }))
    .mutation(async ({ input, ctx }) => {
      const site = await requireSite(input.id, ctx.user.id);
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

  removeSection: protectedProcedure
    .input(z.object({ id: z.string().uuid(), sectionId: z.string().uuid() }))
    .mutation(async ({ input, ctx }) => {
      await requireSite(input.id, ctx.user.id);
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
  addAsset: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        url: z.string().min(1),
        filename: z.string().min(1),
        mime: z.string().optional(),
        size: z.number().optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await requireSite(input.id, ctx.user.id);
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

  captionAsset: protectedProcedure
    .input(z.object({ id: z.string().uuid(), assetId: z.string().uuid(), caption: z.string().max(300) }))
    .mutation(async ({ input, ctx }) => {
      await requireSite(input.id, ctx.user.id);
      const row = await q.updateAssetCaption(input.id, input.assetId, input.caption.trim() || null);
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "That picture is no longer here." });
      return row;
    }),

  removeAsset: protectedProcedure
    .input(z.object({ id: z.string().uuid(), assetId: z.string().uuid() }))
    .mutation(async ({ input, ctx }) => {
      await requireSite(input.id, ctx.user.id);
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
  exportHtml: protectedProcedure.input(z.object({ id: z.string().uuid() })).query(async ({ input, ctx }) => {
    const site = await requireSite(input.id, ctx.user.id);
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
  uploadInline: protectedProcedure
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

  uploadUrl: protectedProcedure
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

  commit: protectedProcedure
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

const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8, "Use at least 8 characters.").max(200),
});

const authRouter = router({
  me: publicProcedure.query(({ ctx }) => ctx.user),

  login: publicProcedure.input(z.object({ email: z.string(), password: z.string() })).mutation(async ({ input, ctx }) => {
    try {
      return await authProvider().login(ctx.c, input.email.trim(), input.password);
    } catch (e) {
      if (e instanceof AuthError) throw new TRPCError({ code: "UNAUTHORIZED", message: e.message });
      throw e;
    }
  }),

  signup: publicProcedure
    .input(credentials.extend({ name: z.string().trim().max(100).optional() }))
    .mutation(async ({ input, ctx }) => {
      try {
        await registerLocalUser(input.email, input.password, input.name || undefined);
        return await authProvider().login(ctx.c, input.email, input.password);
      } catch (e) {
        if (e instanceof EmailTakenError) throw new TRPCError({ code: "CONFLICT", message: e.message });
        throw e;
      }
    }),

  logout: publicProcedure.mutation(async ({ ctx }) => {
    await authProvider().logout(ctx.c);
    return { ok: true };
  }),
});

export const appRouter = router({
  auth: authRouter,
  sites: sitesRouter,
  files: filesRouter,
});

export type AppRouter = typeof appRouter;
