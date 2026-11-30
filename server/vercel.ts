// Vercel entry. Same API as server/_core/index.ts (health + tRPC) without the
// long-running pieces: no listener, no static serving (Vercel serves the SPA),
// no job callbacks. Bundled by scripts/build-vercel.mjs into one function.
import { handle } from "@hono/node-server/vercel";
import { Hono } from "hono";
import { trpcServer } from "@hono/trpc-server";
import { appRouter } from "./routers";
import { createContext } from "./_core/context";

const app = new Hono();

app.get("/api/health", (c) => c.json({ ok: true }));

app.use(
  "/trpc/*",
  trpcServer({
    router: appRouter,
    createContext: (_opts, c) => createContext(c),
  }),
);

export default handle(app);
