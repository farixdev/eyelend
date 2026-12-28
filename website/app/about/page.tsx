import { Page } from "@/components/ui";
import { JsonLd, crumbs, meta } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = meta("/about", "About Eyelend and EdgeBrain Software", "Eyelend is a free, open source product of EdgeBrain Software, made by Faris Ahmad in Lahore, Pakistan.");

export default function About() {
  return (
    <Page title="About Eyelend" lead="A free product of EdgeBrain Software, made by Faris Ahmad.">
      <div className="prose">
        <p>Plenty of people have a PC with a broken webcam, or no webcam, and a phone with a very good camera. Eyelend joins the two. The name comes from the idea: your phone lends its eye to your PC. It also sounds like “island”, because everything stays on your own network.</p>
        <h2>EdgeBrain Software</h2>
        <p><a href={site.company.url}>EdgeBrain Software</a> builds web apps, mobile apps and AI automation for companies worldwide, from Lahore, Pakistan. Eyelend is one of its products. If you need software built, write to <a href={`mailto:${site.company.email}`}>{site.company.email}</a>.</p>
        <h2>Take part</h2>
        <p>The code is public on <a href={site.repo}>GitHub</a>. Report a problem, suggest a change, or send a pull request. You can follow Faris there as <a href={site.maker.url}>@farixdev</a>.</p>
      </div>
      <JsonLd data={crumbs([["About", "/about"]])} />
    </Page>
  );
}
