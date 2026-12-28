import Link from "next/link";
import { notFound } from "next/navigation";
import { Faq, GetIt, Page } from "@/components/ui";
import { guide, guides } from "@/lib/guides";
import { JsonLd, crumbs, faqLd, meta } from "@/lib/seo";
import { site } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => guides.map(({ slug }) => ({ slug }));
export async function generateMetadata({ params }: Props) {
  const g = guide((await params).slug);
  return g ? { ...meta(`/guides/${g.slug}`, g.seo, g.description, "article"), title: { absolute: g.seo } } : {};
}

export default async function GuidePage({ params }: Props) {
  const g = guide((await params).slug);
  if (!g) notFound();
  const path = `/guides/${g.slug}`;
  return (
    <>
      <Page title={g.title} lead={g.lead} back={["All guides", "/guides"]}>
        <article className="prose">
          {g.blocks.map((b) => (
            <section key={b.h}>
              <h2>{b.h}</h2>
              {b.table && <div className="table"><table><thead><tr>{b.table.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>{b.table.rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody></table></div>}
              {b.steps && <ol>{b.steps.map((s) => <li key={s}>{s}</li>)}</ol>}
              {b.p?.map((p) => <p key={p}>{p}</p>)}
              {b.list && <ul>{b.list.map((s) => <li key={s}>{s}</li>)}</ul>}
            </section>
          ))}
          {g.faq && <section><h2>Related questions</h2><Faq items={g.faq} /></section>}
          <section>
            <h2>Read next</h2>
            <ul className="next">{g.related.map((s) => guide(s)!).map((r) => <li key={r.slug}><Link href={`/guides/${r.slug}`}>{r.title}</Link></li>)}</ul>
          </section>
        </article>
        <JsonLd data={[crumbs([["Guides", "/guides"], [g.title, path]]), { "@context": "https://schema.org", "@type": "TechArticle", headline: g.title, description: g.description, url: site.url + path, datePublished: "2026-12-28", dateModified: site.updated, inLanguage: "en", author: { "@type": "Person", name: site.maker.name, url: site.maker.url }, publisher: { "@id": site.company.id }, about: { "@id": `${site.url}/#app` } }, ...(g.faq ? [faqLd(g.faq)] : [])]} />
      </Page>
      <GetIt />
    </>
  );
}
