"use client";
import { useEffect, useRef } from "react";
import { Mark } from "./ui";

/** The big eye. Its pupil follows the pointer, and glances around on touch screens. */
export function HeroEye() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current!, pupil = el.querySelector<SVGGElement>("[data-pupil]")!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let x = 0, y = 0, tx = 0, ty = 0, raf = 0, seen = true;
    const draw = () => {
      x += (tx - x) * 0.14; y += (ty - y) * 0.14;
      pupil.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.2 ? requestAnimationFrame(draw) : 0;
    };
    const look = (a: number, b: number) => { tx = a; ty = b; if (!raf && seen) raf = requestAnimationFrame(draw); };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2;
      const d = Math.hypot(dx, dy) || 1, k = Math.min(54, d / 8);
      look((dx / d) * k, (dy / d) * k);
    };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; });
    io.observe(el);
    addEventListener("pointermove", move, { passive: true });
    const spots = [[-40, 10], [0, 0], [34, -26], [0, 34], [0, 0]];
    let i = 0;
    const idle = matchMedia("(hover: none)").matches ? setInterval(() => look(...(spots[i++ % spots.length] as [number, number])), 1700) : undefined;
    return () => { removeEventListener("pointermove", move); clearInterval(idle); cancelAnimationFrame(raf); io.disconnect(); };
  }, []);
  return <div ref={box} className="hero-eye"><Mark size={512} /></div>;
}
