import Link from "next/link";
import { GetIt, Page } from "@/components/ui";
import { JsonLd, crumbs, meta } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = meta("/how-it-works", "How Eyelend Turns a Phone Into a PC Webcam", "What happens between your phone’s lens and your video call: pairing by QR code, encrypted video over Wi-Fi, and a virtual camera in Windows.");

export default function How() {
  return (
    <>
      <Page title="How Eyelend works" lead="Your phone films, your Wi-Fi carries it, and Windows shows it as a camera.">
        <div className="prose">
          <h2>The QR code introduces the two devices</h2>
          <p>The code holds your PC’s address on the local network, a one-time password, and a fingerprint of the PC’s security certificate. The phone uses the fingerprint to make sure it is talking to your PC and not to something else on the Wi-Fi.</p>
          <p>After the first scan, the phone keeps its own key for that PC. That is why you never scan again.</p>
          <h2>The phone compresses the video itself</h2>
          <p>A phone has a chip made for video. Eyelend asks for H.264, which can use that chip, so the picture stays sharp at a size Wi-Fi can carry. The video is sent with WebRTC, the same technology browsers use for calls, and it is always encrypted.</p>
          <h2>Windows gets a new camera</h2>
          <p>The installer adds a virtual camera called Eyelend Camera. When Zoom or a browser opens it, Eyelend hands over each frame from the phone in the size that app asked for. If the phone disconnects, the camera shows a waiting card, so the app does not lose its camera.</p>
          <h2>What it does not do</h2>
          <ul>
            <li>It does not use the internet, apart from links you click.</li>
            <li>It does not record or save video.</li>
            <li>It does not send sound.</li>
          </ul>
          <p>Developers can read the <a href={`${site.repo}/blob/main/docs/ARCHITECTURE.md`}>design and security notes</a> on GitHub. To set it up, follow the <Link href="/docs">user guide</Link>.</p>
        </div>
        <JsonLd data={crumbs([["How it works", "/how-it-works"]])} />
      </Page>
      <GetIt />
    </>
  );
}
