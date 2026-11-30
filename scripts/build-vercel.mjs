// Builds the Vercel Build Output API folder (.vercel/output):
//   static/               the Vite SPA (dist/public)
//   functions/api.func/   the API, bundled into one self-contained file
// Run after `vite build`.
import * as esbuild from "esbuild";
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs";

const out = ".vercel/output";
if (!existsSync("dist/public/index.html")) {
  throw new Error("dist/public/index.html missing. Run `vite build` first.");
}
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/functions/api.func`, { recursive: true });

cpSync("dist/public", `${out}/static`, { recursive: true });

await esbuild.build({
  entryPoints: ["server/vercel.ts"],
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  outfile: `${out}/functions/api.func/index.mjs`,
  external: ["pg-native"],
  // Some CJS dependencies call require() inside an ESM bundle.
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
  logLevel: "info",
});

writeFileSync(
  `${out}/functions/api.func/.vc-config.json`,
  JSON.stringify({ runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs" }, null, 2),
);

writeFileSync(
  `${out}/config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: "^/(trpc|api)(/.*)?$", dest: "/api" },
        { handle: "filesystem" },
        { src: "/(.*)", dest: "/index.html" },
      ],
    },
    null,
    2,
  ),
);
console.log("[vercel] output ready in .vercel/output");
