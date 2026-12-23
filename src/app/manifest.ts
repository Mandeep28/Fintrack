import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FinTrack — Smart Personal Finance & Expense Tracker",
    short_name: "FinTrack",
    description:
      "Track daily expenses in plain English, monitor financial health vitals, and manage shared room budgets without bank logins.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#090d16",
    theme_color: "#06b6d4",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
