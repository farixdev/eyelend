import Link from "next/link";
import type { ReactNode } from "react";
import { PhoneMenu } from "@/components/phone-menu";
import { downloads, site } from "@/lib/site";

export function Mark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} className={className} aria-hidden="true">
      <path fill="#FFD400" d="M100 68H256A188 188 0 0 1 444 256V412A32 32 0 0 1 412 444H256A188 188 0 0 1 68 256V100A32 32 0 0 1 100 68Z" />
      <g data-pupil>
        <circle cx="256" cy="256" r="112" fill="#0A0A0A" />
        <circle cx="296" cy="216" r="34" fill="#FFF" />
      </g>
    </svg>
  );
}

export function DownloadButtons() {
  return (
    <div className="buttons">
      <a className="btn btn-main" href={downloads.windows.href}>
        Download for Windows<small>{downloads.windows.size}</small>
      </a>
      <a className="btn btn-alt" href={downloads.android.href}>
        Download for Android<small>{downloads.android.size}</small>
      </a>
    </div>
  );
}

export function Header() {
  return (
    <header className="top">
      <Link href="/" className="brand"><Mark />Eyelend</Link>
      <nav aria-label="Main">
        <Link href="/how-it-works">How it works</Link>
        <Link href="/docs">User guide</Link>
        <Link href="/guides">Guides</Link>
        <a href={site.repo}>GitHub</a>
      </nav>
      <PhoneMenu repo={site.repo} />
      <Link href="/download" className="btn btn-main btn-small">Download</Link>
    </header>
  );
}

const columns: [string, [string, string][]][] = [
  ["Product", [["Download", "/download"], ["How it works", "/how-it-works"], ["Use cases", "/use-cases"], ["Questions", "/faq"]]],
  ["Help", [["User guide", "/docs"], ["All guides", "/guides"], ["Phone will not connect", "/guides/phone-will-not-connect"], ["Camera missing in an app", "/guides/eyelend-camera-not-showing"]]],
  ["Set up with", [["Zoom", "/guides/phone-as-webcam-zoom"], ["Google Meet", "/guides/phone-as-webcam-google-meet"], ["Microsoft Teams", "/guides/phone-as-webcam-microsoft-teams"], ["Discord", "/guides/phone-as-webcam-discord"], ["OBS Studio", "/guides/phone-as-webcam-obs"]]],
  ["Project", [["About", "/about"], ["Privacy policy", "/privacy"], ["Terms", "/terms"], ["License", "/license"]]],
];

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap foot-grid">
        <div className="foot-lead">
          <Mark size={44} />
          <p>Eyelend is a product of <a href={site.company.url}>EdgeBrain Software</a>, made by <a href={site.maker.url}>Faris Ahmad</a>. Free and open source.</p>
        </div>
        {columns.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2>{title}</h2>
            <ul>{links.map(([t, h]) => <li key={h}><Link href={h}>{t}</Link></li>)}</ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}

export function Page({ title, lead, children, back }: { title: string; lead?: ReactNode; children: ReactNode; back?: [string, string] }) {
  return (
    <main id="main" className="page">
      <div className="page-head">
        <div className="wrap">
          {back && <Link className="back" href={back[1]}>{back[0]}</Link>}
          <h1>{title}</h1>
          {lead && <p className="lead">{lead}</p>}
        </div>
      </div>
      <div className="wrap page-body">{children}</div>
    </main>
  );
}

export function Faq({ items }: { items: [string, string][] }) {
  return (
    <div className="faq">
      {items.map(([q, a]) => (
        <details key={q}><summary>{q}</summary><p>{a}</p></details>
      ))}
    </div>
  );
}

export function GetIt({ title = "Give your PC a better eye" }: { title?: string }) {
  return (
    <section className="getit">
      <div className="wrap">
        <h2>{title}</h2>
        <p>Install both, scan once, and pick Eyelend Camera in your video app.</p>
        <DownloadButtons />
      </div>
    </section>
  );
}
