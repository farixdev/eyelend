import Link from "next/link";
import { Page } from "@/components/ui";
import { guides } from "@/lib/guides";
import { JsonLd, crumbs, meta } from "@/lib/seo";

export const metadata = meta("/guides", "Phone Webcam Guides: Zoom, Meet, Teams, Discord, OBS", "Step-by-step guides for using your phone as a webcam on Windows: setup for each app, better picture quality, and fixes.");

export default function Guides() {
  return (
    <Page title="Guides" lead="Short, exact steps for one thing at a time.">
      {(["Start here", "Set up an app", "Fix a problem", "Compare"] as const).map((g) => (
        <section className="guide-group" key={g}>
          <h2>{g}</h2>
          <ul>{guides.filter((x) => x.group === g).map((x) => <li key={x.slug}><Link href={`/guides/${x.slug}`}>{x.title}</Link><p>{x.description}</p></li>)}</ul>
        </section>
      ))}
      <JsonLd data={crumbs([["Guides", "/guides"]])} />
    </Page>
  );
}
