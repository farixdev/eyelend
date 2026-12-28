import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Footer, Header } from "@/components/ui";
import { JsonLd } from "@/lib/seo";
import { site } from "@/lib/site";
import "./globals.css";

const font = localFont({
  src: [
    { path: "../fonts/Bricolage-400Regular.ttf", weight: "400" },
    { path: "../fonts/Bricolage-600SemiBold.ttf", weight: "600" },
    { path: "../fonts/Bricolage-800ExtraBold.ttf", weight: "800" },
  ],
  display: "swap",
  variable: "--font",
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: "Eyelend: Use Your Phone as a Webcam for PC, Free", template: "%s | Eyelend" },
  description: site.description,
  applicationName: site.name,
  authors: [{ name: site.maker.name, url: site.maker.url }],
  creator: site.maker.name,
  publisher: site.company.name,
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { themeColor: "#0a0a0a" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={font.variable}>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <Header />
        {children}
        <Footer />
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@graph": [
              { "@type": "WebSite", "@id": `${site.url}/#website`, name: site.name, url: site.url, inLanguage: "en", publisher: { "@id": site.company.id } },
              { "@type": "Organization", "@id": site.company.id, name: site.company.name, url: site.company.url, email: site.company.email, sameAs: [site.company.youtube, "https://www.linkedin.com/company/edgebrainsoftware"] },
            ],
          }}
        />
      </body>
    </html>
  );
}
