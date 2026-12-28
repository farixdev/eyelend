import Link from "next/link";
import { Page } from "@/components/ui";
import { JsonLd, crumbs, meta } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = meta("/terms", "Terms of Use", "The terms for using Eyelend and this website, in plain language: license, lawful use, warranty and names.");

export default function Terms() {
  return (
    <Page title="Terms of use" lead="Short and plain. Last updated 28 December 2026.">
      <div className="prose">
        <h2>The software</h2>
        <p>Eyelend is provided under the <Link href="/license">MIT License</Link>. You may use, copy, change and share it, including at work. If these terms and the license disagree about the software, the license applies.</p>
        <h2>Use it lawfully</h2>
        <p>Do not use Eyelend to film people without the permission the law requires where you are. You are responsible for what you film and where you send it.</p>
        <h2>No warranty</h2>
        <p>The software and this website are provided as they are, without a warranty of any kind. As far as the law allows, the authors and EdgeBrain Software are not liable for loss or damage that comes from using them.</p>
        <h2>Names</h2>
        <p>Zoom, Google Meet, Microsoft Teams, Windows, Discord, OBS Studio, Android and DroidCam are names of their owners. Eyelend is not connected with or endorsed by them.</p>
        <h2>Contact</h2>
        <p><a href={`mailto:${site.company.email}`}>{site.company.email}</a></p>
      </div>
      <JsonLd data={crumbs([["Terms", "/terms"]])} />
    </Page>
  );
}
