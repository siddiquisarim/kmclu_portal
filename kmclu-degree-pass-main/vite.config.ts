// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  // Dev-only convenience: proxies /api/* to the local kmclu-backend so
  // VITE_API_URL=/api (the default, same-origin setup) works with `vite dev`
  // too, not just behind a production Nginx reverse proxy. Adjust the
  // target if your backend runs on a different port.
  vite: {
    server: {
      proxy: {
        "/api": {
          target: process.env.VITE_DEV_API_PROXY_TARGET ?? "http://localhost:4000",
          changeOrigin: true,
        },
      },
    },
  },
});
