"use client";
import { useEffect, useRef } from "react";
import { Mark } from "./ui";

/**
 * The scroll story: the eye leaves the phone, lands on a dead laptop camera,
 * and the page floods yellow. Without JavaScript or with reduced motion the
 * same three steps show as a plain, finished layout.
 */
export function LendScene() {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    let kill = () => {};
    let gone = false;
    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      if (gone) return;
      gsap.registerPlugin(ScrollTrigger);
      const el = root.current!, q = gsap.utils.selector(el), mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        el.classList.add("is-live");
        const eye = q(".s-eye")[0] as HTMLElement, from = q(".s-lens")[0] as HTMLElement, to = q(".s-notch")[0] as HTMLElement, stage = q(".s-stage")[0] as HTMLElement;
        // Offsets are measured from layout, so they stay right on any screen.
        const at = (n: HTMLElement) => { let x = n.offsetWidth / 2, y = n.offsetHeight / 2, p: HTMLElement | null = n; while (p && p !== stage) { x += p.offsetLeft; y += p.offsetTop; p = p.offsetParent as HTMLElement | null; } return { x, y, w: n.offsetWidth }; };
        const pose = (n: HTMLElement, grow = 1) => ({ x: () => at(n).x - eye.offsetWidth / 2, y: () => at(n).y - eye.offsetHeight / 2, scale: () => (at(n).w * grow) / eye.offsetWidth });
        const caps = q(".s-cap");
        gsap.set(eye, pose(from));
        gsap.set(caps.slice(1), { autoAlpha: 0, y: 24 });
        gsap.set(q(".s-qr"), { autoAlpha: 0 }); gsap.set(q(".s-live"), { clipPath: "circle(0% at 50% 0%)" });
        gsap.set(q(".s-flood"), { scale: 0, x: () => at(to).x, y: () => at(to).y });
        const t = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: el, start: "top top", end: "+=2400", pin: true, scrub: 0.5, invalidateOnRefresh: true, anticipatePin: 1 } });
        t.to({}, { duration: 0.5 })
          .to(caps[0], { autoAlpha: 0, y: -24, duration: 0.3 })
          .to(q(".s-none"), { autoAlpha: 0, duration: 0.2 }, "<")
          .to(q(".s-qr"), { autoAlpha: 1, duration: 0.3 }, "<0.1")
          .to(caps[1], { autoAlpha: 1, y: 0, duration: 0.3 }, "<")
          .fromTo(q(".s-beam"), { autoAlpha: 0, yPercent: -60 }, { autoAlpha: 1, yPercent: 900, duration: 0.7 }, "<0.1")
          .to(q(".s-beam"), { autoAlpha: 0, duration: 0.1 })
          .to(caps[1], { autoAlpha: 0, y: -24, duration: 0.3 }, "+=0.2")
          .to(eye, { x: pose(to).x, duration: 1, ease: "power1.inOut" }, "<")
          .to(eye, { y: () => Math.min(at(to).y, at(from).y) - stage.offsetHeight * 0.22 - eye.offsetHeight / 2, scale: () => 1, duration: 0.5, ease: "power2.out" }, "<")
          .to(eye, { y: pose(to).y, scale: pose(to, 1.5).scale, duration: 0.5, ease: "power2.in" }, ">")
          .to(q(".s-qr"), { autoAlpha: 0, duration: 0.15 }, "<0.3")
          .to(q(".s-flood"), { scale: 1, duration: 0.8, ease: "power1.in" })
          .to(q(".s-live"), { clipPath: "circle(125% at 50% 0%)", duration: 0.6 }, "<")
          .to(el, { "--ink": "#0a0a0a", duration: 0.2 }, "<0.45")
          .to(caps[2], { autoAlpha: 1, y: 0, duration: 0.3 }, "<")
          .to({}, { duration: 0.6 });
        return () => el.classList.remove("is-live");
      }, el);
      kill = () => mm.revert();
      document.fonts?.ready.then(() => !gone && ScrollTrigger.refresh());
    })();
    return () => { gone = true; kill(); };
  }, []);

  return (
    <section ref={root} className="scene" aria-label="How Eyelend works">
      <div className="s-stage">
        <div className="s-flood" aria-hidden="true" />
        <ol className="s-caps">
          <li className="s-cap"><h2>Your laptop’s camera is broken, blurry or missing.</h2></li>
          <li className="s-cap"><h2>Your phone scans one code.</h2></li>
          <li className="s-cap"><h2>Now your PC can see through it.</h2></li>
        </ol>
        <div className="s-gear" aria-hidden="true">
          <div className="s-phone"><span className="s-lens" /><span className="s-button" /></div>
          <div className="s-laptop">
            <div className="s-screen">
              <span className="s-notch" />
              <div className="s-none">No camera found</div>
              <div className="s-qr"><Qr /><span className="s-beam" /></div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="s-live" src="/scene.svg" alt="" width={1280} height={720} />
            </div>
            <div className="s-base" />
          </div>
        </div>
        <div className="s-eye" aria-hidden="true"><Mark size={160} /></div>
      </div>
    </section>
  );
}

// A decorative pattern, not a working code.
function Qr() {
  const n = 21, on = (x: number, y: number) => {
    const f = (a: number, b: number) => x >= a && x < a + 7 && y >= b && y < b + 7 ? (x === a || x === a + 6 || y === b || y === b + 6 || (x > a + 1 && x < a + 5 && y > b + 1 && y < b + 5)) : null;
    const k = f(0, 0) ?? f(14, 0) ?? f(0, 14);
    if (k !== null) return k;
    if ((x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12)) return false;
    return (x * 7 + y * 13 + x * y * 3) % 5 < 2;
  };
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (on(x, y)) d += `M${x} ${y}h1v1h-1z`;
  return <svg viewBox="-2 -2 25 25" shapeRendering="crispEdges"><rect x="-2" y="-2" width="25" height="25" fill="#fff" /><path d={d} fill="#0A0A0A" /></svg>;
}
