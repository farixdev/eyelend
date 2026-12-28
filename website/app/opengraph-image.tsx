import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
export const alt = "Eyelend: use your phone as your PC’s webcam";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default async function Og() {
  const data = await readFile(join(process.cwd(), "fonts/Bricolage-800ExtraBold.ttf"));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", background: "#0a0a0a", color: "#fff", padding: "0 80px", fontFamily: "B" }}>
        <div style={{ display: "flex", flexDirection: "column", width: 640 }}>
          <div style={{ fontSize: 80, lineHeight: 1.02, letterSpacing: -2 }}>Use your phone as your PC’s webcam</div>
          <div style={{ fontSize: 32, color: "#ffd400", marginTop: 34 }}>Eyelend. Free and open source.</div>
        </div>
        <svg width="360" height="360" viewBox="0 0 512 512"><path fill="#FFD400" d="M100 68H256A188 188 0 0 1 444 256V412A32 32 0 0 1 412 444H256A188 188 0 0 1 68 256V100A32 32 0 0 1 100 68Z" /><circle cx="256" cy="256" r="112" fill="#0A0A0A" /><circle cx="296" cy="216" r="34" fill="#FFF" /></svg>
      </div>
    ),
    { ...size, fonts: [{ name: "B", data, weight: 800 }] },
  );
}
