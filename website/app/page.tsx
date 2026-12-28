import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Demo } from "@/components/demo";
import { HeroEye } from "@/components/hero-eye";
import { LendScene } from "@/components/lend-scene";
import { DownloadButtons, Faq, GetIt } from "@/components/ui";
import { homeFaq } from "@/lib/faq";
import { JsonLd, faqLd, meta } from "@/lib/seo";
import { VERSION, downloads, site } from "@/lib/site";

export const metadata: Metadata = {
  ...meta("/", "Eyelend: Use Your Phone as a Webcam for PC, Free", site.description),
  title: { absolute: "Eyelend: Use Your Phone as a Webcam for PC, Free" },
};

const apps: [string, string][] = [
  ["Zoom", "/guides/phone-as-webcam-zoom"],
  ["Google Meet", "/guides/phone-as-webcam-google-meet"],
  ["Microsoft Teams", "/guides/phone-as-webcam-microsoft-teams"],
  ["Discord", "/guides/phone-as-webcam-discord"],
  ["OBS Studio", "/guides/phone-as-webcam-obs"],
];

export default function Home() {
  return (
    <main id="main">
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <h1>Use your phone as your PC’s webcam</h1>
            <p className="lead">Eyelend sends your phone’s camera to your Windows PC over your own Wi-Fi. No account, no watermark, no cost.</p>
            <DownloadButtons />
            <p className="fine">Windows 10 and 11, Android 7 or later. <Link href="/download">Install help</Link></p>
          </div>
          <HeroEye />
        </div>
      </section>

      <LendScene />

      <section className="band yellow">
        <div className="wrap">
          <h2>See it in 20 seconds</h2>
          <Demo />
        </div>
      </section>

      <section className="band">
        <div className="wrap apps">
          <h2>Pick “Eyelend Camera” in the app you already use</h2>
          <ul>{apps.map(([n, h]) => <li key={h}><Link href={h}>{n}</Link></li>)}</ul>
          <p>It also works in other apps and websites that use a standard Windows webcam. Choose a name for the exact steps.</p>
        </div>
      </section>

      <section className="band white">
        <div className="wrap shot">
          <div>
            <h2>Run the phone from your desk</h2>
            <p>Prop the phone up and leave it there. Switch cameras, zoom, turn on the light, and change quality from the PC.</p>
            <dl className="spec">
              <div><dt>Picture</dt><dd>Up to 1080p at 60 frames per second</dd></div>
              <div><dt>Framing</dt><dd>Zoom, mirror, fit or fill, wide or tall</dd></div>
              <div><dt>Phones</dt><dd>Pair several and switch between them</dd></div>
              <div><dt>Dropouts</dt><dd>Reconnects without a new scan</dd></div>
            </dl>
          </div>
          <Image src="/images/app-live.png" alt="The Eyelend window on Windows with a live phone picture and controls for camera, light, zoom and quality" width={1918} height={1160} sizes="(max-width: 900px) 100vw, 60vw" />
        </div>
      </section>

      <section className="band">
        <div className="wrap private">
          <h2>Eyelend keeps your video on your Wi-Fi</h2>
          <div className="route" role="img" aria-label="Video goes from your phone to your Wi-Fi to your PC. It does not go to the internet.">
            <span>Your phone</span><i /><span>Your Wi-Fi</span><i /><span>Your PC</span>
          </div>
          <p>The picture is encrypted and travels straight between your two devices. Eyelend has no servers to send it to, and it collects nothing. When you join a call, only the call app you chose sends the picture on. You can <a href={site.repo}>read the code</a> to check.</p>
        </div>
      </section>

      <section className="band white">
        <div className="wrap split">
          <h2>Questions people ask first</h2>
          <div><Faq items={homeFaq} /><p><Link href="/faq">All questions</Link></p></div>
        </div>
      </section>

      <GetIt />

      <JsonLd
        data={[
          {
            "@context": "https://schema.org", "@type": "SoftwareApplication", "@id": `${site.url}/#app`, name: site.name, url: site.url, description: site.description,
            applicationCategory: "MultimediaApplication", operatingSystem: "Windows 10, Windows 11, Android 7+", softwareVersion: VERSION, license: "https://opensource.org/license/mit", isAccessibleForFree: true,
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, downloadUrl: `${site.url}/download`, installUrl: downloads.windows.href, screenshot: `${site.url}/images/app-live.png`,
            author: { "@type": "Person", name: site.maker.name, url: site.maker.url }, publisher: { "@id": site.company.id }, sameAs: [site.repo],
          },
          faqLd(homeFaq),
          {
            "@context": "https://schema.org", "@type": "VideoObject", name: "Eyelend: use your phone as a webcam", description: "How to use a phone as a wireless webcam for a Windows PC with Eyelend.", thumbnailUrl: `${site.url}/demo/poster.jpg`, uploadDate: `${site.updated}T12:00:00+05:00`, duration: "PT20S",
            contentUrl: `${site.url}/demo/eyelend-demo.mp4`,
            ...(site.youtubeId && { embedUrl: `https://www.youtube.com/embed/${site.youtubeId}` }),
          },
        ]}
      />
    </main>
  );
}
