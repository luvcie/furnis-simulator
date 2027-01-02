import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build, defineConfig, type Plugin } from "vite";
import { apartments, apartmentAssetsById } from "./src/apartments/catalog.ts";
import { viewerBundleUrl } from "./src/apartments/types.ts";

const root = import.meta.dirname;
const readSource = (filePath: string) => readFile(resolve(root, filePath), "utf8");

async function bundleRuntime(entry: string): Promise<string> {
  const result = await build({
    root,
    configFile: false,
    publicDir: false,
    logLevel: "silent",
    build: {
      write: false,
      lib: { entry: resolve(root, entry), formats: ["iife"], name: "FurnisScene" },
    },
  });
  const first = Array.isArray(result) ? result[0] : result;
  if (!("output" in first)) throw new Error(`Unexpected Vite build output for ${entry}`);
  const entryChunk = first.output.find((file) => file.type === "chunk" && file.isEntry);
  if (!entryChunk || entryChunk.type !== "chunk") {
    throw new Error(`Missing entry chunk for ${entry}`);
  }
  // A portable tour embeds this script directly in its HTML.
  return entryChunk.code.replace(/<\/script/gi, (tag) => tag.replace("/", "\\/"));
}

async function buildViewer(apartmentId: (typeof apartments)[number]["id"]): Promise<string> {
  const source = `src/apartments/${apartmentId}`;
  const [markup, theme, loading, styles, runtime, credits] = await Promise.all([
    readSource(`${source}/viewer.html`),
    readSource("src/viewer/theme.css"),
    readSource("src/viewer/loading.css"),
    readSource(`${source}/viewer.css`),
    bundleRuntime(`${source}/viewer.ts`),
    readSource(`${source}/notices.txt`),
  ]);

  return JSON.stringify({
    assets: apartmentAssetsById[apartmentId],
    markup,
    styles: [theme, loading, styles].join("\n"),
    runtime,
    credits,
  });
}

function apartmentViewers(): Plugin {
  const viewerRoutes = new Map(apartments.map(({ id }) => [viewerBundleUrl(id), id]));

  return {
    name: "apartment-viewers",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const route = request.url?.split("?")[0];
        const apartmentId = route ? viewerRoutes.get(route) : undefined;
        if (request.method !== "GET" || !apartmentId) return next();

        buildViewer(apartmentId).then(
          (bundle) => {
            response.setHeader("Content-Type", "application/json; charset=utf-8");
            response.setHeader("Cache-Control", "no-store");
            response.end(bundle);
          },
          (error) => next(error),
        );
      });
    },
    async generateBundle() {
      const bundles = await Promise.all(
        Array.from(viewerRoutes, async ([route, id]) => ({
          type: "asset" as const,
          fileName: route.slice(1),
          source: await buildViewer(id),
        })),
      );
      for (const bundle of bundles) this.emitFile(bundle);
    },
    handleHotUpdate({ file, server }) {
      if (file.startsWith(resolve(root, "src") + "/")) {
        server.ws.send({ type: "full-reload" });
        return [];
      }
      return undefined;
    },
  };
}

export default defineConfig({
  server: { host: "127.0.0.1", port: Number(process.env.PORT ?? 8765) },
  optimizeDeps: { include: ["@mediapipe/tasks-vision"] },
  plugins: [apartmentViewers()],
});
