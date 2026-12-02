import path from "node:path";
import type { NextConfig } from "next";

// Static export, same as the portfolio: Cloudflare Pages serves the HTML and
// Pages Functions in /functions provide the API.
const nextConfig: NextConfig = {
  output: "export",
  basePath: "/steady",
  images: { unoptimized: true },
  turbopack: { root: path.join(import.meta.dirname) },
};

export default nextConfig;
