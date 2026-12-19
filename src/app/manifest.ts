import type { MetadataRoute } from "next";

/** Lets staff install DECHIPHER OS on a phone or computer, with the company logo as the app icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "DECHIPHER OS",
    short_name: "Dechipher",
    description: "Dechipher's company operating system: tasks, projects, people and finance in one place.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#12225D",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
