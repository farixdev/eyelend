"use client";
import Link from "next/link";
import { useRef } from "react";

const links: [string, string][] = [["How it works", "/how-it-works"], ["User guide", "/docs"], ["Guides", "/guides"], ["Use cases", "/use-cases"], ["Questions", "/faq"]];

export function PhoneMenu({ repo }: { repo: string }) {
  const el = useRef<HTMLDetailsElement>(null);
  const close = () => el.current?.removeAttribute("open");
  return (
    <details className="menu" ref={el} onKeyDown={(e) => e.key === "Escape" && close()}>
      <summary>Menu</summary>
      <nav aria-label="Main">
        {links.map(([t, h]) => <Link key={h} href={h} onClick={close}>{t}</Link>)}
        <a href={repo}>GitHub</a>
      </nav>
    </details>
  );
}
