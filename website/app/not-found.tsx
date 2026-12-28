import Link from "next/link";
import { Page } from "@/components/ui";
export const metadata = { title: "Page not found", robots: { index: false } };
export default function NotFound() {
  return <Page title="Nothing to see here" lead="This page does not exist or has moved."><p className="prose"><Link href="/">Go to the home page</Link> or <Link href="/guides">browse the guides</Link>.</p></Page>;
}
