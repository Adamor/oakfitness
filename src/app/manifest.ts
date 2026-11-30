import type { MetadataRoute } from "next";

/** Lets clients add the app to their phone's home screen, with the Oak emblem as its icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Oak Fitness",
    short_name: "Oak",
    description: "Weekly check-ins, diet and training plans for Oak Fitness clients.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#1c1c1c",
    theme_color: "#1c1c1c",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
