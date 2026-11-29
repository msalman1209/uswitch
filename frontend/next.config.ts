import type { NextConfig } from "next";

const rawApiBase =
  process.env.NEXT_PUBLIC_API_BASE ||
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.API_BASE ||
  "http://localhost:5000/api";

const nextConfig: NextConfig = {
  env: {
    API_BASE: rawApiBase,
    NEXT_PUBLIC_API_BASE: rawApiBase,
  },
};

export default nextConfig;
