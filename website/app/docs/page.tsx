import Image from "next/image";
import Link from "next/link";
import { Page } from "@/components/ui";
import { JsonLd, crumbs, meta } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = meta("/docs", "Eyelend User Guide", "The complete Eyelend user guide: install, pair your phone, every control on the PC and the phone, settings, and privacy.", "article");

const toc: [string, string][] = [["install", "Install"], ["pair", "Pair your phone"], ["use", "Use it in an app"], ["pc", "Controls on the PC"], ["phone", "Controls on the phone"], ["settings", "Settings"], ["phones", "Several phones or PCs"], ["messages", "What the messages mean"], ["remove", "Remove or uninstall"]];

export default function Docs() {
  return (
    <Page title="User guide" lead="Everything Eyelend can do, in the order you will need it.">
      <div className="docs">
        <nav aria-label="On this page"><ul>{toc.map(([id, t]) => <li key={id}><a href={`#${id}`}>{t}</a></li>)}</ul></nav>
        <article className="prose">
          <h2 id="install">Install</h2>
          <p>Install Eyelend on the PC and on the phone from the <Link href="/download">download page</Link>. The Windows installer asks for permission because it adds a camera for your other apps.</p>
          <h2 id="pair">Pair your phone</h2>
          <Image src="/images/app-pair.png" alt="The Eyelend window on Windows showing a QR code to scan" width={1918} height={1160} sizes="(max-width: 900px) 100vw, 720px" />
          <ol>
            <li>Connect the PC and the phone to the same Wi-Fi.</li>
            <li>Open Eyelend on the PC.</li>
            <li>On the phone, tap <b>Scan QR code</b>, allow the camera, and point it at the screen.</li>
          </ol>
          <p>The code changes every two minutes and works once. After pairing, just open the phone app and it connects by itself.</p>
          <h2 id="use">Use it in an app</h2>
          <p>Choose <b>Eyelend Camera</b> in your video app’s camera list. Restart apps that were open while you installed Eyelend. There are exact steps for <Link href="/guides/phone-as-webcam-zoom">Zoom</Link>, <Link href="/guides/phone-as-webcam-google-meet">Google Meet</Link>, <Link href="/guides/phone-as-webcam-microsoft-teams">Teams</Link>, <Link href="/guides/phone-as-webcam-discord">Discord</Link> and <Link href="/guides/phone-as-webcam-obs">OBS Studio</Link>.</p>
          <h2 id="pc">Controls on the PC</h2>
          <Image src="/images/app-live.png" alt="The Eyelend window while a phone is live" width={1918} height={1160} sizes="(max-width: 900px) 100vw, 720px" />
          <div className="table"><table>
            <thead><tr><th>Control</th><th>What it does</th></tr></thead>
            <tbody>
              <tr><td>Switch camera</td><td>Changes between the front and back camera.</td></tr>
              <tr><td>Light</td><td>Turns on the phone’s flash as a lamp. Back camera only.</td></tr>
              <tr><td>Zoom</td><td>Zooms up to 5×, within what your phone allows.</td></tr>
              <tr><td>Quality</td><td>720p or 1080p.</td></tr>
              <tr><td>Frames per second</td><td>30 or 60. Phones that cannot film at 60 use the closest rate they have.</td></tr>
              <tr><td>Mirror</td><td>Flips the picture left to right for everyone. Leave it off if you show text.</td></tr>
              <tr><td>Fill the frame</td><td>Crops the edges instead of adding black bars, for example with upright video.</td></tr>
              <tr><td>Using the camera now</td><td>Lists the apps that have Eyelend Camera open, and at what size.</td></tr>
            </tbody>
          </table></div>
          <h2 id="phone">Controls on the phone</h2>
          <div className="table"><table>
            <thead><tr><th>Button</th><th>What it does</th></tr></thead>
            <tbody>
              <tr><td>Switch</td><td>Front or back camera.</td></tr>
              <tr><td>Light</td><td>Flash as a lamp, if the phone has one.</td></tr>
              <tr><td>Tall or Wide</td><td>Films upright or sideways. Wide suits most apps.</td></tr>
              <tr><td>Dim</td><td>Makes the phone’s screen black to save battery. Filming continues. Tap to wake it.</td></tr>
              <tr><td>Pause</td><td>Turns the camera off. The PC shows a “Paused” card. Filming starts again only when you tap Resume.</td></tr>
              <tr><td>Stop</td><td>Disconnects and returns to the list of PCs.</td></tr>
            </tbody>
          </table></div>
          <p>Pinch the picture to zoom.</p>
          <h2 id="settings">Settings</h2>
          <ul>
            <li><b>Start with Windows</b> keeps the PC side ready, so you only open the phone app.</li>
            <li><b>Keep running when closed</b> leaves Eyelend next to the clock when you close the window. Right-click the eye icon to quit.</li>
            <li><b>Virtual camera, Repair</b> adds the camera again if apps cannot see it.</li>
          </ul>
          <h2 id="phones">Several phones or PCs</h2>
          <p>Press <b>Add a phone</b> on the PC to show a new code. When two phones are open, one is live and the other waits. Press <b>Use</b> on the PC or <b>Use this phone</b> on the phone to switch. One phone can also be paired with several PCs.</p>
          <h2 id="messages">What the messages mean</h2>
          <div className="table"><table>
            <thead><tr><th>Message</th><th>What to do</th></tr></thead>
            <tbody>
              <tr><td>Cannot find your PC</td><td>Open Eyelend on the PC and use the same Wi-Fi. <Link href="/guides/phone-will-not-connect">More fixes</Link></td></tr>
              <tr><td>That code has expired</td><td>Scan the code that is on the screen now.</td></tr>
              <tr><td>This phone was removed on your PC</td><td>Scan the code again to pair.</td></tr>
              <tr><td>Your phone camera did not start</td><td>Close other apps that use the camera, then try again.</td></tr>
              <tr><td>Open Eyelend on this PC (inside a video app)</td><td>Start Eyelend on the PC. <Link href="/guides/eyelend-camera-not-showing">More fixes</Link></td></tr>
            </tbody>
          </table></div>
          <h2 id="remove">Remove or uninstall</h2>
          <p>Press <b>Remove</b> next to a phone on the PC, or <b>Forget</b> next to a PC on the phone. Uninstalling the Windows app also removes its camera and firewall rule.</p>
          <p>Something missing here? <a href={site.issues}>Open an issue on GitHub</a>.</p>
        </article>
      </div>
      <JsonLd data={[crumbs([["User guide", "/docs"]]), { "@context": "https://schema.org", "@type": "TechArticle", headline: "Eyelend user guide", url: `${site.url}/docs`, dateModified: site.updated, author: { "@type": "Person", name: site.maker.name }, publisher: { "@id": site.company.id } }]} />
    </Page>
  );
}
