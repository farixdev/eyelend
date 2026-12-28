import Link from "next/link";
import { GetIt, Page } from "@/components/ui";
import { JsonLd, crumbs, meta } from "@/lib/seo";

export const metadata = meta("/use-cases", "What You Can Do With Your Phone as a Webcam", "Seven ways to use a phone as a PC webcam: meetings, a broken laptop camera, online teaching, streaming, product demos and more.");

const uses: [string, string, string, string][] = [
  ["Desktop PCs with no camera", "Join video calls today without buying a webcam. Your phone is already in your pocket.", "How to set it up", "/guides/use-android-phone-as-webcam"],
  ["Laptops with a dead or blurry camera", "Eyelend does not use the built-in camera, so it works even when Windows cannot find one.", "Check your camera first", "/guides/laptop-camera-not-working"],
  ["Work meetings", "Look sharp in Zoom, Meet and Teams. Keep an old phone on a stand as a permanent camera.", "Set up Teams", "/guides/phone-as-webcam-microsoft-teams"],
  ["Online classes and tutoring", "Point the phone at paper to show handwriting, a textbook or a worksheet.", "Make a document camera", "/guides/phone-as-document-camera"],
  ["Streaming and recording", "Add a wireless 1080p camera to OBS Studio and place it wherever the shot is best.", "Add it to OBS", "/guides/phone-as-webcam-obs"],
  ["Showing a product or repair", "Walk around an object while people watch on a call. Zoom and light are built in.", "Improve the picture", "/guides/wireless-webcam-over-wifi"],
  ["Game nights", "Show a board, cards or your keyboard in a Discord call.", "Set up Discord", "/guides/phone-as-webcam-discord"],
];

export default function UseCases() {
  return (
    <>
      <Page title="What people use it for" lead="A phone on a stand solves more camera problems than you might expect.">
        <ul className="uses">{uses.map(([t, d, l, h]) => <li key={t}><h2>{t}</h2><p>{d}</p><Link href={h}>{l}</Link></li>)}</ul>
        <JsonLd data={crumbs([["Use cases", "/use-cases"]])} />
      </Page>
      <GetIt />
    </>
  );
}
