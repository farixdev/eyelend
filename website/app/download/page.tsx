import Link from "next/link";
import { Page } from "@/components/ui";
import { JsonLd, crumbs, meta } from "@/lib/seo";
import { VERSION, downloads, site } from "@/lib/site";

export const metadata = meta("/download", "Download Eyelend for Windows and Android", "Download Eyelend free: the Windows installer and the Android app. Includes install steps, checksums and system requirements.");

export default function Download() {
  return (
    <Page title="Download Eyelend" lead={`Version ${VERSION}. You need both: one for the PC and one for the phone.`}>
      <div className="dl">
        <section>
          <h2>1. Windows PC</h2>
          <p>{downloads.windows.needs}</p>
          <a className="btn btn-main" href={downloads.windows.href}>Download the installer<small>{downloads.windows.size}</small></a>
          <ol>
            <li>Open the downloaded file.</li>
            <li>If Windows shows “Windows protected your PC”, click <b>More info</b>, then <b>Run anyway</b>. It appears because the installer is not signed with a paid certificate yet.</li>
            <li>Allow it to make changes. This is needed to add the camera to Windows.</li>
            <li>Open Eyelend. It shows a QR code.</li>
          </ol>
        </section>
        <section>
          <h2>2. Android phone</h2>
          <p>{downloads.android.needs}</p>
          <a className="btn btn-main" href={downloads.android.href}>Download the app<small>{downloads.android.size}</small></a>
          <ol>
            <li>Open this page on your phone and download the app.</li>
            <li>Open the file. If Android asks, allow installs from your browser.</li>
            <li>Open Eyelend, tap <b>Scan QR code</b>, and point it at the PC.</li>
          </ol>
          <p className="fine">“App not installed”? Your phone may need the <a href={downloads.android32.href}>older 32-bit version</a> ({downloads.android32.size}).</p>
        </section>
      </div>
      <div className="prose">
        <h2>Check your download</h2>
        <p>Every release lists <a href={downloads.checksums}>SHA-256 checksums</a>. To compare the installer, open PowerShell in your Downloads folder and run:</p>
        <pre><code>{`Get-FileHash .\\Eyelend-Setup-${VERSION}.exe`}</code></pre>
        <h2>iPhone and Mac</h2>
        <p>Not available yet. The iPhone code is in the <a href={site.repo}>source</a>, but it has not been built or tested.</p>
        <h2>Uninstall</h2>
        <p>In Windows, open Settings, Apps, and remove Eyelend. This also removes the camera and the firewall rule. On the phone, uninstall it like any app.</p>
        <p>Next: <Link href="/docs">read the user guide</Link> or see <a href={site.releases}>all releases on GitHub</a>.</p>
      </div>
      <JsonLd data={crumbs([["Download", "/download"]])} />
    </Page>
  );
}
