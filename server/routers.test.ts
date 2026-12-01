import { describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { makeCaller } from "./_core/test-caller";

// Mock every _core module routers.ts touches (see server/_core/test-caller.ts).
vi.mock("./_core/auth", () => {
  class AuthError extends Error {}
  return {
    authProvider: () => ({ login: vi.fn(), logout: vi.fn(), getSession: vi.fn() }),
    registerLocalUser: vi.fn(),
    AuthError,
    EmailTakenError: class EmailTakenError extends AuthError {},
  };
});

vi.mock("./_core/storage", () => ({
  storageCommit: vi.fn(),
  storageDeleteAnonymous: vi.fn(),
  storagePutUrl: vi.fn(),
  StorageError: class StorageError extends Error {
    code: string;
    constructor(message: string, code: string) {
      super(message);
      this.code = code;
    }
  },
}));

vi.mock("./db", () => ({
  listSites: vi.fn(),
  getSite: vi.fn(),
  createSite: vi.fn(),
  updateSite: vi.fn(),
  touchSite: vi.fn(),
  deleteSite: vi.fn(),
  listSections: vi.fn(),
  replaceSections: vi.fn(),
  updateSectionContent: vi.fn(),
  moveSection: vi.fn(),
  listAssets: vi.fn(),
  createAsset: vi.fn(),
  updateAssetCaption: vi.fn(),
  deleteAsset: vi.fn(),
  listMessages: vi.fn(),
  addMessage: vi.fn(),
  countSites: vi.fn(),
  claimLegacySites: vi.fn(),
  getSiteByIdPrefix: vi.fn(),
}));

const { sanitizeBasename, appRouter } = await import("./routers");
const { storageDeleteAnonymous, storagePutUrl, StorageError } = await import("./_core/storage");
const q = await import("./db");

const USER_ID = "99999999-9999-4999-8999-999999999999";
const anonymous = { c: {} as never, db: {} as never, user: null };
const signedIn = {
  c: {} as never,
  db: {} as never,
  user: { id: USER_ID, email: "owner@example.com", name: null, role: "user" as const },
};
const SITE_ID = "11111111-1111-4111-8111-111111111111";
const SECTION_ID = "22222222-2222-4222-8222-222222222222";

const fakeSite = {
  id: SITE_ID,
  ownerId: USER_ID,
  name: "Harbour Coffee",
  brief: { businessName: "Harbour Coffee", whatItDoes: "Roasts coffee", audience: "locals", tone: "warm", style: "" },
  theme: { paletteId: "ember", bg: "#FBF7F1", ink: "#1C1917", accent: "#C2410C", muted: "#78716C", fontPairing: "serif-sans", radius: 10 },
  status: "draft",
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("sanitizeBasename", () => {
  it("passes a normal filename through unchanged", () => {
    expect(sanitizeBasename("report.png")).toBe("report.png");
  });

  it("takes only the last path segment, dropping traversal", () => {
    expect(sanitizeBasename("/../report.png")).toBe("report.png");
    expect(sanitizeBasename("../../etc/passwd")).toBe("passwd");
  });

  it("keeps the extension when the stem is entirely non-ASCII", () => {
    expect(sanitizeBasename("风景.png")).toBe("upload.png");
  });

  it("falls back to a constant when nothing survives", () => {
    expect(sanitizeBasename("???")).toBe("upload");
  });
});

describe("accounts", () => {
  it("exposes the auth procedures", () => {
    const procedures = Object.keys(appRouter._def.procedures);
    expect(procedures).toEqual(expect.arrayContaining(["auth.me", "auth.login", "auth.signup", "auth.logout"]));
    expect(procedures).toContain("sites.byRef");
  });

  it("auth.me is null when signed out and the user when signed in", async () => {
    await expect(makeCaller(anonymous).auth.me()).resolves.toBeNull();
    await expect(makeCaller(signedIn).auth.me()).resolves.toMatchObject({ email: "owner@example.com" });
  });

  it("sites.list needs a signed-in user", async () => {
    const err = await makeCaller(anonymous).sites.list().catch((e) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("UNAUTHORIZED");
  });

  it("sites.list returns only the signed-in user's sites", async () => {
    vi.mocked(q.listSites).mockResolvedValueOnce([]);
    await expect(makeCaller(signedIn).sites.list()).resolves.toEqual([]);
    expect(q.listSites).toHaveBeenLastCalledWith(USER_ID);
  });

  it("another user's site looks like it does not exist", async () => {
    vi.mocked(q.getSite).mockResolvedValueOnce({ ...fakeSite, ownerId: "someone-else" } as never);
    const err = await makeCaller(signedIn).sites.get({ id: SITE_ID }).catch((e) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("NOT_FOUND");
  });

  it("files.uploadUrl needs an account and passes no ownerId", async () => {
    vi.mocked(storagePutUrl).mockResolvedValueOnce({ uploadUrl: "https://u", publicPath: "/app-storage/k" });
    const denied = await makeCaller(anonymous).files.uploadUrl({ name: "a.png", contentType: "image/png" }).catch((e) => e);
    expect((denied as TRPCError).code).toBe("UNAUTHORIZED");
    await makeCaller(signedIn).files.uploadUrl({ name: "a.png", contentType: "image/png" });
    const third = vi.mocked(storagePutUrl).mock.calls.at(-1)?.[2];
    expect(third === undefined || !("ownerId" in third)).toBe(true);
  });
});

describe("sites.get", () => {
  it("returns NOT_FOUND for a site that does not exist", async () => {
    vi.mocked(q.getSite).mockResolvedValueOnce(null as never);
    const caller = makeCaller(signedIn);
    const err = await caller.sites.get({ id: SITE_ID }).catch((e) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("NOT_FOUND");
  });

  it("returns the site with its sections, assets and messages", async () => {
    vi.mocked(q.getSite).mockResolvedValueOnce(fakeSite as never);
    vi.mocked(q.listSections).mockResolvedValueOnce([]);
    vi.mocked(q.listAssets).mockResolvedValueOnce([]);
    vi.mocked(q.listMessages).mockResolvedValueOnce([]);
    const caller = makeCaller(signedIn);
    const out = await caller.sites.get({ id: SITE_ID });
    expect(out.site.name).toBe("Harbour Coffee");
    expect(out.sections).toEqual([]);
  });
});

describe("sites.instruct", () => {
  it("applies a real edit and records both messages", async () => {
    vi.mocked(q.getSite).mockResolvedValueOnce(fakeSite as never);
    vi.mocked(q.listSections).mockResolvedValueOnce([
      { id: SECTION_ID, siteId: SITE_ID, kind: "hero", position: 0, content: { heading: "Harbour Coffee" }, createdAt: new Date() },
    ] as never);
    vi.mocked(q.addMessage).mockResolvedValue({} as never);
    vi.mocked(q.replaceSections).mockResolvedValue([] as never);
    vi.mocked(q.touchSite).mockResolvedValue(undefined as never);

    const caller = makeCaller(signedIn);
    const out = await caller.sites.instruct({ id: SITE_ID, instruction: "add a pricing section" });

    expect(out.reply).toMatch(/pricing/i);
    // The engine really produced a new section list, and it was persisted.
    const written = vi.mocked(q.replaceSections).mock.calls.at(-1)?.[1] ?? [];
    expect(written.some((s) => s.kind === "pricing")).toBe(true);
    // user message + assistant reply
    expect(vi.mocked(q.addMessage)).toHaveBeenCalledTimes(2);
  });

  it("changes nothing when the instruction is unintelligible, and says so", async () => {
    vi.mocked(q.replaceSections).mockClear();
    vi.mocked(q.getSite).mockResolvedValueOnce(fakeSite as never);
    vi.mocked(q.listSections).mockResolvedValueOnce([]);
    vi.mocked(q.addMessage).mockResolvedValue({} as never);
    vi.mocked(q.touchSite).mockResolvedValue(undefined as never);

    const caller = makeCaller(signedIn);
    const out = await caller.sites.instruct({ id: SITE_ID, instruction: "zzzz qqqq" });

    expect(out.reply).toMatch(/didn't change anything/i);
    expect(q.replaceSections).not.toHaveBeenCalled();
  });
});

describe("sites.removeSection", () => {
  it("refuses to remove the last section", async () => {
    vi.mocked(q.getSite).mockResolvedValueOnce(fakeSite as never);
    vi.mocked(q.listSections).mockResolvedValueOnce([
      { id: SECTION_ID, siteId: SITE_ID, kind: "hero", position: 0, content: {}, createdAt: new Date() },
    ] as never);
    const caller = makeCaller(signedIn);
    const err = await caller.sites.removeSection({ id: SITE_ID, sectionId: SECTION_ID }).catch((e) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("BAD_REQUEST");
  });
});

describe("sites.addSection", () => {
  it("refuses a duplicate kind with CONFLICT", async () => {
    vi.mocked(q.getSite).mockResolvedValueOnce(fakeSite as never);
    vi.mocked(q.listSections).mockResolvedValueOnce([
      { id: SECTION_ID, siteId: SITE_ID, kind: "pricing", position: 0, content: {}, createdAt: new Date() },
    ] as never);
    const caller = makeCaller(signedIn);
    const err = await caller.sites.addSection({ id: SITE_ID, kind: "pricing" }).catch((e) => e);
    expect(err).toBeInstanceOf(TRPCError);
    expect((err as TRPCError).code).toBe("CONFLICT");
  });
});

describe("sites.removeAsset", () => {
  it("deletes the row and the anonymous object", async () => {
    vi.mocked(q.getSite).mockResolvedValueOnce(fakeSite as never);
    vi.mocked(q.deleteAsset).mockResolvedValueOnce({ url: "/app-storage/abc-photo.png" } as never);
    vi.mocked(storageDeleteAnonymous).mockResolvedValueOnce(true);
    vi.mocked(q.touchSite).mockResolvedValue(undefined as never);

    const caller = makeCaller(signedIn);
    await expect(caller.sites.removeAsset({ id: SITE_ID, assetId: SECTION_ID })).resolves.toEqual({ ok: true });
    expect(storageDeleteAnonymous).toHaveBeenCalledWith("abc-photo.png");
  });

  it("still succeeds when the object delete fails (orphan, not a broken row)", async () => {
    vi.mocked(q.getSite).mockResolvedValueOnce(fakeSite as never);
    vi.mocked(q.deleteAsset).mockResolvedValueOnce({ url: "/app-storage/abc-photo.png" } as never);
    vi.mocked(storageDeleteAnonymous).mockRejectedValueOnce(new StorageError("boom", "failed"));
    vi.mocked(q.touchSite).mockResolvedValue(undefined as never);

    const caller = makeCaller(signedIn);
    await expect(caller.sites.removeAsset({ id: SITE_ID, assetId: SECTION_ID })).resolves.toEqual({ ok: true });
  });
});
