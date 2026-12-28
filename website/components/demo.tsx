"use client";
import { useState } from "react";
import { site } from "@/lib/site";

/** Plays the hosted demo, or YouTube once an id is set. YouTube loads only on click. */
export function Demo() {
  const [on, setOn] = useState(false);
  if (!site.youtubeId)
    return (
      <video className="demo" controls preload="none" playsInline poster="/demo/poster.jpg" width={1920} height={1080}>
        <source src="/demo/eyelend-demo.mp4" type="video/mp4" />
        <track kind="captions" src="/demo/captions.vtt" srcLang="en" label="English" />
      </video>
    );
  return on ? (
    <iframe className="demo" src={`https://www.youtube-nocookie.com/embed/${site.youtubeId}?autoplay=1&rel=0`} title="Eyelend demo" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
  ) : (
    <button className="demo demo-poster" onClick={() => setOn(true)} aria-label="Play the Eyelend demo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/demo/poster.jpg" alt="" width={1920} height={1080} loading="lazy" />
      <span>Play</span>
    </button>
  );
}
