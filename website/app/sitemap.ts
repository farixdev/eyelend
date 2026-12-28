import type { MetadataRoute } from "next";
import { guides } from "@/lib/guides";
import { site } from "@/lib/site";
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["", "/download", "/how-it-works", "/docs", "/guides", ...guides.map((g) => `/guides/${g.slug}`), "/use-cases", "/faq", "/about", "/privacy", "/terms", "/license"];
  return paths.map((p) => ({ url: site.url + p, lastModified: site.updated }));
}
