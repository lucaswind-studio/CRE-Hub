import type { MetadataRoute } from "next";

// The icon files start with "icon" on purpose: src/proxy.ts lets those load without signing in.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CRE Hub",
    short_name: "CRE Hub",
    description: "Deal and contact tracker",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#2259bd",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
