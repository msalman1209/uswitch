import type { NextConfig } from "next";

const apiBase = (
  process.env.NEXT_PUBLIC_API_BASE ||
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.API_BASE ||
  "http://localhost:5000/api"
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  env: {
    API_BASE: apiBase,
    NEXT_PUBLIC_API_BASE: apiBase,
  },
};

export default nextConfig;
