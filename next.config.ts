import type { NextConfig } from "next";

// Every page in this app reads live database data behind a login, so we use
// classic dynamic rendering rather than Cache Components.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
