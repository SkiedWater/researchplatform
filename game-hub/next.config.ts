import type { NextConfig } from "next";

// game-hub lives inside another Next.js repo (the research platform at the repo
// root). Production builds use webpack (`next build --webpack` in package.json):
// Turbopack infers the repo root as the workspace from the parent lockfile and
// compiles the parent's src/proxy.ts into this app, and pinning turbopack.root
// breaks Vercel's builder, which looks for "game-hub/.next" relative to the repo.
const nextConfig: NextConfig = {
  experimental: { viewTransition: true },
};

export default nextConfig;
