import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // There's another package-lock.json higher up in the home folder; pin the root here.
  outputFileTracingRoot: __dirname,
  // The Excel export reads the template from templates/ at request time.
  outputFileTracingIncludes: {
    "/export/[clientId]": ["./templates/*.xlsx"],
  },
  // Loaded as plain Node packages rather than bundled.
  serverExternalPackages: ["exceljs", "jszip"],
  // Coaches upload programming spreadsheets (Plan builder → Import from Excel).
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
