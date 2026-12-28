import type { Metadata } from "next";
import { site } from "./site";

const og = { url: "/opengraph-image", width: 1200, height: 630, alt: "Eyelend: use your phone as your PC’s webcam" };

export function meta(path: string, title: string, description: string, type: "website" | "article" = "website"): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, type, siteName: site.name, locale: "en_US", images: [og] },
    twitter: { card: "summary_large_image", title, description, images: [og.url] },
  };
}

/** Structured data for search engines. Content is ours, `<` is escaped. */
export function JsonLd({ data }: { data: object | object[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export const crumbs = (items: [string, string][]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [["Eyelend", "/"] as [string, string], ...items].map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: site.url + (path === "/" ? "" : path) })),
});

export const faqLd = (qa: [string, string][]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: qa.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
});
