import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // There's another package-lock.json higher up in the home folder; pin the root here.
  outputFileTracingRoot: __dirname,
};

export default nextConfig;
