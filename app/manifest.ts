import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Track-Zen",
    short_name: "Track-Zen",
    description:
      "Track-Zen is a modern website analytics platform that helps businesses track website visitors, understand traffic sources, monitor user activity, and measure website performance — all from one intuitive dashboard.",
    start_url: "/",
    display: "standalone",
    icons: [
      {
        src: "/Crimson%20Orbital%20Analytics%20Emblem%20Logo.png",
        sizes: "1254x1254",
        type: "image/png",
      },
    ],
  };
}
