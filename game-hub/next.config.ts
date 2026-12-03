import type { NextConfig } from "next";

// Deployed on Vercel with Root Directory = game-hub and
// "Include files outside the root directory" turned OFF, so the parent
// research-platform app (its lockfile, src/proxy.ts) never enters the build.
const nextConfig: NextConfig = {};

export default nextConfig;
