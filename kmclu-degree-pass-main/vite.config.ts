// Standard TanStack Start build (replaces the Lovable wrapper, which did not
// support current TanStack Start versions and defaulted to a Cloudflare target).
// Output: a plain Node.js server in .output/ — run with `node .output/server/index.mjs`,
// suitable for hosting in India (NIC / MeitY-empanelled cloud) behind Nginx.
import path from "node:path";
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

export default defineConfig({
  server: {
    port: 8080,
    // Dev only: proxies /api/* to the local kmclu-backend so VITE_API_URL=/api works with `vite dev`.
    proxy: {
      "/api": {
        target: process.env.VITE_DEV_API_PROXY_TARGET ?? "http://localhost:4000",
        changeOrigin: true,
      },
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
    dedupe: ["react", "react-dom", "@tanstack/react-router", "@tanstack/react-query"],
  },
  plugins: [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    // Our SSR error wrapper lives in src/server.ts.
    tanstackStart({ server: { entry: "server" } }),
    nitro({ preset: "node-server" }),
    viteReact(),
  ],
});
