// ── AGENT-OWNED: business data-access ────────────────────────────────────────
// Sitewright has NO accounts (webapp-spec.md §4): every row is shared by every
// visitor, and the user explicitly accepted that anyone with the link can
// create, edit and delete sites. There is no owner column to scope by.
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "./_core/db";
import { assets, messages, sections, sites } from "../drizzle/schema";
import type { Brief, SectionContent, SectionKind, Theme } from "../shared/sitewright";

export type SiteRow = typeof sites.$inferSelect;
export type SectionRow = typeof sections.$inferSelect;
export type AssetRow = typeof assets.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;

export async function listSites(ownerId: string) {
  return db.select().from(sites).where(eq(sites.ownerId, ownerId)).orderBy(desc(sites.updatedAt));
}

// Sites made before accounts existed have no owner. Hand them to one account.
export async function claimLegacySites(ownerId: string) {
  await db.update(sites).set({ ownerId }).where(isNull(sites.ownerId));
}

export async function getSite(id: string) {
  const [row] = await db.select().from(sites).where(eq(sites.id, id)).limit(1);
  return row ?? null;
}

export async function getSiteByIdPrefix(prefix: string) {
  const [row] = await db
    .select()
    .from(sites)
    .where(sql`${sites.id}::text like ${prefix.toLowerCase() + "%"}`)
    .limit(1);
  return row ?? null;
}

export async function createSite(input: { ownerId: string; name: string; brief: Brief; theme: Theme }) {
  const [row] = await db
    .insert(sites)
    .values({ ownerId: input.ownerId, name: input.name, brief: input.brief, theme: input.theme, status: "draft" })
    .returning();
  return row;
}

export async function updateSite(
  id: string,
  patch: { name?: string; brief?: Brief; theme?: Theme; status?: string },
) {
  const [row] = await db
    .update(sites)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(sites.id, id))
    .returning();
  return row ?? null;
}

export async function touchSite(id: string) {
  await db.update(sites).set({ updatedAt: new Date() }).where(eq(sites.id, id));
}

export async function deleteSite(id: string) {
  const removed = await db.delete(sites).where(eq(sites.id, id)).returning();
  return removed.length > 0;
}

// ── Sections ────────────────────────────────────────────────────────────────

export async function listSections(siteId: string) {
  return db.select().from(sections).where(eq(sections.siteId, siteId)).orderBy(asc(sections.position));
}

export async function replaceSections(
  siteId: string,
  next: { kind: SectionKind; content: SectionContent }[],
) {
  await db.delete(sections).where(eq(sections.siteId, siteId));
  if (next.length === 0) return [];
  return db
    .insert(sections)
    .values(next.map((s, i) => ({ siteId, kind: s.kind, position: i, content: s.content })))
    .returning();
}

export async function updateSectionContent(siteId: string, sectionId: string, content: SectionContent) {
  const [row] = await db
    .update(sections)
    .set({ content })
    .where(and(eq(sections.id, sectionId), eq(sections.siteId, siteId)))
    .returning();
  return row ?? null;
}

export async function moveSection(siteId: string, sectionId: string, direction: "up" | "down") {
  const rows = await listSections(siteId);
  const idx = rows.findIndex((r) => r.id === sectionId);
  if (idx === -1) return rows;
  const target = direction === "up" ? idx - 1 : idx + 1;
  if (target < 0 || target >= rows.length) return rows;
  const reordered = [...rows];
  [reordered[idx], reordered[target]] = [reordered[target], reordered[idx]];
  // Rewrite positions in one statement per row; the list is small (<= 8).
  for (let i = 0; i < reordered.length; i++) {
    if (reordered[i].position !== i) {
      await db.update(sections).set({ position: i }).where(eq(sections.id, reordered[i].id));
    }
  }
  return listSections(siteId);
}

// ── Assets ──────────────────────────────────────────────────────────────────

export async function listAssets(siteId: string) {
  return db.select().from(assets).where(eq(assets.siteId, siteId)).orderBy(asc(assets.createdAt));
}

export async function createAsset(input: {
  siteId: string;
  url: string;
  filename: string;
  mime?: string | null;
  size?: number;
  caption?: string | null;
}) {
  const [row] = await db
    .insert(assets)
    .values({
      siteId: input.siteId,
      url: input.url,
      filename: input.filename,
      mime: input.mime ?? null,
      size: input.size ?? 0,
      caption: input.caption ?? null,
    })
    .returning();
  return row;
}

export async function updateAssetCaption(siteId: string, assetId: string, caption: string | null) {
  const [row] = await db
    .update(assets)
    .set({ caption })
    .where(and(eq(assets.id, assetId), eq(assets.siteId, siteId)))
    .returning();
  return row ?? null;
}

export async function deleteAsset(siteId: string, assetId: string) {
  const [row] = await db
    .delete(assets)
    .where(and(eq(assets.id, assetId), eq(assets.siteId, siteId)))
    .returning();
  return row ?? null;
}

// ── Messages ────────────────────────────────────────────────────────────────

export async function listMessages(siteId: string) {
  return db.select().from(messages).where(eq(messages.siteId, siteId)).orderBy(asc(messages.createdAt));
}

export async function addMessage(siteId: string, role: "user" | "assistant", content: string) {
  const [row] = await db.insert(messages).values({ siteId, role, content }).returning();
  return row;
}

export async function countSites() {
  const [row] = await db.select({ value: sql<number>`count(*)::int` }).from(sites);
  return row?.value ?? 0;
}
