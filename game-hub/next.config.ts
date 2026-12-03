import type { NextConfig } from "next";

// This app lives inside another Next.js repo (the research platform at the repo root).
// Pin the project root to this folder so the build never picks up the parent's
// lockfile, src/proxy.ts or node_modules.
const root = typeof __dirname !== "undefined" ? __dirname : process.cwd();

const nextConfig: NextConfig = {
  turbopack: { root },
  outputFileTracingRoot: root,
};

export default nextConfig;
