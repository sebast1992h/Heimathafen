import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["better-sqlite3", "sharp"],
  experimental: { serverActions: { bodySizeLimit: "8mb" } }, // Bild-Uploads
  poweredByHeader: false,
};

export default config;
