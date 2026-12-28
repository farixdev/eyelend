import { Page } from "@/components/ui";
import { JsonLd, crumbs, meta } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = meta("/privacy", "Privacy Policy", "Eyelend collects nothing. What the apps store on your own devices, which permissions they use, and what this website does.");

export default function Privacy() {
  return (
    <Page title="Privacy policy" lead="Eyelend collects nothing. Last updated 28 December 2026.">
      <div className="prose">
        <h2>The apps</h2>
        <ul>
          <li><b>Video</b> goes from your phone to your PC over your local network, encrypted. Eyelend does not record it, store it or send it anywhere else.</li>
          <li><b>No accounts, analytics, ads or crash reports.</b> Eyelend has no servers.</li>
          <li><b>Camera permission</b> is used to read the pairing code and to film while the app is open and connected.</li>
          <li><b>Network access</b> is used to find and reach your paired PC.</li>
        </ul>
        <h2>What is stored on your devices</h2>
        <ul>
          <li><b>On your phone:</b> the names, local addresses and pairing keys of your PCs, and your camera choices. Forget a PC or uninstall the app to delete them.</li>
          <li><b>On your PC:</b> the names of paired phones, a scrambled copy of their pairing keys, the PC’s own encryption key, and your settings, in <code>%APPDATA%\Eyelend</code>. Remove a phone in the app to delete its entry.</li>
        </ul>
        <h2>Apps you use with it</h2>
        <p>An app that opens Eyelend Camera, such as Zoom, receives the picture. Its own privacy policy applies from there.</p>
        <h2>This website</h2>
        <p>This site sets no cookies and has no analytics. It is hosted by Vercel, which processes technical data such as IP addresses to deliver pages. Downloads come from GitHub. If a YouTube video is shown, YouTube loads only after you press play. Each of these companies has its own privacy policy.</p>
        <h2>Contact</h2>
        <p>Write to <a href={`mailto:${site.company.email}`}>{site.company.email}</a> or <a href={site.issues}>open an issue on GitHub</a>.</p>
      </div>
      <JsonLd data={crumbs([["Privacy policy", "/privacy"]])} />
    </Page>
  );
}
