import type { NextConfig } from "next";

const configuredBackendUrl = process.env.BACKEND_URL;
const backendUrl = (configuredBackendUrl ?? (process.env.NODE_ENV === "development"
  ? "http://127.0.0.1:8000"
  : "")).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    if (!backendUrl) {
      if (!process.env.NEXT_PUBLIC_API_URL) {
        console.warn("BACKEND_URL is not set; API proxy rewrites are disabled.");
      }
      return [];
    }

    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
