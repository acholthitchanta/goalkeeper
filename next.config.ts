import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets phones and other devices on the home network use the dev server
  // (e.g. http://192.168.1.221:3000). Only affects `next dev`.
  allowedDevOrigins: ["192.168.*.*"],
};

export default nextConfig;
