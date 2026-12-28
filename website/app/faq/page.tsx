import { Faq, Page } from "@/components/ui";
import { homeFaq, moreFaq } from "@/lib/faq";
import { JsonLd, crumbs, faqLd, meta } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = meta("/faq", "Eyelend Questions and Answers", "Answers about Eyelend: price, privacy, supported phones and apps, sound, quality, Windows warnings and security.");
const all = [...homeFaq, ...moreFaq];

export default function FaqPage() {
  return (
    <Page title="Questions and answers">
      <div className="prose">
        <Faq items={all} />
        <p>Yours is not here? <a href={site.issues}>Ask on GitHub</a>.</p>
      </div>
      <JsonLd data={[crumbs([["Questions", "/faq"]]), faqLd(all)]} />
    </Page>
  );
}
